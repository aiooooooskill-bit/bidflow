"""项目设置和资料选用的查询与人工修改。"""
from __future__ import annotations

import time
from datetime import date
from pathlib import Path
from tempfile import NamedTemporaryFile

from . import binding, build, credentials, engine, library, pick, originals, recognition
from .interpret import record
from .project import Project

QUERIES = ('bidder', 'picks')
MUTATIONS = ('choose-bidder', 'save-bidder-field', 'set-pick')


def library_file(form):
    if not isinstance(form, dict):
        raise ValueError('预览参数无效。')
    subject, material = form.get('subject'), form.get('material')
    if isinstance(subject, str) and material is None:
        path, _ = library.subject_for(subject) or (None, {})
    elif isinstance(material, str) and subject is None:
        path = library.catalog().get(material, {}).get('path')
    else:
        raise ValueError('请选择要预览的主体档案或资料。')
    if path is None:
        raise ValueError('找不到要预览的资料库文件。')
    return path.relative_to(library.LIBRARY).parts


def _key(name):
    return build.BIDDER_ALIASES.get(name, name)


def _edit_picks(pr, state):
    return state['steps']['pick']['status'] == 'done' and _can_reselect(pr, state)


def choices(pr=None):
    with library.library_lock(read_only=True):
        check = credentials.check_date(pr) if pr else None
        agents = [{'id': row['id'], 'version': row['recognition']['version'], **credentials.person_info(row, check=check)}
                  for row in credentials.representatives(credentials.AGENT).values()]
        return {'subjects': list(library.subjects()), 'representatives': agents}


def bidder_page(pr, state):
    meta = pr.meta()
    values, context = build.bidder_context(pr)
    if credentials.self_signed(pr):
        context['representative'] = credentials.SELF_SIGN
    selected = library.subject_for(meta['bidder'])
    return {**choices(pr), **context, 'revision': state['revision'], 'editable': _can_reselect(pr, state),
            'subject': selected[1]['投标人名称'] if selected else meta['bidder'],
            'values': {key: value for key, value in values.items() if _key(key) == key},
            'reselect': state['steps']['pick']['status'] == 'done'}


def _sheet(pr):
    path = pr.p('bidder.md')
    return path.read_text('utf-8').splitlines() if path.is_file() else ['# 投标人信息', '']


def _save_sheet(pr, lines):
    path = pr.p('bidder.md')
    with NamedTemporaryFile(dir=pr.dir, delete=False) as stream:
        temp = Path(stream.name)
        try:
            stream.write(('\n'.join(lines) + '\n').encode())
            stream.flush()
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)


def _can_reselect(pr, state):
    from .outline import active
    meta = pr.meta()
    return ('6' not in state['gates'] and not meta['archived'] and not meta.get('children')
            and not active(state) and state.get(engine.EDIT_STEP, {}).get('status') != 'running'
            and not any(step['status'] == 'active' for step in engine._task_steps(state).values()))


def require_reselect(pr, state):
    if not _can_reselect(pr, state):
        raise ValueError('请在项目空闲、未归档且尚未确认终稿时修改项目设置。')


def confirm_representative(pr, subject, key, version):
    subjects = library.subjects()
    if not isinstance(subject, str) or subject not in subjects:
        raise ValueError('请从资料库选择投标主体。')
    owner = library.subject_id(subjects[subject][0])
    if not isinstance(key, str) or not key:
        raise ValueError('请选择授权代表或明确选择不委托。')
    choice = dict(owner=owner, id=key, confirmed_at=time.time())
    if key != credentials.SELF_SIGN:
        agent = credentials.representatives(credentials.AGENT).get(key)
        if not agent:
            raise ValueError('请从资料库选择授权代表。')
        if issue := credentials.person_info(agent, check=credentials.check_date(pr))['warning']:
            raise ValueError(f'授权代表已停用，请重新选择。{issue}')
        if version != agent['recognition']['version']:
            raise ValueError('身份证件已变更，请刷新后核对人选。')
        choice['version'] = version
    return choice


