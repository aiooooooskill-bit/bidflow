"""招标原文与解读的查询、人工复核及单份重做。"""
from __future__ import annotations

import json
import re
from datetime import date, datetime, timezone
from unicodedata import normalize
from uuid import uuid4

from . import engine, focus, steps, views
from .project import Project
from .scoring import parse_score

FACT_VIEW = views.VIEWS[0][0]
FOCUS_VIEW = '重点提示'
LEDGER_VIEWS = {name: typ for name, typ in views.VIEWS if typ}
VIEW_NAMES = {FACT_VIEW, *LEDGER_VIEWS}
AUDIT = 'audit'
BASIC_FACTS = {
    '采购人': '采购人', '采购方式': '采购方式', '服务期': '服务期或交付期',
    '递交截止': '递交截止时间', '递交方式和地点': '递交方式和地点',
    '预算或最高限价': '预算或最高限价', '履约保证金': '履约保证金',
}


def review_data(pr):
    return pr.read_json('review', 'interpret.json', default={})


def save_review(pr, st, review):
    pr.write_json(review, 'review', 'interpret.json')
    st['interpret_revision'] = st.get('interpret_revision', 0) + 1


def record(pr, step, obj, old, new):
    path = pr.p('samples', 'human.jsonl')
    path.parent.mkdir(exist_ok=True)
    with path.open('a', encoding='utf-8') as stream:
        stream.write(json.dumps({
            'step': step, 'object': obj, 'old': old, 'new': new,
            'time': datetime.now(timezone.utc).isoformat(),
        }, ensure_ascii=False) + '\n')


def human_samples(pr):
    path = pr.p('samples', 'human.jsonl')
    return path.read_bytes().count(b'\n') if path.is_file() else 0


def _source_unit(units, uid):
    if not isinstance(uid, str) or uid not in units:
        raise ValueError('找不到该原文段落。')
    return units[uid]


def locate_word(pr, _st, form):
    uid = form.get('unit')
    unit = _source_unit(pr.unit_map(), uid)
    return {'unit': uid, 'text': unit['text'], **({'source': unit['source']} if 'source' in unit else {})}


def _view(name):
    if not isinstance(name, str) or name not in VIEW_NAMES:
        raise ValueError('解读产出无效。')
    return name


def _text(value, maximum):
    if not isinstance(value, str) or len(value) > maximum:
        raise ValueError(f'请输入不超过 {maximum} 个字的文本。')
    return value.strip()


def _outline_chapters(outline):
    return [c for v in outline.get('volumes', []) for c in v['chapters']]


def _entries(pr):
    return pr.read_json('out', 'ledger.json', default=[])


def _manual_entries(ledger, review):
    registered = review.get('ledger_entries', {})
    return [e for e in ledger if e.get('human') is True and e['no'] in registered
            and registered[e['no']].get('human') is True
            and set(registered[e['no']]['refs']) == set(e['refs'])]


def _undo_step(st, outline, no):
    """只回退实际使用过该编号的流程，事后补录不能清掉整包产出。"""
    steps = st['steps']

    def asked(name):
        return any(no in task['items'] for task in steps[name]['tasks'].values())

    chapters = _outline_chapters(outline)
    if asked('outline') or any(no in row.get('refs', ()) for row in [*outline.get('volumes', ()), *chapters]):
        return 'outline'
    if asked('assign') or any(no in result for result in steps['assign']['results'].values()):
        return 'assign'
    if steps['sections']['status'] != 'waiting' and (
            any(no in c['entries'] for c in chapters) or asked('write')
            or any(no in section['entries'] for result in steps['sections']['results'].values()
                   for sections in result.values() for section in sections)):
        return 'sections'
    if asked('review') or asked('rereview'):
        return 'review'
    return None


def source(pr, st):
    chapters = pr.chapters() or []
    outline = pr.read_json('out', 'outline.json', default={})
    gates = engine._gate_states(st, set(pr.meta()['gates']))
    ledger = _entries(pr)
    review = review_data(pr)
    return {
        'chapters': chapters, 'units': pr.units() if chapters else [],
        'labels': pr.read_json('out', 'labels.json', default={}), 'ledger': ledger,
        'facts': pr.read_json('out', 'facts.json', default={}),
        'assignable': gates.get('2') in ('confirmed', 'automatic'),
        'output_chapters': [{k: c[k] for k in ('id', 'title', 'entries')} for c in _outline_chapters(outline)],
        'assignments': review.get('assignments', {}),
    }


