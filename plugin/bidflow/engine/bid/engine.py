"""流程推进：出题、租题、核对答案与合并产出。"""
from __future__ import annotations

import fcntl
import hashlib
import json
import time
from collections import Counter, deque
from contextlib import contextmanager
from copy import deepcopy
from datetime import date

from .flow import DEPENDENCIES, GATES, REVIEW_STEPS, STEPS
from .project import Project, REQUIRED_GATES
from .steps import full_text

SLOTS = 4
STALE = 30 * 60      # 超过这个时间没有收到答案，题可重新租出
MAX_ATTEMPTS = 3
SHARED = {'label', 'facts', 'ledger'}
TERMINAL = {'done', 'gave_up'}
TASK_STATES = ('pending', 'leased', 'done', 'gave_up')
STEP_BY_NAME = {s['name']: s for s in STEPS}
EDIT_STEP = 'chapter-rewrite'
ISOLATED_STEPS = ('check', EDIT_STEP)


def _task_steps(st):
    if EDIT_STEP in st:
        return {**st['steps'], EDIT_STEP: st[EDIT_STEP]['current']}
    return st['steps']


def _task_definition(name):
    if name == EDIT_STEP:
        from .written_pages import rewrite_definition
        return rewrite_definition
    return STEP_BY_NAME[name]


def _new_state():
    return {'version': 2, 'revision': 0, 'gates': {}, 'review': False,
            'steps': {s['name']: {'status': 'waiting', 'tasks': {}, 'results': {}} for s in STEPS}}


def _read_state(pr):
    raw = pr.read_json('state.json')
    return _new_state() if raw is None else raw


@contextmanager
def _project_lock(pr, *, read_only=False):
    # 锁定独立文件，避免 state.json 原子替换时更换被锁定的文件。
    path = pr.p('.state.lock')
    if read_only and not path.is_file():
        yield
        return
    with path.open('r' if read_only else 'a') as lock:
        fcntl.flock(lock, fcntl.LOCK_SH if read_only else fcntl.LOCK_EX)
        yield


@contextmanager
def _transaction(pr):
    with _project_lock(pr):
        st = _read_state(pr)
        before = deepcopy(st)
        def save():
            nonlocal before
            if st != before:
                st['revision'] += 1
                pr.write_json(st, 'state.json')
                before = deepcopy(st)

        yield st, save
        save()


def _task_paths(pr, name, tid):
    return pr.p('tasks', name, f'{tid}.md'), pr.p('answers', name, f'{tid}.txt')


def _prompt_path(pr, name, tid):
    return pr.p('tasks', name, f'{tid}.prompt.md' if name in SHARED else f'{tid}.md')


def _prefix(pr, st):
    if st['steps']['map']['status'] != 'done':
        return {'hash': None}
    text = full_text(pr)
    return {'hash': hashlib.sha256(text.encode('utf-8')).hexdigest(), 'text': text}


def prefix(name):
    pr = Project(name)
    with _transaction(pr) as (st, _):
        return _prefix(pr, st)


def _write_prompt(pr, name, tid, doc):
    path = _prompt_path(pr, name, tid)
    pr.write_text(doc, 'tasks', name, path.name)


def _prompt(pr, step, tid, task, initial):
    name = step['name']
    path = _prompt_path(pr, name, tid)
    if not path.is_file() and name in SHARED:
        # 旧项目只存了含本章原文的任务文件，领题时按新格式重新出题。
        if task['attempt'] > 1 or task.get('retry_from'):
            doc = step['retry'](pr, {**task, 'id': tid}, task['items'])['doc']
        else:
            chapter = task['chapter'] if name == 'ledger' else None
            group = name, chapter
            if group not in initial:
                ts = step['tasks'](pr, {chapter}) if chapter is not None else step['tasks'](pr)
                initial[group] = {t['id']: t['doc'] for t in ts}
            doc = initial[group][tid]
        _write_prompt(pr, name, tid, doc)
        return doc
    return path.read_text('utf-8')


def _new_task(pr, name, current, tid, task, attempt=1, chapter=None):
    _write_prompt(pr, name, tid, task['doc'])
    chapter = task.get('chapter', chapter)
    current['tasks'][tid] = {'status': 'pending', 'items': task.get('items', []), 'attempt': attempt,
                             **({'chapter': chapter} if chapter is not None else {}),
                             **{key: task[key] for key in ('tokens', 'team', 'caseAnchors', 'caseRows',
                                                         'candidates', 'focus_order') if key in task}}