def bid_date(value):
    try:
        if isinstance(value, str) and (not value or date.fromisoformat(value).isoformat() == value):
            return value
    except ValueError:
        pass
    raise ValueError('投标日期无效。')


def _edit_bidder(pr, command, form, *, state=None, save=None):
    if command == 'save-bidder-field':
        field = form.get('field')
        if field not in build.PROJECT_BIDDER_FIELDS or field == '投标总价':
            raise ValueError('该字段不可在本次投标中填写。')
        value = bid_date(form.get('value'))
        old = build.bidder_info(pr).get(field, '')
        if old == value:
            return False
        lines = [line for line in _sheet(pr)
                 if not ((match := build.BIDDER_LINE.match(line)) and _key(match.group(1).strip()) == field)]
        _save_sheet(pr, [*lines, f'- {field}：{value}'])
        # ④ 手工补过的日期不能覆盖此后在项目设置里改定的日期。
        filled = pr.read_json('out', 'fill.json', default={})
        if any(_key(k) == field for k in filled):
            pr.write_json({k: v for k, v in filled.items() if _key(k) != field}, 'out', 'fill.json')
        from .lots import shared_answers
        if pr.meta().get('parent'):
            blanks = set(pr.read_json('bidder-blanks.json', default=[]))
            if value:
                blanks.discard(field)
            else:
                blanks.add(field)
            pr.write_json(sorted(blanks), 'bidder-blanks.json')
            shared_answers(pr, {field: value})
        # 训练样本只登记发生的操作，不记录字段值。
        record(pr, 'settings', field, {'filled': bool(old)}, {'filled': bool(value)})
        return True

    meta = pr.meta()
    name = form.get('subject')
    key = form.get('representative')
    choice = confirm_representative(pr, name, key, form.get('version'))
    old = meta.get('representative', {})
    if name == meta['bidder'] and all(old.get(k) == choice.get(k) for k in ('owner', 'id', 'version')):
        return False
    if state and state['steps']['pick']['status'] == 'done':
        from .rerun import reset_steps
        reset_steps(pr, state, save, 'pick')
    pr.write_json({**meta, 'bidder': name, 'representative': choice}, 'meta.json')
    record(pr, 'settings', '投标主体和授权代表', meta['bidder'], {'subject': name, 'delegated': key != credentials.SELF_SIGN})
    return True


def _proof_gap(rec, used):
    if rec.get('no_originals') or pick.decision(rec).get('mode') == '留空':
        return ''
    if not used:
        return rec.get('gap') or '待提供原件'
    if any(a['id'] in used and a['verdict'] == '部分适用' for a in rec.get('assess', [])):
        return rec.get('gap', '')
    return ''


def _material_terms():
    terms = {}
    for category in ('资质', '财务', '人员', '业绩'):
        schema = recognition.rules('人员证件' if category == '人员' else category)
        for name, hints in schema['hints'].items():
            if name != '其他':
                words = name.split(' / ') + hints.split('、')
                terms[category, name] = {word.lower() for word in words if word}
    return terms


def _suggest_material(unit, gap, shared, terms):
    # 先看具体缺件，其次看组名。共享条目的其他组要求不能决定本组类别。
    for text in (gap, unit['section_title'], ' '.join(pick.group_summaries(unit, shared))):
        text = text.lower()
        matches = [(kind, name) for (kind, name), words in terms.items() if any(word in text for word in words)]
        hits = {kind for kind, _ in matches} | {kind for kind, _ in terms if kind in text}
        if hits == {'人员', '资质'} and any(w in text for w in ('人员', '个人', '职称', '学历', '职业资格')):
            hits = {'人员'}
        if len(hits) == 1:
            category = hits.pop()
            types = [name for kind, name in matches if kind == category]
            return category, types[0] if len(types) == 1 else ''
    return '', ''