def search_units(pr, form):
    query = ''.join(normalize('NFKC', _text(form.get('query'), 1000)).split())
    if not query or not pr.p('parse', 'units.jsonl').is_file():
        return []
    labels = pr.read_json('out', 'labels.json', default={})
    chapters = {c['no']: c['title'] for c in pr.chapters() or []}
    hits = []
    for position, unit in enumerate(pr.units(), 1):
        text = unit['text']
        # 单个原字符可能展开成多个字符。保留原文下标，截取时不损失空格和标点。
        chars, offsets = [], []
        for i, char in enumerate(text):
            for part in normalize('NFKC', char):
                if not part.isspace():
                    chars.append(part)
                    offsets.append(i)
        start = ''.join(chars).find(query)
        if start < 0:
            continue
        first, last = offsets[start], offsets[start + len(query) - 1] + 1
        uid = unit['id']
        hits.append({'unit': uid, 'chapter': unit['chapter'], 'position': position,
                     'path': unit['path'] or [chapters[unit['chapter']]],
                     'snippet': text[max(0, first - 40):last + 40],
                     'label': labels.get(uid)})
        if len(hits) == 50:
            break
    return hits


def overview(pr, st):
    labels = pr.read_json('out', 'labels.json', default={})
    facts = pr.read_json('out', 'facts.json', default={})
    ledger = _entries(pr)
    review = review_data(pr)
    ready = st['steps']['views']['status'] == 'done'
    redo = engine._interpret_redo(st)
    current = st['steps']['focus']
    status = current['status']
    items = None
    if status == 'done':
        if not any(t['status'] == 'gave_up' for t in current['tasks'].values()):
            items = pr.read_json('out', 'focus.json')
        if items is None:
            status = 'failed'
    outline = pr.read_json('out', 'outline.json', default={})
    return {
        'ready': ready,
        'focus': {'status': status, 'items': items},
        'facts': facts, 'ledger_total': len(ledger),
        'basic': {title: facts.get(key) for title, key in BASIC_FACTS.items()},
        'score': parse_score(pr.units(), ledger, _outline_chapters(outline)) if pr.p('parse', 'units.jsonl').is_file() else None,
        'manual': [{**e, 'rerun': _undo_step(st, outline, e['no'])} for e in _manual_entries(ledger, review)],
        'views': {name: views.ledger_view(labels, ledger, typ) for name, typ in LEDGER_VIEWS.items()},
        'files': [name for name, _ in views.VIEWS
                  if pr.p('out', 'views', name + '.md').is_file()],
        'checked': review.get('checked', {}), 'dirty_chapters': review.get('dirty_chapters', {}),
        'redo': st['steps'][redo]['redo']['view'] if redo else None,
        'redo_error': review.get('redo_error'),
    }


def _ensure_ready(st, *, changing=False):
    from .outline import active
    if st['steps']['views']['status'] != 'done':
        raise ValueError('解读产出生成后可用。')
    if changing and active(st):
        raise ValueError('请先完成正在进行的目录调整。')
    if changing and engine._interpret_redo(st):
        raise ValueError('请先完成当前这份解读的重做。')


def check_view(pr, st, form):
    _ensure_ready(st)
    name = _view(form.get('view'))
    checked = form.get('checked')
    if not isinstance(checked, bool):
        raise ValueError('核对状态无效。')
    if st['steps'][engine._interpret_redo(st) or 'views'].get('redo', {}).get('view') == name:
        raise ValueError('该份解读正在重做。')
    review = review_data(pr)
    review.setdefault('checked', {})[name] = checked
    save_review(pr, st, review)
    return {'checked': checked}


