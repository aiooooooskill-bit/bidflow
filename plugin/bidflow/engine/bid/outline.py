"""确认目录、人工归章及按意见重跑目录步骤。"""
from __future__ import annotations

import re
from copy import deepcopy
from uuid import uuid4

from . import build, engine, interpret
from .project import Project

BUCKETS = ('other', 'skipped', 'review')
UNASSIGNED = 'unassigned'
VIEW = ('out', 'outline.json')


def chapters(outline):
    return {c['id']: c for volume in outline.get('volumes', []) for c in volume['chapters']}


def review_entries(outline):
    return set(outline.get('review', ())) | set(outline.get('audit', ()))


def _buckets(outline):
    review = review_entries(outline)
    return {
        'other': set(outline.get('other', ())),
        'skipped': set(outline.get('skipped', ())) - review,
        'review': review,
    }


def _unassigned(outline, ledger):
    covered = set().union(*_buckets(outline).values(), *(c['entries'] for c in chapters(outline).values()))
    return [row['no'] for row in ledger if row['no'] not in covered]


def unresolved(st, outline, unassigned):
    """按最终目录核对放弃任务。骨架整稿择优，采用稿漏项可能与末稿不同。"""
    expected = set()
    volume_refs = {n for v in outline.get('volumes', ()) for n in v.get('refs', ())}
    for name, task in engine.abandoned(st, ('outline', 'assign')):
        expected.update(set(task['items']) - volume_refs if name == 'outline' else task['missing'])
    return expected.intersection(unassigned)


def active(st):
    return 'adjustment' in st['steps']['outline']


def _editable(st):
    # 截止到正文分节开始，防止顺序编号重用后与已生成的资料或成稿错配。
    return st['steps']['assign']['status'] == 'done' and st['steps']['sections']['status'] == 'waiting'


def _read(pr, st):
    outline = pr.read_json(*VIEW, default={})
    ledger = pr.read_json('out', 'ledger.json', default=[])
    ready = bool(outline) and st['steps']['assign']['status'] == 'done'
    volumes = outline.get('volumes', []) if ready else []
    unit_ids = [c['template'] for c in chapters(outline).values() if c.get('template')]
    units = pr.unit_map() if unit_ids else {}
    sections = {units[uid]['path'][0] for uid in unit_ids if uid in units and units[uid].get('path')}
    format_heading = next(iter(sections)) if len(sections) == 1 else ''
    # 章节式标题才缩成“第六章”等。附件式结构使用通用标题。
    match = re.match(r'^第[零〇一二三四五六七八九十百\d]+章', format_heading)
    adjustment = st.get('outline_adjustment')
    unassigned = _unassigned(outline, ledger)
    pending = unresolved(st, outline, unassigned)
    return {
        'ready': ready, 'editable': ready and _editable(st), 'revision': st['revision'],
        'volumes': volumes, 'ledger': ledger, 'buckets': {
            **{key: sorted(values) for key, values in _buckets(outline).items()},
            UNASSIGNED: sorted(unassigned, key=lambda no: no not in pending),
        },
        'unresolved': sorted(pending),
        'skip_reasons': outline.get('skip_reasons', {}) if ready else {},
        'format_heading': match.group() if match else None,
        'sections': {cid: len(rows) for cid, rows in pr.read_json('out', 'sections.json', default={}).items()},
        'adjustment': {key: adjustment[key] for key in ('status', 'changed', 'undoable') if key in adjustment}
        if ready and adjustment else None,
    }


def move_chapter_entries(outline, nos, target):
    """整条移动。原件章之间保留该条的全部证明组，移出后不留下旧挂接。"""
    by_id = chapters(outline)
    picked = set(nos)
    proofs = {}
    for key, chapter in by_id.items():
        if key == target:
            continue
        chapter['entries'] = [no for no in chapter['entries'] if no not in picked]
        source = chapter.get('proofs', {})
        for no in picked.intersection(source):
            proofs[no] = source.pop(no)
        if 'attached' in chapter:
            chapter['attached'] = [no for no in chapter['attached'] if no not in picked]
    if target in by_id:
        dest = by_id[target]
        dest['entries'] = list(dict.fromkeys([*dest['entries'], *nos]))
        if proofs and dest['form'] == '原件':
            dest.setdefault('proofs', {}).update(proofs)