def _merge_labels(pr, current):
    from .interpret import review_data
    merged = set(current.get('chapters', []))
    chapter_retries = set(current.get('chapter_retries', []))
    open_chapters = {t['chapter'] for t in current['tasks'].values() if t['status'] not in TERMINAL}
    ready = [c for c in pr.chapters()
             if c['no'] not in open_chapters and (c['no'] not in merged or c['no'] in chapter_retries)]
    if not ready:
        return
    ready_nos = {c['no'] for c in ready}
    labels = pr.read_json('out', 'labels.json') if merged else {}
    for c in ready:
        for uid in c['units']:
            labels.pop(uid, None)
    for tid, result in sorted(current['results'].items(),
                              key=lambda pair: (current['tasks'][pair[0]].get('done_at', 0), pair[0])):
        if current['tasks'][tid]['chapter'] in ready_nos:
            labels.update(result)
    for c in ready:
        for uid in c['units']:
            labels.setdefault(uid, {'types': ['未答'], 'note': '三次都没有回答'})
    labels.update({uid: value for uid, value in review_data(pr).get('labels', {}).items() if uid in labels})
    pr.write_json(dict(sorted(labels.items())), 'out', 'labels.json')
    current['chapters'] = sorted(merged | ready_nos)
    if chapter_retries:
        current['chapter_retries'] = sorted(chapter_retries - ready_nos)


def abandoned(st, names):
    for name, step in st['steps'].items():
        if name not in names:
            continue
        for task in step.get('tasks', {}).values():
            if task['status'] == 'gave_up':
                yield name, task


def _finalize(pr, st, step, current):
    name = step['name']
    ids = sorted(current['results'])
    if name == 'outline':
        # 目录每次都交整稿。仅在重问耗尽、没有通过稿时按章数择优。
        passed = [tid for tid in ids if not current['tasks'][tid]['missing']]
        if passed:
            ids = passed
    res = [current['results'][tid] for tid in ids]
    if name in ('review', 'rereview'):
        # 最后一次交卷的缺答还没写入 state.json，必须使用本次事务的状态。
        from .review import unfinished
        res.append(unfinished(pr, st, name, res))
    if 'finalize' in step:
        step['finalize'](pr, res)
    elif name == 'label':
        if not current.get('chapters'):
            pr.write_json({}, 'out', 'labels.json')
    elif name == 'facts':
        merged = {}
        for r in res:
            merged.update(r)
        pr.write_json(merged, 'out', 'facts.json')
    elif name == 'ledger':
        from .interpret import keep_manual_entries
        from .lots import shared_ledger
        entries = [e for r in res for e in r]
        pr.write_json(keep_manual_entries(pr, shared_ledger(pr, entries)), 'out', 'ledger.json')


def _finish(pr, st, step, current, notices):
    name = step['name']
    if name == 'label':
        _merge_labels(pr, current)
    if any(t['status'] not in TERMINAL for t in current['tasks'].values()):
        return
    if name == EDIT_STEP:
        from .written_pages import finish_rewrite
        finish_rewrite(pr, st, current)
    elif 'redo' in current:
        from .interpret import finish_redo
        finish_redo(pr, st, current)
    elif 'adjustment' in current:
        from .outline import finish_adjustment
        finish_adjustment(pr, st, current)
    elif name == 'ledger' and len(current['chapters']) < len(pr.chapters()):
        return
    else:
        # 归组和重点提示必须整份通过，补问耗尽时不发布部分结果。
        if name not in ('group', 'focus') or not any(t['status'] == 'gave_up' for t in current['tasks'].values()):
            _finalize(pr, st, step, current)
        if name == 'ledger':
            from .interpret import review_data, save_review
            review = review_data(pr)
            if review.pop('dirty_chapters', None):
                save_review(pr, st, review)
    current['status'] = 'done'
    pr.log('step_done', step=name)
    notices.append(f'[{step["title"]}] 完成，共 {len(current["tasks"])} 个子任务')


def _advance(pr, st, allowed, notices, save):
    steps = st['steps']
    enabled = set(pr.meta()['gates']) | REQUIRED_GATES
    for step in STEPS:
        if 'gate' in _gate_states(st, enabled).values():
            break
        name = step['name']
        # ① 的两份产出独立生成。即使自动放行，也不能提前进入目录。
        if name == 'outline' and steps['focus']['status'] != 'done':
            break
        current = steps[name]
        if (name not in allowed or current['status'] == 'done'
                or name in ('holes', *REVIEW_STEPS, 'assemble')
                and (st.get(EDIT_STEP, {}).get('status') == 'running' or
                     steps['check'].get('backfill') and steps['check']['status'] == 'active')):
            continue
        if name == 'ledger':
            label = steps['label']
            ready = ([c['no'] for c in pr.chapters()] if label['status'] == 'done'
                     else label.get('chapters', []))
            if not ready and label['status'] != 'done':
                continue
            queued = current.get('chapters', [])
            new = set(ready).difference(queued)
            tasks = step['tasks'](pr, new) if new else []
            if current['status'] == 'waiting' or 'chapters' not in current:
                pr.log('step_start', step=name, tasks=len(tasks))
            for t in tasks:
                _new_task(pr, name, current, t['id'], t)
            current['chapters'] = sorted(set(queued) | new)
        else:
            if any(steps[d]['status'] != 'done' for d in _dependencies(st, name)):
                continue
            if step['kind'] == 'program':
                t0 = time.monotonic()
                msg = step['run'](pr)
                current['status'] = 'done'
                pr.log('program', step=name, seconds=round(time.monotonic() - t0, 1))
                notices.append(f'[{step["title"]}] {msg}')
                save()
                continue
            if not current['tasks']:
                from .rerun import snapshot_inputs
                if current['status'] == 'waiting':
                    snapshot_inputs(pr, name)
                tasks = step['tasks'](pr)
                for t in tasks:
                    _new_task(pr, name, current, t['id'], t)
                pr.log('step_start', step=name, tasks=len(tasks))
        current['status'] = 'active'
        _finish(pr, st, step, current, notices)