def correct_label(pr, st, form):
    uid, types = form.get('unit'), form.get('types')
    unit = _source_unit(pr.unit_map(), uid)
    if (not isinstance(types, list) or not types or any(t not in steps.TYPES for t in types)
            or ('无' in types and len(types) != 1)):
        raise ValueError('请选择有效的标注类型。“无”只能单独选择。')
    if st['steps']['label']['status'] != 'done' or st['steps']['ledger']['status'] == 'active':
        raise ValueError('请等当前标注及台账整理完成后再修正。')
    labels = pr.read_json('out', 'labels.json')
    changed = {'types': list(dict.fromkeys(types)), 'note': _text(form.get('note', ''), 2000)}
    old = labels.get(uid, {'types': [], 'note': ''})
    if old == changed:
        return {'changed': False}
    review = review_data(pr)
    review.setdefault('labels', {})[uid] = changed
    affected = set(old['types'] + changed['types']) & set(steps.REQ_TYPES)
    affected.update(t for entry in _entries(pr) if uid in entry['refs'] for t in entry['types'])
    pending = review.setdefault('dirty_chapters', {})
    chapter = str(unit['chapter'])
    pending[chapter] = sorted(affected | set(pending.get(chapter, [])))
    labels[uid] = changed
    pr.write_json(labels, 'out', 'labels.json')
    record(pr, 'label', uid, old, changed)
    save_review(pr, st, review)
    return {'changed': True, 'chapter': unit['chapter']}


def edit_facts(pr, st, form):
    _ensure_ready(st, changing=True)
    edits = form.get('fields')
    facts = pr.read_json('out', 'facts.json')
    if not isinstance(edits, dict) or any(k not in facts for k in edits):
        raise ValueError('项目概况字段无效。')
    changes = {k: _text(v, 10000) or '未找到' for k, v in edits.items()}
    changes = {k: v for k, v in changes.items() if facts[k]['value'] != v}
    if changes:
        review = review_data(pr)
        for key, value in changes.items():
            old = facts[key]
            facts[key] = {**old, 'value': value}
            review.setdefault('facts', {})[key] = facts[key]
            record(pr, 'facts', key, old, facts[key])
        pr.write_json(facts, 'out', 'facts.json')
        views.run_views(pr, only={FACT_VIEW})
        save_review(pr, st, review)
    return {'changed': len(changes)}


def _next_number(ledger, review):
    last = max((int(e['no'][1:]) for e in ledger if re.fullmatch(r'R\d+', e.get('no', ''))), default=0)
    review['last_ledger_no'] = max(last, review.get('last_ledger_no', 0)) + 1
    return f'R{review["last_ledger_no"]:03d}'


def _append_manual(ledger, review, entry):
    entry = {**entry, 'no': _next_number(ledger, review), 'human': True}
    ledger.append(entry)
    review.setdefault('ledger_entries', {})[entry['no']] = entry


def keep_manual_entries(pr, entries):
    manual = list(review_data(pr).get('ledger_entries', {}).values())

    def signature(entry):
        return tuple(sorted(entry['types'])), tuple(sorted(entry['refs'])), entry['summary']

    existing = {signature(e) for e in manual}
    return [e for e in entries if signature(e) not in existing] + manual if existing else entries


def _save_ledger(pr, st, ledger, review, types):
    touched = {name for name, typ in LEDGER_VIEWS.items()
               if typ in types or typ == '商务技术' and '其他' in types}
    for name in touched:
        review.get('checked', {}).pop(name, None)
    pr.write_json(ledger, 'out', 'ledger.json')
    save_review(pr, st, review)
    views.run_views(pr, only=touched)


def undo_manual(pr, st, form, save):
    from . import outline, rerun

    _ensure_ready(st, changing=True)
    review = review_data(pr)
    ledger = _entries(pr)
    no = form.get('entry')
    row = next((e for e in _manual_entries(ledger, review) if e['no'] == no), None)
    if row is None:
        raise ValueError('只能撤销仍在台账中的手工新增条目。')
    current = pr.read_json(*outline.VIEW, default={})
    step = _undo_step(st, current, no)
    if step != form.get('rerun'):
        raise ValueError('重跑范围已变化，请刷新后重新确认。')
    if step:
        rerun.reset_steps(pr, st, save, step)
    ledger.remove(row)
    del review['ledger_entries'][no]
    for ref in row['refs']:
        if not any(ref in e['refs'] for e in ledger):
            review.get('assignments', {}).pop(ref, None)
    if current and step not in ('outline', 'assign'):
        outline.remove_entry(pr, st, current, no)
    _save_ledger(pr, st, ledger, review, row['types'])
    result = {'entry': no, 'rerun': step}
    record(pr, 'undo-manual', no, row, result)
    return result