def _move(outline, nos, target, *, reason=None):
    picked = set(nos)
    buckets = _buckets(outline)
    reasons = dict(outline.get('skip_reasons', {}))
    for no in picked:
        if target == 'skipped' and reason:
            reasons[no] = reason
        elif target != 'skipped':
            reasons.pop(no, None)
    outline['skip_reasons'] = reasons
    for key in BUCKETS:
        buckets[key].difference_update(picked)
    move_chapter_entries(outline, nos, target)
    if target in buckets:
        buckets[target].update(picked)
    outline.update({key: sorted(values) for key, values in buckets.items()})
    outline.pop('audit', None)


def remove_entry(pr, st, outline, no):
    """撤销手工条目时，保留其他条目的归章、指定审查及跳过理由。"""
    adjustment = st.get('outline_adjustment', {})
    if adjustment.get('status') == 'done' and adjustment.get('undoable', True):
        before = pr.read_json(*_backup_path(adjustment))
        if _destinations(before, [no])[no] != [UNASSIGNED]:
            st.pop('outline_adjustment')
    if _destinations(outline, [no])[no] == [UNASSIGNED]:
        return
    move_chapter_entries(outline, [no], None)
    for bucket in (*BUCKETS, 'audit'):
        if no in outline.get(bucket, ()):
            outline[bucket].remove(no)
    build.write_outline(pr, outline)
    st['outline_revision'] = st.get('outline_revision', 0) + 1


def _renumber(outline):
    ids = {}
    for volume in outline['volumes']:
        for n, chapter in enumerate(volume['chapters'], 1):
            next_id = f'{volume["id"]}C{n:02d}'
            ids[chapter['id']] = next_id
            chapter['id'] = next_id
    return ids


def _sync_assignments(pr, st, before, outline, ids, *, restore=None):
    # 历史台账 JSON 保存条款本身。章编号引用保存在归章结果和原文人工指定记录里。
    reverse = {no: c for c in chapters(outline).values() for no in c['entries']}
    skipped = _buckets(outline)['skipped']
    for result in st['steps']['assign']['results'].values():
        for no in list(result):
            if no in reverse:
                c = reverse[no]
                result[no] = {'chapter': c['id']}
                if no in c.get('proofs', {}):
                    result[no].update(proof=c['proofs'][no], after=False)
                if no in c.get('attached', ()):
                    result[no]['attached'] = True
            elif no in skipped:
                result[no] = {'skip': True, 'reason': outline.get('skip_reasons', {}).get(no, '')}
            else:
                del result[no]

    data = interpret.review_data(pr)
    if restore is not None:
        assignments = restore
    else:
        assignments = {}
        old = chapters(before)
        new = chapters(outline)
        ledger = pr.read_json('out', 'ledger.json') if data.get('assignments') else []
        # 人工指定只在原目标及其条目仍有效时延续，避免后续重跑恢复被移动的条目。
        for uid, target in data.get('assignments', {}).items():
            nos = {entry['no'] for entry in ledger if uid in entry['refs']}
            if target == interpret.AUDIT:
                if nos <= review_entries(outline):
                    assignments[uid] = target
                continue
            cid = target['id']
            mapped = ids.get(cid)
            if mapped and cid in old and target['title'] == old[cid]['title'] and nos <= set(new[mapped]['entries']):
                assignments[uid] = {'id': mapped, 'title': new[mapped]['title']}
    if data.get('assignments', {}) != assignments:
        data['assignments'] = assignments
        interpret.save_review(pr, st, data)


def _save(pr, st, before, outline, ids, *, restore=None):
    build.write_outline(pr, outline)
    _sync_assignments(pr, st, before, outline, ids, restore=restore)
    st['outline_revision'] = st.get('outline_revision', 0) + 1


def _commit(pr, st, before, outline, ids, action, obj, old, new):
    if before != outline:
        _save(pr, st, before, outline, ids)
        if st.get('outline_adjustment', {}).get('status') in ('done', 'failed'):
            st.pop('outline_adjustment')
        interpret.record(pr, action, obj, old, new)
    return _read(pr, st)


def confirm(pr, st):
    outline = pr.read_json(*VIEW)
    if outline is None:
        raise ValueError('尚未生成响应文件目录。')
    before = deepcopy(outline)
    unassigned = _unassigned(outline, pr.read_json('out', 'ledger.json', default=[]))
    pending = unresolved(st, outline, unassigned)
    nos = [n for n in unassigned if n not in pending]
    if nos:
        _move(outline, nos, 'review')
        _save(pr, st, before, outline, {cid: cid for cid in chapters(outline)})
    else:
        build.write_outline(pr, outline)
    if st.get('outline_adjustment', {}).get('status') == 'done':
        st['outline_adjustment']['undoable'] = False
    interpret.record(pr, 'confirm-outline', '②', {'unassigned': nos}, {'review': nos})


