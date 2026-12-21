"""本轮不满足归组、人工处置及回写范围。"""
import json
import re
from collections import Counter

from . import binding, library, wiki
from .steps import task_doc

GROUPS = ('out', 'review-groups.json')
ACTIONS = ('out', 'review-actions.json')
MANUAL = '待人工核对'
UPLOAD, CASE, PEOPLE, AI, BLANK = METHODS = ('上传到资料库', '从资料库选业绩', '随人员一起补', '让 AI 回写', '留空并批注')


def current(pr, st):
    if st['review'] and st['steps']['review']['status'] == 'done':
        return pr.read_json('out', 'review.json')
    return None


def unfinished(pr, st, step, results):
    """保留放弃后仍缺去向或缺答的台账项，不给模型增题，也不把缺答算作通过。"""
    from . import engine, outline
    names = ('sections', 'write', 'review') if step == 'review' else ('rewrite', 'rereview')
    abandoned = list(engine.abandoned(st, names))
    if not abandoned and not any(engine.abandoned(st, ('outline', 'assign'))):
        return {}
    ledger = pr.read_json('out', 'ledger.json')
    known = {row['no'] for row in ledger}
    ol = pr.read_json(*outline.VIEW)
    unrouted = outline.unresolved(st, ol, outline._unassigned(ol, ledger))
    out = {no: dict(result=MANUAL, reason='目录或归章任务已放弃，条目在②仍没有去向。', where='没有去向')
           for no in sorted(unrouted)}
    if not abandoned:
        return out
    # 分节、写作和审查的缺项还可能包含章号或校验说明，只取实际台账编号。
    rows = pr.read_json('out', 'review.json') if step == 'rereview' else {}
    for result in results:
        rows.update(result)
    for name, task in abandoned:
        reason = engine.STEP_BY_NAME[name]['title'] + '任务已放弃，该条目未完成。'
        missing = known.intersection(task['missing'])
        # 整题格式未通过时没有逐条缺项，整批应答条目均未核实。
        if not missing:
            missing = known.intersection(task['items'])
        for no in sorted(missing - unrouted):
            row = rows.get(no)
            if row and row['result'] != '满足':
                # 尤其是复审缺答时，保留原有的不满足及其处置。
                out[no] = {**row, 'reason': reason + row['reason']}
            else:
                out[no] = dict(result=MANUAL, reason=reason, where=row['where'] if row else '未完成')
    return out


def failures(pr):
    return {no: row for no, row in pr.read_json('out', 'review.json', default={}).items()
            if row['result'] == '不满足'}


def chapters(pr):
    return {c['id']: c for v in pr.read_json('out', 'outline.json', default={}).get('volumes', [])
            for c in v['chapters']}


def targets(pr, rows):
    # 全目录题的核对位置是 fb 批号，优先还原已归章的去向。
    outline = chapters(pr)
    return {no: row['where'] if row['where'] in outline else next(
        (cid for cid, c in outline.items() if no in c.get('entries', [])), None) for no, row in rows.items()}


def tasks(pr):
    bad = failures(pr)
    if not bad:
        return []
    ledger = {e['no']: e for e in pr.read_json('out', 'ledger.json')}
    outline = chapters(pr)
    where = targets(pr, bad)
    lines = [f'{no} {row["where"]} {outline.get(where[no], {}).get("form", "")} {ledger[no]["summary"]} — {row["reason"]}' for no, row in bad.items()]
    return [{'id': 'groups', 'items': list(bad),
             'doc': task_doc(wiki.rules(None, 'group', pr), [('本轮不满足', '\n'.join(lines))], '按知识页格式返回完整数组。')}]


def _validate(groups, bad):
    if not isinstance(groups, list):
        return ['请输出数组。']
    seen = Counter()
    for g in groups:
        if (not isinstance(g, dict) or not all(isinstance(g.get(k), str) and g[k].strip() for k in ('缺什么', '说明'))
                or g.get('处理方式') not in METHODS or not isinstance(g.get('条目'), list) or not g['条目']
                or not all(isinstance(n, str) and re.fullmatch(r'R\d{3,}', n) for n in g['条目'])):
            return ['请核对缺什么、说明、处理方式和 R 编号列表。']
        seen.update(g['条目'])
    return [f'{n} 应出现 {int(n in bad)} 次，实际 {seen[n]} 次' for n in sorted(set(seen) | set(bad))
            if seen[n] != int(n in bad)]


def check(pr, task, text):
    try:
        groups = json.loads(re.sub(r'^```(?:json)?\s*|\s*```$', '', text.strip()))
    except ValueError:
        return None, ['请输出有效的 JSON 数组。']
    bad = failures(pr)
    errors = _validate(groups, bad)
    if errors or set(task['items']) != set(bad):
        return None, errors or ['本轮条目已变化，请重新归组。']
    return groups, []