def _lease_start(task):
    return task.get('leased_at', task.get('issued_at', 0))


def _retry_key(tid, task):
    return f'{tid.split("-r", 1)[0]}-r{task["attempt"] + 1}'


def _retry_source(tid, task, tasks):
    if task.get('retry_from'):
        return task['retry_from']
    stem, _, suffix = tid.rpartition('-r')
    if not suffix.isdecimal():
        return None
    previous = f'{stem}-r{int(suffix) - 1}' if int(suffix) > 2 else stem
    return previous if previous in tasks else None


def _receipt(pr, step, current, tid, task):
    missing = task.get('missing', [])
    ok = not missing
    if isinstance(missing, int):
        # 旧状态只存缺漏数量，已有答案时可重算缺漏明细。
        _, ans = _task_paths(pr, step['name'], tid)
        missing = (step['check'](pr, {**task, 'id': tid}, ans.read_text('utf-8'))[1]
                   if missing and ans.is_file() else [])
    rid = task.get('retry_id', _retry_key(tid, task))
    return {'ok': ok, 'missing': missing,
            'retry_key': f'{step["name"]}/{rid}' if not ok and rid in current['tasks'] else None}


def _submit(pr, st, key, seconds, notices, *, answer_file=None, text=None):
    name, _, tid = key.partition('/')
    current = _task_steps(st).get(name)
    if not current or tid not in current['tasks']:
        raise ValueError(f'找不到子任务：{key}')
    task = current['tasks'][tid]
    step = _task_definition(name)
    if task['status'] in TERMINAL:
        return _receipt(pr, step, current, tid, task)
    if task['status'] != 'leased':
        raise ValueError(f'子任务尚未租出：{key}')
    _, ans = _task_paths(pr, name, tid)
    if text is None:
        text = answer_file.read_bytes().decode('utf-8')
    redo = current.get('redo')
    if 'adjustment' in current:
        from .outline import check_adjustment
        parsed, missing = check_adjustment(pr, task, text)
    elif redo and name == 'ledger':
        from .interpret import LEDGER_VIEWS
        from .steps import ledger_type_check
        parsed, missing = ledger_type_check(task, text, LEDGER_VIEWS[redo['view']])
    else:
        parsed, missing = step['check'](pr, {**task, 'id': tid}, text)
    if answer_file != ans:
        ans.parent.mkdir(parents=True, exist_ok=True)
        tmp = ans.with_suffix('.txt.tmp')
        tmp.write_text(text, 'utf-8')
        tmp.replace(ans)
    gave_up = bool(missing) and task['attempt'] >= MAX_ATTEMPTS
    rid = None
    if missing and not gave_up:
        if 'adjustment' in current or name == 'focus':
            doc = _prompt(pr, step, tid, task, {})
            retry = {**task, 'doc': doc + '\n\n# 请修正本轮核对结果\n\n' + '\n'.join(missing)}
        elif redo and name == 'ledger':
            retry = {**task, 'doc': _prompt(pr, step, tid, task, {})}
        else:
            retry = step['retry'](pr, {**task, 'id': tid}, missing)
            if redo:
                from .interpret import with_opinion
                retry['doc'] = with_opinion(retry['doc'], redo)
        rid = _retry_key(tid, task)
        # 重排后逻辑次数从 1 开始，任务键继续递增以保留历史补问。
        stem, attempt = rid.rsplit('-r', 1)
        number = int(attempt)
        while rid in current['tasks']:
            number += 1
            rid = f'{stem}-r{number}'
        _new_task(pr, name, current, rid, retry, task['attempt'] + 1, task.get('chapter'))
        current['tasks'][rid]['retry_from'] = tid
    now = time.time()
    if seconds is None:
        seconds = round(max(0, now - _lease_start(task)), 1)
    task.update(status='gave_up' if gave_up else 'done', done_at=now, missing=missing,
                seconds=seconds, retry_id=rid)
    current['results'][tid] = parsed
    pr.log('submitted', step=name, task=tid, seconds=seconds, missing=len(missing), retry=bool(missing) and not gave_up)
    if gave_up:
        pr.log('gave_up', step=name, task=tid, missing=missing[:50])
    _finish(pr, st, step, current, notices)
    return _receipt(pr, step, current, tid, task)


def submit(name, key, *, answer_file=None, text=None, seconds=None):
    pr = Project(name)
    with _transaction(pr) as (st, _):
        return _submit(pr, st, key, seconds, [], answer_file=answer_file, text=text)