def _valid_title(value):
    title = interpret._text(value, 200)
    if not title or len(title.splitlines()) != 1:
        raise ValueError('请输入一行章节名称。')
    return title


def _destinations(outline, nos):
    places = {**_buckets(outline), **{cid: set(c['entries']) for cid, c in chapters(outline).items()}}
    return {no: [key for key, entries in places.items() if no in entries] or [UNASSIGNED] for no in nos}


def edit(pr, st, action, form):
    before = pr.read_json(*VIEW)
    outline = deepcopy(before)
    by_id = chapters(outline)
    ids = {cid: cid for cid in by_id}
    if action in ('move-outline-entries', 'review-unassigned'):
        ledger = pr.read_json('out', 'ledger.json')
        known = {e['no'] for e in ledger}
        nos = form.get('entries') if action == 'move-outline-entries' else _unassigned(outline, ledger)
        if not isinstance(nos, list) or any(not isinstance(n, str) or n not in known for n in nos):
            raise ValueError('请选择有效的台账条目。')
        nos = list(dict.fromkeys(nos))
        if not nos:
            return _read(pr, st)
        target = form.get('destination') if action == 'move-outline-entries' else 'review'
        if not isinstance(target, str) or target not in {*by_id, *BUCKETS, UNASSIGNED}:
            raise ValueError('请选择有效的条目去向。')
        old = _destinations(outline, nos)
        _move(outline, nos, target, reason='用户在归章确认页指定不响应')
        return _commit(pr, st, before, outline, ids, action, nos, old, target)

    cid = form.get('chapter')
    volume = next((v for v in outline['volumes'] if v['id'] == form.get('volume')), None)
    if action == 'add-outline-chapter':
        writing = form.get('form')
        if volume is None or writing not in build.FORMS:
            raise ValueError('请选择有效的卷和写法。')
        cid = f'{volume["id"]}C{len(volume["chapters"]) + 1:02d}'
        chapter = {'id': cid, 'title': _valid_title(form.get('title')), 'form': writing, 'entries': [],
                   'refs': [], 'template': None, 'template_end': None}
        volume['chapters'].append(chapter)
        old, new = None, chapter
    elif action == 'order-outline-chapters':
        order = form.get('order')
        old = [c['id'] for c in volume['chapters']] if volume else []
        if not old or not isinstance(order, list) or any(not isinstance(n, str) for n in order) or sorted(order) != sorted(old):
            raise ValueError('请提交同一卷内的完整章节顺序。')
        volume['chapters'] = [by_id[n] for n in order]
        ids = _renumber(outline)
        cid, new = volume['id'], order
    else:
        if not isinstance(cid, str) or cid not in by_id:
            raise ValueError('找不到选中的章节。')
        chapter = by_id[cid]
        old = deepcopy(chapter)
        if action == 'rename-outline-chapter':
            chapter['title'] = _valid_title(form.get('title'))
            new = chapter
        else:
            volume = next(v for v in outline['volumes'] if chapter in v['chapters'])
            volume['chapters'].remove(chapter)
            _move(outline, old['entries'], UNASSIGNED)
            ids = _renumber(outline)
            new = {'destination': UNASSIGNED}
    return _commit(pr, st, before, outline, ids, action, cid, old, new)


def _backup_path(run):
    return ('out', '_history', f'目录调整-{run["id"]}', 'outline.json')


def _current_outline_prompt(outline):
    lines = []
    for volume in outline['volumes']:
        name = volume['name'].replace('|', r'\|')
        lines.append(f'册：{name} | {",".join(volume["refs"])}')
        for chapter in volume['chapters']:
            title = chapter['title'].replace('|', r'\|')
            template = '-'.join(n for n in (chapter.get('template'), chapter.get('template_end')) if n) or '无'
            lines.append(f'章：{name} | {title} | {chapter["form"]} | {",".join(chapter["refs"])}'
                         f' | {template} | {chapter["id"]}')
            lines.append(f'当前归章：{",".join(chapter["entries"])}')
    lines.append('其他：' + ','.join(outline.get('other', [])))
    return '\n'.join(lines)