def picks_page(pr, state):
    ready = state['steps']['pick']['status'] == 'done' and pr.p('out', 'picks.json').is_file()
    if not ready:
        return {'ready': False, 'revision': state['revision']}
    scope = binding.Scope(pr)
    cat = {k:x for k,x in scope.catalog.items() if x['kind'] == '模块'}
    catalog = [{
        'id': mid, 'kind': item['kind'], 'category': item['category'], 'title': item['title'],
        'sample': False, 'search': library.split_metadata(item['path'].read_text('utf-8'))[1],
    } for mid, item in cat.items()]
    cat.update(scope.materials)
    catalog.extend({**originals.public_item(item), 'search': item['line']} for item in scope.materials.values())
    records = pr.read_json('out', 'picks.json')
    warnings = pick.subject_warnings(scope, records, pr.read_json('out', 'chapters.json', default={}))
    units = pick._units(pr)
    shared = pick.shared_proof_entries(units)
    rows, missing = [], []
    terms = None
    for unit in units:
        rec = records.get(unit['id'], {})
        placed = pick.placements(scope, rec)
        used = ([r['material'] for r in placed if not r['paused']] if unit['kind'] == '材料' else
                [mid for mid in rec.get('use', []) if mid in cat])
        choice = pick.decision(rec)
        row = {**unit, 'entries': [e['no'] for e in unit['entries']], 'placements': placed,
               'subjectWarnings': [w for w in warnings if w['stage'] == 'pick' and w['chapter'] == unit['id']],
               'use': used, 'refs': [ref for ref in rec.get('refs', []) if ref['id'] in cat],
               'assess': [a for a in rec.get('assess', []) if a['id'] in cat],
               'gap': rec.get('gap', ''), 'no_originals': rec.get('no_originals', ''),
               'mode': choice.get('mode')}
        rows.append(row)
        if unit['kind'] != '材料':
            continue
        gap = _proof_gap(rec, used)
        if not gap and not choice.get('resolvedGap'):
            continue
        reason = gap or choice['resolvedGap']
        entries = sorted(unit['entries'], key=lambda e: e['no'] not in reason)
        refs = [ref for e in entries for ref in e['refs']] + unit['format_refs']
        detail = dict(id=unit['id'], title=unit['section_title'], gap=reason,
                      refs=sorted(dict.fromkeys(refs), key=lambda ref: ref not in reason))
        if gap:
            terms = terms or _material_terms()
            detail['category'], detail['materialType'] = _suggest_material(unit, gap, shared, terms)
            missing.append(detail)
        else:
            row['resolved'] = detail
    values = build.bidder_info(pr)
    editable = _edit_picks(pr, state)
    return {'ready': ready, 'revision': state['revision'], 'editable': editable,
            'rows': rows, 'catalog': catalog, 'editOriginals': editable, **scope.page(),
            'missingMaterials': missing, 'bidDate': values.get('日期', ''),
            'representative': credentials.SELF_SIGN if credentials.self_signed(pr) else values.get(credentials.AGENT, '')}