def release(name, key):
    pr = Project(name)
    with _transaction(pr) as (st, _):
        step, _, tid = key.partition('/')
        task = _task_steps(st).get(step, {}).get('tasks', {}).get(tid)
        if task is None:
            raise ValueError(f'找不到子任务：{key}')
        if task['status'] == 'leased':
            task['status'] = 'pending'
            task.pop('leased_at', None)
            task.pop('issued_at', None)
            pr.log('released', step=step, task=tid)
        return {'key': key, 'status': task['status']}


def _poll(pr, st, allowed, notices, read_answers, save):
    now = time.time()
    for name, step in _task_steps(st).items():
        if name not in allowed or step['status'] != 'active':
            continue
        for tid, task in list(step['tasks'].items()):
            if task['status'] != 'leased':
                continue
            _, ans = _task_paths(pr, name, tid)
            if read_answers and ans.is_file() and (not task.get('requeued_at')
                                                    or ans.stat().st_mtime >= _lease_start(task)):
                seconds = round(max(0, ans.stat().st_mtime - _lease_start(task)), 1)
                _submit(pr, st, f'{name}/{tid}', seconds, notices, answer_file=ans)
                save()
            elif now - _lease_start(task) > STALE:
                task['status'] = 'pending'
                pr.log('stale', step=name, task=tid)


def _max_tokens(name, task):
    count = len(task['items'])
    if name not in SHARED and name != 'map':
        return max(32768, 16384 + 200 * count)
    return 16384 + (40 if name in ('label', 'map') else 200) * count


def _interpret_redo(st):
    return next((name for name in ('facts', 'ledger', 'focus') if 'redo' in st['steps'][name]), None)


def _skipped_steps(st):
    if not st['review']:
        return REVIEW_STEPS
    return ('rewrite', 'rereview') if st.get('review_bypass') else ()


def _lease(pr, st, limit, allowed, save, *, legacy=False, interpret_only=False, outline_only=False, isolated=None):
    from .outline import active
    notices = []
    redo = 'outline' if active(st) else _interpret_redo(st)
    scoped = interpret_only or outline_only
    if (interpret_only and redo == 'outline') or (outline_only and redo != 'outline'):
        redo = None
    if isolated:
        scoped = True
        redo = None
    steps = _task_steps(st)
    allowed = {isolated} if isolated else {redo} if redo else set() if scoped else set(allowed)
    if not isolated and st['steps']['check'].get('backfill'):
        allowed.discard('check')
    if not isolated and (st.get(EDIT_STEP, {}).get('status') == 'running' or
                         st['steps']['check'].get('backfill') and st['steps']['check']['status'] == 'active'):
        allowed.difference_update(('holes', *REVIEW_STEPS, 'assemble'))
    allowed.difference_update(_skipped_steps(st))
    paused = not scoped and pr.read_json('meta.json', default={}).get('run_intent') == 'paused'
    if not paused:
        _poll(pr, st, allowed, notices, legacy, save)
        if redo:
            current = st['steps'][redo]
            if current['status'] == 'active':
                _finish(pr, st, STEP_BY_NAME[redo], current, notices)
        elif not scoped:
            _advance(pr, st, allowed, notices, save)
    gate = None if scoped or active(st) or _interpret_redo(st) else _gate(pr, st)
    if paused or gate:
        limit = 0
    save()
    if legacy:
        inflight = sum(t['status'] == 'leased' for s in st['steps'].values() for t in s['tasks'].values())
        limit = max(0, limit - inflight)
    names = list(steps)
    if st.get('lease_cursor') in names:
        offset = names.index(st['lease_cursor']) + 1
        names = names[offset:] + names[:offset]
    queues = deque()
    for name in names:
        if name in allowed:
            pending = deque((tid, t) for tid, t in steps[name]['tasks'].items() if t['status'] == 'pending')
            if pending:
                queues.append((name, pending))
    picked, initial, pref = [], {}, None
    while queues and len(picked) < limit:
        name, queue = queues.popleft()
        tid, task = queue.popleft()
        if queue:
            queues.append((name, queue))
        prompt = _prompt(pr, _task_definition(name), tid, task, initial)
        shared = name in SHARED
        if shared and pref is None:
            pref = _prefix(pr, st)
        if legacy and shared:
            pr.write_text(pref['text'] + '\n\n' + prompt, 'tasks', name, f'{tid}.md')
        picked.append({'key': f'{name}/{tid}', 'step': name, 'id': tid, 'attempt': task['attempt'],
                       'prefix_hash': pref['hash'] if shared else None, 'prompt': prompt,
                       'max_tokens': _max_tokens(name, task)})
    for item in picked:
        name, tid = item['step'], item['id']
        steps[name]['tasks'][tid].update(status='leased', leased_at=time.time())
        if not isolated:
            st['lease_cursor'] = name
        pr.log('leased', step=name, task=tid, attempt=item['attempt'])
    counts = [_counts(step) for name, step in steps.items() if not isolated or name == isolated]
    return {'tasks': picked, 'pending': sum(c['pending'] for c in counts), 'leased': sum(c['leased'] for c in counts),
            'waiting_steps': [n for n, s in st['steps'].items() if s['status'] == 'waiting'],
            'done': _done(pr, st), 'gate': gate, 'paused': paused,
            'interpret_done': not _interpret_redo(st), 'outline_done': not active(st),
            'isolated_done': bool(isolated and steps.get(isolated, {}).get('status') == 'done')}, notices