def start_adjustment(pr, st, form):
    opinion = interpret._text(form.get('opinion'), 4000)
    if not opinion:
        raise ValueError('请填写你的意见。')
    run = {'id': uuid4().hex[:12], 'status': 'running', 'opinion': opinion}
    outline = pr.read_json(*VIEW)
    pr.write_json(outline, *_backup_path(run))
    task = build.outline_tasks(pr)[0]
    ledger = pr.read_json('out', 'ledger.json')
    locations = {**_buckets(outline), UNASSIGNED: _unassigned(outline, ledger)}
    location_labels = {'other': '全文格式要求', 'skipped': '不需写进文件', 'review': '交给逐条审查', UNASSIGNED: '没有去向'}
    task['doc'] += ('\n\n# 当前已归章的响应文件目录\n\n'
                    + _current_outline_prompt(outline)
                    + '\n\n# 台账及当前目录外的去向\n\n'
                    + '\n'.join(f'{location_labels[key]}：{",".join(sorted(nos))}' for key, nos in locations.items())
                    + '\n' + '\n'.join(build._entry_line(e) for e in ledger)
                    + '\n\n# 本次输出要求\n\n输出完整的册、章和其他。章行最后附第六栏“原章编号”，新增章写“新章”。'
                    '更名或换序仍应填写原章编号，保留现有条目归属。删除的章节不再输出。'
                    '册名或章名含竖线时，写成“\\|”。'
                    '需要改变归属的条目另起一行写“条目：R编号 | 去向”。去向可为新的章编号（如 V1C02，按输出的册和章顺序计数）、'
                    '全文格式要求、交给逐条审查、不需写进文件、没有去向。未列出的条目沿用现有去向，原章被删除的条目回到没有去向。'
                    '改为不需写进文件时必须另加理由，写“条目：R编号 | 不需写进文件 | 一句话理由”。'
                    '现有全文格式要求如需改去向，也用条目行说明。保留台账编号和内容，不输出更改台账的指令。')
    task['doc'] = interpret.with_opinion(task['doc'], run)
    previous = st['steps']['outline']
    current = {'status': 'active', 'tasks': {}, 'results': {}, 'adjustment': run, 'previous': previous}
    engine._new_task(pr, 'outline', current, f'p33-{run["id"]}', task)
    pending = interpret.write_pending(
        pr, f'目录调整-{run["id"]}', '组织/响应文件目录.md', '用户要求按意见调整目录',
        '目录调整意见', '人工确认目录时提出的意见。', '目录骨架与条目归章的任务文件。', opinion)
    st['steps']['outline'] = current
    st['outline_adjustment'] = run
    interpret.record(pr, 'adjust-outline', '目录', None, {'opinion': opinion})
    pr.log('outline_adjust', id=run['id'])
    return {'step': 'outline', 'pending': pending}


def check_adjustment(pr, task, text):
    parsed, missing = build.outline_check(pr, task, text, include_origin=True)
    old = chapters(pr.read_json(*VIEW))
    seen = set()
    units = pr.unit_map()
    for chapter in (c for v in parsed['volumes'] for c in v['chapters']):
        origin = chapter['origin']
        if origin and (origin not in old or origin in seen):
            missing.append('原章编号无效或重复：' + origin)
        if origin:
            seen.add(origin)
        start, end = chapter['template'], chapter['template_end']
        if start and (start not in units or (end and (end not in units or int(end[1:]) < int(start[1:])))):
            missing.append('模板位置无效：' + chapter['title'])
        if not chapter['title']:
            missing.append('章节名称不能为空')
    ids = {f'V{vi}C{ci:02d}' for vi, v in enumerate(parsed['volumes'], 1) for ci, _ in enumerate(v['chapters'], 1)}
    if not ids:
        missing.append('请至少输出一个章节')
    known = {e['no'] for e in pr.read_json('out', 'ledger.json')}
    if not set(parsed['other']) <= known:
        missing.append('全文格式要求含有未知条目')
    moves, reasons = {}, {}
    destinations = {'全文格式要求': 'other', '交给逐条审查': 'review', '不需写进文件': 'skipped', '没有去向': UNASSIGNED}
    for line in text.splitlines():
        match = re.fullmatch(r'\s*[-*]?\s*条目\s*[：:]\s*(\S+?)\s*[|｜]\s*([^|｜\s]+)(?:\s*[|｜]\s*([^|｜]+))?\s*', line)
        if match:
            no, target, reason = match.groups()
            needs_reason = destinations.get(target) == 'skipped'
            if (no in known and target in (ids | destinations.keys()) and no not in moves
                    and needs_reason == bool(reason and reason.strip())):
                moves[no] = destinations.get(target, target)
                if needs_reason:
                    reasons[no] = reason.strip()
                continue
        elif not re.match(r'^\s*[-*]?\s*条目\s*[：:]', line):
            continue
        missing.append('条目去向无效：' + line.strip()[:100])
    return {**parsed, 'moves': moves, 'skip_reasons': reasons}, missing