def retry(pr, task, missing):
    question = tasks(pr)[0]
    question['doc'] += '\n\n# 请修正后重新提交全部分组\n\n' + '\n'.join(missing)
    return question


def finalize(pr, results):
    bad = failures(pr)
    groups = next((r for r in reversed(results) if r is not None), [])
    errors = _validate(groups, bad)
    if errors:
        raise ValueError('归组未通过核对。' + errors[0])
    where = targets(pr, bad)
    outline = chapters(pr)
    out = []
    for g in groups:
        nos = g['条目']
        original_only = all(outline.get(where[n], {}).get('form') == '原件' for n in nos)
        method = g['处理方式']
        if original_only and method == AI:
            method = BLANK
        out.append({'id': min(nos), 'title': g['缺什么'].strip(), 'note': g['说明'].strip(),
                    'method': method, 'items': nos, 'originalOnly': original_only,
                    'targets': {n: where[n] for n in nos},
                    'chapters': list(dict.fromkeys(where[n] for n in nos if where[n]))})
    pr.write_json(out, *GROUPS)
    # 自动通过时也要能撤销留空，不把系统默认值记作人工修改。
    actions = {}
    if 5 not in pr.meta()['gates']:
        actions = {g['id']: {'method': BLANK, 'provided': False} for g in out if is_unhandled(g)}
    pr.write_json(actions, *ACTIONS)


def groups(pr):
    actions = pr.read_json(*ACTIONS, default={})
    scope = binding.Scope(pr) if actions else None
    for action in actions.values():
        if action.get('method') in (UPLOAD, CASE, PEOPLE):
            refs = action.get('sources', [])
            action['provided'] = bool(refs) and all(
                (action['method'] != PEOPLE or ref.get('files')) and not scope.describe(ref)['paused'] for ref in refs)
    return [{**g, 'action': actions.get(g['id'])} for g in pr.read_json(*GROUPS, default=[])]


def is_unhandled(group):
    action = group.get('action') or {}
    return action.get('method', group['method']) not in (AI, BLANK) and not action.get('provided')


def _save_actions(pr, changes):
    from . import interpret
    if not changes:
        return
    actions = pr.read_json(*ACTIONS, default={})
    for group, action in changes:
        if action is None:
            actions.pop(group['id'], None)
        else:
            actions[group['id']] = action
    pr.write_json(actions, *ACTIONS)
    for group, action in changes:
        interpret.record(pr, 'group', group['title'], group['action'], action)


def blank_unhandled(pr):
    _save_actions(pr, [(g, {'method': BLANK, 'provided': False}) for g in groups(pr) if is_unhandled(g)])


def save_action(pr, st, form):
    from . import engine, intake, library_manage
    if engine._gate(pr, st) != 5 or pr.meta()['archived']:
        raise ValueError('请在关口 ⑤ 处理本轮审查。')
    group = next((g for g in groups(pr) if g['id'] == form.get('group')), None)
    if not group or (form.get('items') is not None and form['items'] != group['items']):
        raise ValueError('审查归组已变化，请刷新后再处理。')
    old = group['action']
    if form.get('undo') is True:
        action = None
    else:
        method = form.get('method')
        if method not in METHODS or method == AI and group.get('originalOnly'):
            raise ValueError('处理方式无效。')
        action = {'method': method, 'provided': False}
        scope = binding.Scope(pr)
        if method == UPLOAD:
            files = form.get('files')
            docs = {row['file']: row for row in library_manage._documents('资质')
                    if not row['sample'] and row['owner'] == scope.bidder}
            if not isinstance(files, list) or not files or any(not isinstance(f, str) or f not in docs for f in files):
                raise ValueError('请先上传资料库证件。')
            previous = (old or {}).get('sources', []) if form.get('append') is True else []
            chosen = {r['id']: r for r in previous if r['kind'] == '资质' and not scope.describe(r)['paused']}
            for file in files:
                item = docs[file]
                chosen[item['id']] = binding.source('资质', item['id'], item, scope.bidder)
            action.update(sources=list(chosen.values()), provided=True)
        if method == PEOPLE:
            people = form.get('people')
            if not isinstance(people, list) or not people:
                raise ValueError('请选择人员证件。')
            refs = []
            for choice in people:
                choice = library_manage._mapping(choice)
                name, files = choice.get('name'), choice.get('files')
                row = scope.lookup('人员', name) if isinstance(name, str) else None
                if (not row or not scope.bidder or row['owner'] != scope.bidder or not row['binding']
                        or row['binding'] != choice.get('binding')):
                    raise ValueError('请重新选择本主体的人员。')
                if not isinstance(files, list) or not files or any(not isinstance(f, str) for f in files):
                    raise ValueError('请选择人员证件。')
                ref = binding.source('人员', name, row, scope.bidder)
                selected = set(files)
                ref['files'] = [f for f in binding.person_documents(row, scope.check) if f in selected]
                if len(ref['files']) != len(selected) or scope.describe(ref)['paused']:
                    raise ValueError('证件已变更或尚未确认，请重新选择。')
                refs.append(ref)
            action.update(sources=refs, provided=True)
        if method == CASE:
            cases = form.get('cases')
            available = {r['name']: r for r in intake.cases(scope.bidder)}
            if not isinstance(cases, list) or not cases or any(not isinstance(n, str) or n not in available for n in cases):
                raise ValueError('请选择已有的资料库业绩。')
            invoices = library_manage._mapping(form.get('invoices', {}))
            if invoices.keys() - set(cases):
                raise ValueError('请先选择发票对应的业绩。')
            refs = []
            for key in dict.fromkeys(cases):
                row = available[key]
                ref = binding.source('业绩', key, row, scope.bidder)
                ref['invoices'] = []
                if key in invoices:
                    files = [item['file'] for item in row['invoices']]
                    if not files or invoices[key] != files:
                        raise ValueError('发票清单已变化，请重新选择业绩。')
                    ref['invoices'] = files
                    if scope.describe(ref)['paused']:
                        raise ValueError('所附发票已不存在。')
                refs.append(ref)
            action.update(sources=refs, provided=True)
    if old != action:
        _save_actions(pr, [(group, action)])
    return {'saved': True}