def apply_assignments(pr, outline):
    """把仍能匹配到章节的人工归章应用到实际归章结果。"""
    from .outline import move_chapter_entries
    review = review_data(pr)
    chapters = _outline_chapters(outline)
    by_id = {c['id']: c for c in chapters}
    skipped = outline.setdefault('skipped', [])
    audit = set(outline.get('audit', []))
    outline_review = outline.get('review', [])
    ledger = _entries(pr)
    for uid, target in review.get('assignments', {}).items():
        if target != AUDIT and (target['id'] not in by_id or target['title'] != by_id[target['id']]['title']):
            continue
        nos = {e['no'] for e in ledger if uid in e['refs']}
        move_chapter_entries(outline, sorted(nos), None if target == AUDIT else target['id'])
        skipped[:] = [no for no in skipped if no not in nos]
        outline_review[:] = [no for no in outline_review if no not in nos]
        outline['other'] = [no for no in outline.get('other', []) if no not in nos]
        audit.difference_update(nos)
        if target == AUDIT:
            skipped.extend(sorted(nos))
            audit.update(nos)
    if audit:
        outline['audit'] = sorted(audit)
    else:
        outline.pop('audit', None)


def assign_source(pr, st, form):
    _ensure_ready(st, changing=True)
    gates = engine._gate_states(st, set(pr.meta()['gates']))
    if gates['2'] not in ('confirmed', 'automatic'):
        raise ValueError('② 确认目录后可用')
    uid, cid = form.get('unit'), form.get('chapter')
    unit = _source_unit(pr.unit_map(), uid)
    outline = pr.read_json('out', 'outline.json', default={})
    chapters = _outline_chapters(outline)
    target = next((dict(id=c['id'], title=c['title']) for c in chapters if c['id'] == cid), None)
    if cid != AUDIT and target is None:
        raise ValueError('找不到选中的投标章节。')
    target = AUDIT if cid == AUDIT else target
    review = review_data(pr)
    assignments = review.setdefault('assignments', {})
    ledger = _entries(pr)
    entries = [e for e in ledger if uid in e['refs']]
    if assignments.get(uid) == target:
        return {'chapter': cid}
    nos = {e['no'] for e in entries}
    old = {'chapters': [c['id'] for c in chapters if nos.intersection(c['entries'])],
           'audit': bool(nos.intersection(outline.get('skipped', []))), 'manual': assignments.pop(uid, None)}
    if not entries:
        _append_manual(ledger, review, {'types': ['其他'], 'refs': [uid], 'summary': unit['text']})
    assignments[uid] = target
    record(pr, 'assign', uid, old, target)
    if entries:
        save_review(pr, st, review)
    else:
        _save_ledger(pr, st, ledger, review, {'其他'})
    st.pop('outline_adjustment', None)
    from .build import write_outline
    apply_assignments(pr, outline)
    write_outline(pr, outline)
    return {'chapter': cid}


def _pending(pr, run_id, name, opinion):
    target = {FACT_VIEW: '解读/项目概况字段.md', FOCUS_VIEW: focus.PAGE + '.md'}.get(name, '解读/需求条目整理.md')
    title = name if name == FOCUS_VIEW else name[3:]
    return write_pending(pr, f'解读重做-{run_id}', target, f'用户要求重做{title}',
                         f'{title}重做意见', '人工核对意见。', f'{title}的任务文件。', opinion)


def write_pending(pr, key, target, reason, title, evidence, impact, opinion):
    from .wiki_review import save_pending

    day = date.today().isoformat()
    name = f'{day}-{key}'
    text = (f'---\ntarget: {target}\ncreated: {day}\nreason: {reason}\n---\n\n'
            f'# 待审：{title}\n\n## 拟写入内容\n\n'
            + '\n'.join('> ' + line for line in opinion.splitlines())
            + f'\n\n## 依据\n\n{pr.name} 的{evidence}\n\n## 影响\n\n{impact}\n')
    save_pending(name, text)
    return name + '.md'


def with_opinion(doc, redo):
    return doc + '\n\n# 人工核对意见\n\n' + redo['opinion'] + '\n'