def _result_outline(before, result):
    old = chapters(before)
    outline = {**before, 'volumes': deepcopy(result['volumes'])}
    ids = {}
    claimed = {c['origin'] for v in outline['volumes'] for c in v['chapters'] if c['origin']}
    for vi, volume in enumerate(outline['volumes'], 1):
        volume['id'] = f'V{vi}'
        for ci, chapter in enumerate(volume['chapters'], 1):
            cid = f'V{vi}C{ci:02d}'
            origin = chapter.pop('origin')
            chapter['id'] = cid
            if origin is None:
                matches = [key for key, value in old.items() if value['title'] == chapter['title'] and key not in claimed]
                if len(matches) == 1 and not chapter.pop('new_chapter', False):
                    origin = matches[0]
                    claimed.add(origin)
            chapter.pop('new_chapter', None)
            chapter['entries'] = list(old[origin]['entries']) if origin else []
            if origin:
                for key in ('attached', 'proofs'):
                    if key in old[origin]:
                        chapter[key] = deepcopy(old[origin][key])
                ids[origin] = cid
    for no in set(result['other']) - _buckets(before)['other']:
        _move(outline, [no], 'other')
    for no, destination in result['moves'].items():
        _move(outline, [no], destination, reason=result['skip_reasons'].get(no))
    return outline, ids


def finish_adjustment(pr, st, current):
    run = current['adjustment']
    st['steps']['outline'] = current['previous']
    if any(t['status'] == 'gave_up' for t in current['tasks'].values()):
        st['outline_adjustment'] = {**run, 'status': 'failed'}
        pr.log('outline_adjust_failed', id=run['id'])
        return
    before = pr.read_json(*VIEW)
    result = current['results'][sorted(current['results'])[-1]]
    outline, ids = _result_outline(before, result)
    old, new = chapters(before), chapters(outline)
    changed = [c['title'] for cid, c in new.items()
               if not any(ids.get(oid) == cid and o == c for oid, o in old.items())]
    changed.extend(c['title'] for oid, c in old.items() if oid not in ids)
    pr.write_json({'assignments': interpret.review_data(pr).get('assignments', {}),
                   'results': st['steps']['assign']['results']}, *_backup_path(run)[:-1], 'assignments.json')
    _save(pr, st, before, outline, ids)
    st['outline_adjustment'] = {**run, 'status': 'done', 'changed': list(dict.fromkeys(changed))}
    pr.log('outline_adjust_done', id=run['id'])


def _undo(pr, st):
    run = st.get('outline_adjustment', {})
    if run.get('status') != 'done' or run.get('undoable') is False:
        raise ValueError('没有可撤销的目录调整。')
    before = pr.read_json(*VIEW)
    backup = pr.read_json(*_backup_path(run))
    saved = pr.read_json(*_backup_path(run)[:-1], 'assignments.json')
    _save(pr, st, before, backup, {}, restore=saved['assignments'])
    st['steps']['assign']['results'] = saved['results']
    st.pop('outline_adjustment')
    interpret.record(pr, 'undo-outline', '目录', run['changed'], {'restored': run['id']})
    return _read(pr, st)


QUERY = 'outline'
MUTATIONS = {'rename-outline-chapter', 'add-outline-chapter', 'delete-outline-chapter', 'order-outline-chapters',
             'move-outline-entries', 'review-unassigned', 'adjust-outline', 'undo-outline'}


def command(name, action, form=None):
    pr = Project(name)
    if action == QUERY:
        with engine._project_lock(pr):
            return _read(pr, engine._read_state(pr))
    if not isinstance(form, dict):
        raise ValueError('目录操作参数必须是对象。')
    with engine._transaction(pr) as (st, save):
        if not _editable(st) or not pr.p(*VIEW).is_file():
            raise ValueError('目录在条目归章完成后、正文分节开始前可编辑。')
        if active(st) or engine._interpret_redo(st):
            raise ValueError('请先完成正在进行的调整或重做。')
        if 'revision' in form and form['revision'] != st['revision']:
            raise ValueError('项目已更新，请刷新后再试。')
        if action == 'adjust-outline':
            return start_adjustment(pr, st, form)
        if action == 'undo-outline':
            _undo(pr, st)
        else:
            edit(pr, st, action, form)
        save()
        return _read(pr, st)