def selected(pr):
    """没有新归组文件的旧项目沿用原回写范围。新项目只处理选中的条目。"""
    bad = failures(pr)
    if not pr.p(*GROUPS).is_file():
        return targets(pr, bad)
    allowed = set()
    for g in groups(pr):
        action = g['action'] or g
        if action['method'] == AI or action.get('provided'):
            allowed.update(g['items'])
    return targets(pr, {n: r for n, r in bad.items() if n in allowed})


def decisions(pr, cid):
    result = []
    for g in groups(pr):
        if 'targets' in g:
            items = [n for n in g['items'] if g['targets'][n] == cid]
            if items:
                result.append({**g, 'items': items})
        elif cid in g['chapters'] or not cid and not g['chapters']:
            result.append(g)
    return result


def additions(pr, cid, *, for_prompt=False):
    """补件按同一批实选页取用。识别字段只给模型，合册仍用原有短标题。"""
    from . import intake, library_manage, originals
    from .recognition import page_count
    refs = [ref for g in decisions(pr, cid) if g['action'] and g['action'].get('provided')
            for ref in g['action']['sources']]
    if not refs:
        return []
    scope = binding.Scope(pr)
    docs, cases, people = set(), {}, {}
    for ref in refs:
        if ref['owner'] != scope.bidder:
            continue
        key = ref['id']
        if ref['kind'] == '人员':
            people.setdefault(key, set()).update(ref['files'])
        elif ref['kind'] == '业绩':
            cases.setdefault(key, {}).update(dict.fromkeys(ref.get('invoices', [])))
        else:
            docs.add(key)
    result = []

    def add(title, images, rec, pages):
        if for_prompt:
            title += ' · 本主体 · 第' + '、'.join(map(str, pages)) + '页 · ' + originals.description(rec, pages)
        result.append((title, images))

    if docs:
        catalog = library.catalog()
        for mid in sorted(docs):
            if mid not in catalog or catalog[mid]['kind'] != '资质':
                raise ValueError('审查补充的证件已不存在。')
            images = library.material_images(mid)
            info = catalog[mid]['info']
            title = catalog[mid]['title']
            if for_prompt and scope.check.expired(info['expires']):
                title += ' · ' + scope.check.warning
            add(title, images, info['recognition'], [n for _, n in images])
    for name, files in people.items():
        person = scope.lookup('人员', name)
        for file, doc in binding.person_documents(person, scope.check).items():
            if file not in files:
                continue
            if doc['ready']:
                rec = person['documents'][file]
                images = [(library.library_path('人员', name, part['file']), n)
                          for part in rec['files'] for n in range(1, part['count'] + 1)]
                title = name + ' · ' + doc['title']
                if for_prompt and doc['expired']:
                    title += ' · ' + doc['expiryWarning']
                add(title, images, rec, range(1, len(images) + 1))
    for name in sorted(cases):
        record = library_manage._record('业绩', name)
        if not record or not library.confirmed(record):
            raise ValueError(f'业绩“{name}”不存在或尚未确认。')
        record = intake.case_view(record)
        fields = record['fields']
        title = ' · '.join(filter(None, (fields.get('项目名称'), fields.get('甲方全称'), fields.get('签订日期'))))
        rec = record['recognition']
        add(title, [], rec, list(dict.fromkeys(a['page'] for a in rec['keys'])))
        for label, path, number in intake.proof_pages(record):
            result.append((fields['项目名称'] + ' · ' + label, [(path, number)]))
        for file in cases[name]:
            path = library.library_path('业绩', name, file)
            if intake.project_asset(pr, path):
                result.append((fields['项目名称'] + ' · 发票',
                               [(path, n) for n in range(1, page_count(path) + 1)]))
    return result