def _edit_pick(pr, form, *, state=None, save=None):
    units = pick._units(pr)
    section = form.get('section')
    unit = next((row for row in units if row['id'] == section), None)
    if not unit:
        raise ValueError('找不到该节。')
    records = pr.read_json('out', 'picks.json')
    mode = form.get('mode')
    rec = records.get(section, {})
    old = pick.decision(rec)
    original = unit['kind'] == '材料'
    if original:
        scope = binding.Scope(pr)
        used = [p['material'] for p in pick.placements(scope, rec) if not p['paused']]
        gap = _proof_gap(rec, used)
    if mode == '留空':
        if old.get('mode') == mode:
            return False
        selection = {'mode': mode, 'previous': old}
        if original:
            selection['resolvedGap'] = gap or '待提供原件'
    elif mode == '撤销' and 'previous' in old:
        selection = old['previous']
    elif original:
        sources = dict(rec.get('sources', {}))
        if mode == '移除' and isinstance(form.get('id'), str) and form['id'] in sources:
            del sources[form['id']]
        elif mode in ('指定', '添加其他主体'):
            requested = form.get('sources')
            if not isinstance(requested, list) or not requested:
                raise ValueError('请选择该节可用的资料。')
            other = mode == '添加其他主体'
            if not other:
                sources = {mid: ref for mid, ref in sources.items()
                           if ref['owner'] != scope.bidder or scope.describe(ref)['paused']}
            for item in requested:
                if not isinstance(item, dict) or (item.get('owner') != scope.bidder) != other:
                    raise ValueError('请先选择资料所属主体。')
                mid = item.get('id')
                if not isinstance(mid, str):
                    raise ValueError('请选择资料编号。')
                if other:
                    sources[mid] = scope.select({**item, 'other': True}, ('资质', '财务'))
                else:
                    doc = scope.materials.get(mid)
                    if (not doc or doc['kind'] != item.get('kind') or doc['binding'] != item.get('binding')
                            or item.get('token') != doc['token']):
                        raise ValueError('资料已更新，请刷新后重新选择。')
                    sources[mid] = originals.source(doc, unit['invoice'])
        else:
            raise ValueError('该节不能执行此操作。')
        selection = {'mode': '指定', 'ids': list(sources), 'sources': sources}
        if sources and mode != '移除' and gap:
            selection.update(previous=old, resolvedGap=gap)
        elif sources and old.get('resolvedGap'):
            selection.update(previous=old['previous'], resolvedGap=old['resolvedGap'])
    elif mode == '指定':
        ids = form.get('ids')
        cat = binding.own_catalog(pr)
        if not isinstance(ids, list) or not ids or any(not isinstance(mid, str) or mid not in cat or
                                                      cat[mid]['kind'] != '模块' for mid in ids):
            raise ValueError('请选择该节可用的资料。')
        selection = {'mode': mode, 'ids': list(dict.fromkeys(ids))}
    else:
        raise ValueError('该节不能执行此操作。')
    if old == selection:
        return False
    merged = pick.apply_selections(units, records, section, selection)
    if unit['kind'] == '模块' and state and state['steps']['write']['status'] != 'waiting':
        from .rerun import reset_steps
        reset_steps(pr, state, save, 'write')
    pr.write_json(merged, 'out', 'picks.json')
    pick.write_view(pr, merged)
    record(pr, 'pick', section, old or {'mode': '自动'}, selection or {'mode': '自动'})
    return True


def command(name, cmd, form=None):
    pr = Project(name)
    query = picks_page if cmd in ('picks', 'set-pick') else bidder_page
    if cmd in QUERIES:
        with engine._project_lock(pr):
            return query(pr, engine._read_state(pr))
    if not isinstance(form, dict):
        raise ValueError('操作参数必须是对象。')
    with engine._transaction(pr) as (state, save):
        if cmd == 'set-pick':
            if not _edit_picks(pr, state):
                raise ValueError('请在资料选用完成、项目空闲且尚未确认终稿时修改。')
            revision = form.get('revision', state['revision'])
            if revision != state['revision']:
                raise ValueError('资料选用已更新，请刷新后再试。')
            if not pr.p('out', 'picks.json').is_file():
                raise ValueError('资料选用结果尚未生成。')
            with library.library_lock(read_only=True):
                changed = _edit_pick(pr, form, state=state, save=save)
        else:
            require_reselect(pr, state)
            if form.get('revision', state['revision']) != state['revision']:
                raise ValueError('项目设置已更新，请刷新后再试。')
            if cmd == 'choose-bidder' and 'bidDate' in form:
                bid_date(form['bidDate'])
            with library.library_lock(read_only=True):
                changed = _edit_bidder(pr, cmd, form, state=state, save=save)
                if cmd == 'choose-bidder' and 'bidDate' in form:
                    changed = _edit_bidder(pr, 'save-bidder-field', {'field': '日期', 'value': form['bidDate']}) or changed
        if changed:
            state['organization_revision'] = state.get('organization_revision', 0) + 1
            save()
        return query(pr, state)