def lease(name, limit=SLOTS, *, allowed=STEP_BY_NAME, interpret_only=False, outline_only=False, isolated=None):
    pr = Project(name)
    with _transaction(pr) as (st, save):
        return _lease(pr, st, limit, allowed, save, interpret_only=interpret_only, outline_only=outline_only,
                      isolated=isolated)[0]


def _counts(step):
    counts = dict.fromkeys(TASK_STATES, 0)
    for task in step['tasks'].values():
        counts[task['status']] += 1
    return counts


def _dependencies(st, name):
    if name == 'holes' and st['steps']['check'].get('backfill'):
        return ('write',)
    if name == 'assemble' and st['review']:
        return ('holes', 'group' if st.get('review_bypass') else 'rereview')
    return DEPENDENCIES[name]


def _gate_states(st, enabled):
    if st.get('review_reselect') or any(t['status'] == 'gave_up' for t in st['steps']['group']['tasks'].values()):
        enabled = enabled | {5}
    focus_ready = st['steps']['focus']['status'] == 'done'
    return {str(n): (
        'skipped' if n == 5 and not st['review'] and st['gates'].get('4') else
        'waiting' if st['steps'][name]['status'] != 'done' else
        'waiting' if not focus_ready and str(n) not in st['gates'] else
        st['gates'].get(str(n)) or ('gate' if n in enabled else 'automatic')
    ) for n, name in GATES.items()}


def _gate(pr, st):
    return next((int(n) for n, value in _gate_states(st, set(pr.meta()['gates']) | REQUIRED_GATES).items()
                 if value == 'gate'), None)


def _done(pr, st):
    return st['steps']['assemble']['status'] == 'done' and st['steps']['focus']['status'] == 'done' and _gate(pr, st) is None


def checkpoint(pr, st):
    gate = _gate(pr, st)
    if gate:
        return {'gate': gate}
    if _done(pr, st):
        return {'done': True}
    step = next((name for name, current in st['steps'].items() if current['status'] == 'active'), None)
    if step is None:
        step = next((name for name, current in st['steps'].items()
                     if current['status'] == 'waiting' and name not in _skipped_steps(st)), None)
    return {'step': step}


def _status(pr, st):
    from .outline import active
    steps = [{'name': s['name'], 'title': s['title'], 'status': st['steps'][s['name']]['status'],
              'tasks': _counts(st['steps'][s['name']])} for s in STEPS]
    meta = pr.meta()
    gates = _gate_states(st, set(meta['gates']) | REQUIRED_GATES)
    gate = next((int(n) for n, value in gates.items() if value == 'gate'), None)
    done = st['steps']['assemble']['status'] == 'done' and st['steps']['focus']['status'] == 'done' and gate is None
    return {'steps': steps, 'done': done, 'version': st['revision'], 'gate': gate,
            'interpret_redo': _interpret_redo(st),
            'outline_redo': active(st),
            'chapter_rewrite': st.get(EDIT_STEP, {}).get('status'),
            'check_backfill': bool(st['steps']['check'].get('backfill')),
            'gates': gates, 'review': st['review'], 'meta': meta,
            'facts': pr.read_json('out', 'facts.json', default={}),
            'state': 'gate' if gate else 'done' if done else 'waiting'}


def _read_only_status(pr):
    return _status(pr, _read_state(pr))


def status_json(name, *, read_only=False):
    pr = Project(name)
    if read_only:
        return _read_only_status(pr)
    with _transaction(pr) as (st, save):
        save()
        return _status(pr, st)


def _creation_deadline(pr, meta):
    from .lots import parent

    try:
        owner = parent(pr, meta) or pr
        if owner.p('lots.json').is_symlink():
            return None
        return owner.read_json('lots.json')['recognition']['deadline']['time']
    except (SystemExit, OSError, ValueError, KeyError, TypeError, AttributeError):
        # 未确认分包、父子关系无效或识别记录不可读时，不能采用创建时的截止时间。
        return None


def list_projects():
    from .growth import project_names
    from .project import PROJECTS

    projects = []
    for name in project_names():
        try:
            pr = Project(name)
            status = _read_only_status(pr)
            row = {'name': name, 'status': status, 'creation_deadline': _creation_deadline(pr, status['meta'])}
            if status['gate'] == 4:
                row['holes'] = _chapter_details(pr)['holes']
        except (Exception, SystemExit) as error:
            if isinstance(error, KeyError):
                reason = f'项目数据缺少字段：{error}'
            elif isinstance(error, json.JSONDecodeError):
                reason = f'项目 JSON 格式错误（第 {error.lineno} 行，第 {error.colno} 列）。'
            else:
                reason = f'无法读取项目：{error}'
            row = {'name': name, 'error': reason}
        if (PROJECTS / name).is_dir():
            projects.append(row)
    return {'projects': projects}