def start_redo(pr, st, form):
    _ensure_ready(st, changing=True)
    name = form.get('view')
    if name != FOCUS_VIEW:
        _view(name)
    opinion = _text(form.get('opinion'), 4000)
    if not opinion:
        raise ValueError('请写明哪里不对。')
    if any(task['status'] == 'leased' for step in st['steps'].values() for task in step['tasks'].values()):
        raise ValueError('请先停止当前运行并释放子任务。')
    run_id = uuid4().hex[:12]
    if name == FOCUS_VIEW:
        step, tasks = 'focus', focus.tasks(pr)
    elif name == FACT_VIEW:
        step, tasks = 'facts', steps.facts_tasks(pr)
    else:
        typ = LEDGER_VIEWS[name]
        review = review_data(pr)
        corrected = review.get('labels', {})
        excluded = {uid for uid, value in corrected.items() if typ not in value['types']}
        step, tasks = 'ledger', steps.ledger_tasks(pr, typ=typ, excluded=excluded)
    redo = {'view': name, 'opinion': opinion}
    current = {'status': 'active', 'tasks': {}, 'results': {}, 'redo': redo}
    for task in tasks:
        tid = f'p32-{run_id}-{task["id"]}'
        engine._new_task(pr, step, current, tid, {**task, 'doc': with_opinion(task['doc'], redo)})
    pending = _pending(pr, run_id, name, opinion)
    st['steps'][step] = current
    review = review_data(pr)
    review.pop('redo_error', None)
    save_review(pr, st, review)
    pr.log('interpret_redo', step=step, view=name, tasks=len(tasks))
    return {'step': step, 'view': name, 'tasks': len(tasks), 'pending': pending}


def _replace_type(ledger, model_rows, typ, review):
    old = [e for e in ledger if e['types'] == [typ] and not e.get('human')]
    by_evidence = {}
    for entry in old:
        by_evidence.setdefault(tuple(sorted(entry['refs'])), []).append(entry)
    updates = {}
    for row in model_rows:
        key = tuple(sorted(row['refs']))
        candidates = by_evidence.get(key, [])
        match = next((e for e in candidates if e['summary'] == row['summary']), None)
        if match is None and len(candidates) == 1:
            match = candidates[0]
        if match is not None:
            candidates.remove(match)
        no = match['no'] if match else _next_number(ledger, review)
        updates[no] = {**row, 'no': no}
    result = []
    for entry in ledger:
        if entry['no'] in updates:
            result.append(updates.pop(entry['no']))
        elif typ not in entry['types'] or entry.get('human'):
            result.append(entry)
        elif len(entry['types']) > 1:
            result.append({**entry, 'types': [t for t in entry['types'] if t != typ]})
    return result + list(updates.values())


def finish_redo(pr, st, current):
    redo = current.pop('redo')
    name = redo['view']
    current['redone_view'] = name
    review = review_data(pr)
    if any(task['status'] == 'gave_up' for task in current['tasks'].values()):
        review['redo_error'] = name
        save_review(pr, st, review)
        pr.log('interpret_redo_failed', view=name)
        return
    results = [current['results'][tid] for tid in sorted(current['results'])]
    if name == FOCUS_VIEW:
        focus.finalize(pr, results)
    elif name == FACT_VIEW:
        facts = pr.read_json('out', 'facts.json')
        for result in results:
            facts.update(result)
        pr.write_json(facts, 'out', 'facts.json')
    else:
        typ = LEDGER_VIEWS[name]
        ledger = _replace_type(_entries(pr), [e for result in results for e in result], typ, review)
        pr.write_json(ledger, 'out', 'ledger.json')
        for chapter, pending in list(review.get('dirty_chapters', {}).items()):
            if typ in pending:
                pending.remove(typ)
            if not pending:
                del review['dirty_chapters'][chapter]
    review.setdefault('checked', {}).pop(name, None)
    save_review(pr, st, review)
    if name != FOCUS_VIEW:
        views.run_views(pr, only={name})
    pr.log('interpret_redo_done', view=name)


QUERIES = {'source': source, 'interpret': overview, 'search-units': search_units}
MUTATIONS = {
    'check-interpret': check_view, 'correct-label': correct_label, 'edit-facts': edit_facts,
    'assign-source': assign_source, 'redo-interpret': start_redo,
    'undo-manual': undo_manual, 'locate-word': locate_word,
}


def command(name, action, payload):
    pr = Project(name)
    if action in QUERIES:
        with engine._project_lock(pr, read_only=True):
            if action == 'search-units':
                if not isinstance(payload, dict):
                    raise ValueError('搜索参数必须是对象。')
                return search_units(pr, payload)
            st = engine._read_state(pr)
            return QUERIES[action](pr, st)
    if not isinstance(payload, dict):
        raise ValueError('解读操作参数必须是对象。')
    with engine._transaction(pr) as (st, save):
        if action == 'undo-manual':
            return undo_manual(pr, st, payload, save)
        return MUTATIONS[action](pr, st, payload)