def project_meta(name, changes):
    from .evaluation import SETS

    pr = Project(name)
    with _project_lock(pr):
        meta = pr.meta()
        if 'gates' in changes:
            gates = changes['gates']
            if not isinstance(gates, list) or any(type(n) is not int or n not in GATES for n in gates):
                raise ValueError('关口设置必须是 1 至 6 的编号数组。')
            meta['gates'] = sorted(set(gates) | REQUIRED_GATES)
        if 'run_intent' in changes:
            if changes['run_intent'] not in ('paused', 'running'):
                raise ValueError('运行意图无效。')
            meta['run_intent'] = changes['run_intent']
        if 'dataset' in changes:
            if changes['dataset'] not in (*SETS, 'unused'):
                raise ValueError('项目用途无效。')
            meta['dataset'] = changes['dataset']
        if 'archived' in changes:
            archived = changes['archived']
            if type(archived) is not bool:
                raise ValueError('归档标记无效。')
            if meta['archived'] != archived:
                meta.update(archived=archived, archived_at=time.time() if archived else None)
                if archived:
                    meta['archived_at_step'] = checkpoint(pr, _read_state(pr))
                else:
                    meta.pop('archived_at_step', None)
        if 'result' in changes:
            if not _done(pr, _read_state(pr)):
                raise ValueError('确认终稿后才能登记投标结果。')
            result = changes['result']
            if not isinstance(result, dict) or result.get('kind') not in ('won', 'lost', 'not_submitted'):
                raise ValueError('投标结果无效。')
            day = result.get('date')
            if not isinstance(day, str) or date.fromisoformat(day).isoformat() != day:
                raise ValueError('请填写有效的结果公布日期。')
            fields = {key: result.get(key, '') for key in ('amount', 'notes')}
            if any(not isinstance(value, str) for value in fields.values()):
                raise ValueError('中标金额和备注必须是文本。')
            meta['result'] = {'kind': result['kind'], 'date': day, **fields}
        pr.write_json(meta, 'meta.json')
        if changes.get('run_intent') == 'running':
            pr.log('run_start')
        return meta


def pass_gate(name, number, decision, *, review=False):
    from . import outline
    if number in REQUIRED_GATES and decision == 'skipped':
        raise ValueError(f'关口 {number} 必须确认，不能跳过。')
    if review and (number != 4 or decision != 'confirmed'):
        raise ValueError('只能在确认关口 4 时选择做审查。')
    pr = Project(name)
    with _transaction(pr) as (st, save):
        if st['gates'].get(str(number)) == decision and (number != 4 or st['review'] == review):
            return _status(pr, st)
        if number >= 4 and (st.get(EDIT_STEP, {}).get('status') == 'running'
                            or st['steps']['check']['status'] == 'active'):
            raise ValueError('请等待逐段检查或单章重写完成。')
        if _interpret_redo(st):
            raise ValueError('请先完成当前这份解读的重做。')
        if outline.active(st):
            raise ValueError('请先完成正在进行的目录调整。')
        if _gate(pr, st) != number:
            raise ValueError(f'项目当前未停在关口 {number}。')
        if number == 2 and decision == 'confirmed':
            outline.confirm(pr, st)
        if number == 5 and decision == 'confirmed':
            from .review import blank_unhandled
            if any(t['status'] == 'gave_up' for t in st['steps']['group']['tasks'].values()):
                raise ValueError('归组未通过核对，请重试失败的子任务或跳过审查。')
            blank_unhandled(pr)
        if number == 6:
            from .delivery import confirm
            confirm(pr, st)
        st['gates'][str(number)] = decision
        if number == 5:
            st.pop('review_reselect', None)
        if number == 4:
            st['review'] = review
        if number == 5 and decision == 'skipped':
            # 跳过结论处理后直接合册，已生成的逐条审查结果仍可读。
            st['review_bypass'] = True
        pr.log('gate', number=number, decision=decision, review=review)
        save()
        return _status(pr, st)


def parse_source(name):
    pr = Project(name)
    with _transaction(pr) as (st, save):
        if st['steps']['parse']['status'] != 'done':
            _advance(pr, st, {'parse'}, [], save)
        chapters = pr.chapters()
        return {'segments': len(pr.units()), 'chapters': len(chapters)}


def export_draft(name):
    from .delivery import export_pack
    pr = Project(name)
    with _project_lock(pr):
        st = _read_state(pr)
        if st['steps']['write']['status'] != 'done':
            raise ValueError('分章写作完成后才能导出草稿。')
        f = export_pack(pr, st=st)
        return {'file': f.name, 'path': str(f)}


def _chapter_details(pr):
    from . import build
    from .assemble import unresolved

    outline = pr.read_json('out', 'outline.json', default={})
    titles = {c['id']: c['title'] for vol in outline.get('volumes', []) for c in vol['chapters']}
    bodies = pr.read_json('out', 'chapters.json', default={})
    bidder = build.bidder_info(pr)
    holes = [{'chapter': cid, 'title': titles.get(cid), **values} for cid, values in unresolved(pr, bodies, bidder).items()]
    return {'agent_name': bidder.get('授权代表'), 'bid_date': bidder.get('日期'),
            'outline_volumes': len(outline['volumes']) if 'volumes' in outline else None,
            'outline_chapters': len(titles) if 'volumes' in outline else None,
            'written_chapters': len(bodies),
            'holes': sorted(holes, key=lambda item: -item['count'])}


def project_details(name):
    from . import review
    pr = Project(name)
    events = _query_events(pr)
    start_index = next((i for i in reversed(range(len(events))) if events[i]['event'] == 'run_start'), 0)
    start = events[start_index]['t'] if events else None
    chapters = pr.chapters() or []
    ledger = pr.read_json('out', 'ledger.json')
    sections = pr.read_json('out', 'sections.json')
    groups = pr.read_json(*review.GROUPS)
    return {'segments': sum(len(c['units']) for c in chapters), 'chapters': len(chapters),
            **_chapter_details(pr),
            'ledger_count': len(ledger) if ledger is not None else None,
            'body_sections': sum(map(len, sections.values())) if sections is not None else None,
            'review_groups': len(groups) if groups is not None else None,
            'started_at': start, 'activity_at': events[-1]['t'] if events else None,
            'events': len(events) - start_index, **growth(name)}


def _selected_steps(st, step):
    if step is None:
        return st['steps'].items()
    if step not in STEP_BY_NAME:
        raise ValueError(f'未知步骤：{step}')
    return [(step, st['steps'][step])]


def tasks(name, step=None):
    pr = Project(name)
    st = _read_state(pr)
    events = _query_events(pr)
    submissions = {(e['step'], e['task']): e for e in events if e['event'] in ('answered', 'submitted')}
    groups = []
    outline = pr.read_json('out', 'outline.json', default={})
    titles = {c['id']: c['title'] for v in outline.get('volumes', []) for c in v['chapters']}
    titles_by_number = {c['no']: c['title'] for c in (pr.chapters() or [])}
    from .assemble import unresolved
    holes = unresolved(pr) if step in (None, 'holes') else {}
    for name, current in _selected_steps(st, step):
        rows = []
        for tid, task in current['tasks'].items():
            event = submissions.get((name, tid), {}) if task['status'] in TERMINAL else {}
            leased_at, done_at = _lease_start(task) or None, task.get('done_at', event.get('t'))
            seconds = task.get('seconds', event.get('seconds'))
            if seconds is None and leased_at is not None and done_at is not None:
                seconds = round(max(0, done_at - leased_at), 1)
            missing = task.get('missing', 0)
            retry_from = _retry_source(tid, task, current['tasks'])
            chapter = task.get('chapter')
            rows.append({'key': f'{name}/{tid}', 'status': task['status'], 'attempt': task['attempt'],
                         'leased_at': leased_at, 'done_at': done_at, 'seconds': seconds,
                         'missing': len(missing) if isinstance(missing, list) else missing,
                         'chapter': chapter, 'title': titles.get(chapter, titles_by_number.get(chapter)),
                         'holes': holes.get(chapter),
                         'retry_from': f'{name}/{retry_from}' if retry_from else None})
        groups.append({'name': name, 'title': STEP_BY_NAME[name]['title'], 'status': current['status'], 'tasks': rows})
    done = [g['name'] for g in groups if g['status'] == 'done']
    recent = [e.get('step') for e in reversed(events) if e['event'] in ('step_done', 'program')]
    latest = next((n for n in recent if n in done), done[-1] if done else None)
    return {'steps': groups, 'latest_completed_step': latest}


def _query_events(pr):
    # 状态文件通过原子替换发布。事件追加若尚未写完，只读到最后一个完整行。
    path = pr.p('events.jsonl')
    if not path.is_file():
        return []
    data = path.read_bytes()
    return [json.loads(line) for line in data.split(b'\n')[:-1] if line]


def partial(name):
    pr = Project(name)
    st = _read_state(pr)
    steps = st['steps']
    label = steps['label']
    chapters = pr.chapters() or []
    merged = set(label.get('chapters', []))
    if label['status'] == 'done':
        merged.update(c['no'] for c in chapters)
    completed = [c for c in chapters if c['no'] in merged]
    labels = pr.read_json('out', 'labels.json', default={})
    counts = Counter(t for c in completed for uid in c['units'] for t in labels.get(uid, {}).get('types', []))

    current = steps['ledger']
    if current['status'] == 'done' or 'redo' in current:
        ledger = pr.read_json('out', 'ledger.json', default=[])
    else:
        ledger = [entry for result in current['results'].values() for entry in result]
    return {
        'label': {'chapters': [{'no': c['no'], 'title': c['title']} for c in completed], 'counts': dict(counts)},
        'ledger': {'total': len(ledger), 'entries': ledger[:50]},
    }


def passed_tasks(pr, st):
    passed = {(e['step'], e['task']) for e in _query_events(pr)
              if e['event'] in ('answered', 'submitted') and e['step'] in STEP_BY_NAME and not e.get('missing')}
    for name, current in st['steps'].items():
        for tid, task in current['tasks'].items():
            if task['status'] == 'done' and not task.get('missing'):
                passed.add((name, tid))
            else:
                passed.discard((name, tid))
    return [(name, tid) for name, tid in sorted(passed) if _task_paths(pr, name, tid)[1].is_file()]


def growth(name, step=None):
    from .growth import project_growth
    return project_growth(Project(name), step)


def requeue(name, step=None):
    pr = Project(name)
    count = 0
    with _transaction(pr) as (st, _):
        for name, current in _selected_steps(st, step):
            # 单份重做失败后从解读页重新出题。
            if 'redone_view' in current:
                continue
            for tid, task in current['tasks'].items():
                if task['status'] != 'gave_up':
                    continue
                for field in ('leased_at', 'issued_at', 'done_at', 'seconds', 'missing', 'retry_id'):
                    task.pop(field, None)
                retry_from = _retry_source(tid, task, current['tasks'])
                if retry_from:
                    task['retry_from'] = retry_from
                task.update(status='pending', attempt=1, requeued_at=time.time())
                current['status'] = 'active'
                if name == 'label':
                    current['chapter_retries'] = sorted(set(current.get('chapter_retries', [])) | {task['chapter']})
                pr.log('requeued', step=name, task=tid, attempt=1)
                count += 1
    return {'count': count}


def status(name):
    info = status_json(name)
    if info['done']:
        return '全部完成'
    if info['gate']:
        return f'等待人工关口 {info["gate"]}'
    steps = [s for s in info['steps'] if s['status'] == 'active']
    if not steps:
        steps = [next(s for s in info['steps'] if s['status'] == 'waiting')]
    return '\n'.join(f'当前步骤：{s["title"]}；子任务状态：{s["tasks"]}' for s in steps)


def next_actions(name):
    pr = Project(name)
    with _transaction(pr) as (st, save):
        batch, out = _lease(pr, st, SLOTS, STEP_BY_NAME, save, legacy=True)
        active = [(n, s) for n, s in st['steps'].items() if s['status'] == 'active']
    if batch['done']:
        out.append(f'全部步骤已完成。解读和审查结果在 {pr.p("out", "views")}/ ，投标文件在 {pr.p("out", "docx")}/ 。运行 bid report {name} 查看耗时。')
        return '\n'.join(out)
    if batch['gate']:
        return '\n'.join([*out, f'等待人工关口 {batch["gate"]}，请用 bid gate 确认后继续。'])
    if batch['paused']:
        return '\n'.join([*out, '项目已暂停，请继续运行后再领题。'])
    inflight = []
    for n, s in active:
        counts = _counts(s)
        inflight.extend(f'{n}-{tid}' for tid, t in s['tasks'].items() if t['status'] == 'leased')
        out.append(f'当前步骤：{STEP_BY_NAME[n]["title"]}（已完成 {counts["done"] + counts["gave_up"]}/{len(s["tasks"])}，进行中 {counts["leased"]}）')
    if batch['tasks']:
        out.append(f'请立即派出以下 {len(batch["tasks"])} 个子任务，可以同时派出；提示词原样使用：')
        for t in batch['tasks']:
            doc, ans = _task_paths(pr, t['step'], t['id'])
            out.append(f'\n子任务名称：{t["step"]}-{t["id"]}\n提示词：读取文件 {doc} ，严格按其中的规则作答，'
                       f'把完整回答写入文件 {ans} （只写回答本身，不写解释）。写完只回复“已写入”。')
        out.append(f'\n派出后等待子任务完成通知；每收到一个完成通知，就再运行一次：bid next {name}')
    else:
        out.append(f'没有新的子任务可派，正在等待：{", ".join(inflight)}。收到完成通知后再运行：bid next {name}')
    return '\n'.join(out)


def report(name, *, since=None):
    pr = Project(name)
    with _project_lock(pr):
        ev = pr.events()
    if since is not None:
        ev = ev[since:]
    if not ev:
        return '没有记录'
    lines = ['| 步骤 | 子任务数 | 墙钟耗时(秒) | 单个子任务中位耗时(秒) | 补问次数 |', '|---|---|---|---|---|']
    t_start = ev[0]['t']
    for s in STEPS:
        n = s['name']
        se = [e for e in ev if e.get('step') == n]
        if not se:
            continue
        if s['kind'] == 'program':
            lines.append(f'| {s["title"]} | — | {sum(e["seconds"] for e in se if e["event"] == "program")} | — | — |')
            continue
        start = min((e['t'] for e in se if e['event'] in ('step_start', 'issued', 'leased')), default=se[0]['t'])
        answers = [e for e in se if e['event'] in ('answered', 'submitted')]
        end = max(e['t'] for e in se)
        secs = sorted(e['seconds'] for e in answers)
        retries = sum(bool(e.get('retry', e['missing'])) for e in answers)
        med = round(secs[len(secs) // 2]) if secs else 0
        lines.append(f'| {s["title"]} | {len(secs)} | {round(end - start)} | {med} | {retries} |')
    lines.append(f'\n总墙钟：{round(ev[-1]["t"] - t_start)} 秒（含等待与前缀预热）')
    return '\n'.join(lines)
