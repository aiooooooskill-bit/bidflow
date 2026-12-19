"""⑤ 审查、⑥ 递交检查及分册导出接口。"""
import re
from zipfile import BadZipFile, ZipFile

from docx import Document
from docx.oxml import parse_xml
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

from . import assemble, binding, build, credentials, engine, intake, interpret, library, library_manage, organization, originals, review, volumes
from .fill_tables import chapter_fills
from .project import Project
from .volumes import fact, match
from .written import INTERNAL_NO, known_brackets

QUERIES = ('review', 'assemble', 'volumes')
MUTATIONS = ('review-action', 'final-check', 'save-volumes', 'export-delivery')
CHECKS = ('out', 'final-check.json')
OUTPUT = ('out', 'docx')


def _rows(pr, st):
    ledger = {e['no']: e for e in pr.read_json('out', 'ledger.json', default=[])}
    return [{**ledger.get(n, {'no': n, 'types': [], 'refs': [], 'summary': ''}), **r}
            for n, r in sorted((review.current(pr, st) or {}).items())]


def _offline(pr, st):
    if review.current(pr, st) is not None:
        return [e for e in _rows(pr, st) if e['result'] == '线下办理']
    return [e for e in volumes.requirements(pr) if set(e['types']) & {'递交', '递交要求'}]


def _person_choices(pr, scope, scoped):
    if not scope.bidder:
        return []
    assigned = {}

    def assign(source, role):
        if source and source['kind'] == '人员' and source['owner'] == scope.bidder:
            assigned.setdefault((source['id'], source['binding']), {})[role] = None

    for role, entry in pr.read_json(*binding.ROLE_PEOPLE, default={}).items():
        assign(entry.get('source'), role)
    for chapter in scoped.values():
        for table in chapter.tables:
            if table['kind'] != 'person':
                continue
            for row in table['rows']:
                role = next((cell['text'] for cell in row['cells'] if not cell['slots']
                             and re.search('岗位|角色|分工', cell['label']) and cell['text']), '')
                for cell in row['cells']:
                    for slot in cell['slots']:
                        if slot['placement'] and '姓名' in cell['label'] + slot['field']:
                            title = slot['field'].removesuffix('姓名') if slot['field'].endswith('姓名') else ''
                            assign(slot['placement']['source'], role or title or table['label'])
    people = [{'name': r['name'], 'binding': r['binding'],
               'roles': list(assigned.get((r['name'], r['binding']), {})),
               'documents': list(binding.person_documents(r, scope.check).values())}
              for r in library_manage._records('人员') if r['owner'] == scope.bidder and r['binding']]
    return sorted(people, key=lambda r: not r['roles'])


def _warnings(pr, scoped=None, *, check_names=False):
    from . import pick
    scope = binding.Scope(pr)
    chapters = review.chapters(pr)
    notices = []

    def add(stage, cid, location, placement, focus=None):
        if placement['other'] or placement['paused']:
            notices.append({**placement, 'stage': stage, 'chapter': cid, 'focus': focus, 'location': location,
                            'message': '资料已变更，已暂停使用，请重新选择。' if placement['paused']
                            else '使用了其他主体的资料，请确认招标文件允许。'})

    def expired(stage, chapter, location, title, focus=None, until=''):
        notices.append(dict(stage=stage, chapter=chapter, location=location, focus=focus, title=title,
                            expired=True, label=f'有效期至 {until}' if until else '证件已过期',
                            message=scope.check.warning + '，请确认招标文件允许。'))

    def missing(stage, chapter, location, title, label, focus, answer_line=''):
        notices.append(dict(stage=stage, chapter=chapter, location=location, focus=focus, title=title,
                            answerLine=answer_line,
                            unmatched=True, label=label, message=('请核对并补齐原件。' if stage == 'pick'
                                else '仍有原件需要核对，未匹配处将保留占位。')))

    records = pr.read_json('out', 'picks.json', default={})
    proof_requirements = {}
    if any(c['form'] == '原件' for c in chapters.values()):
        proof_requirements = {u['id']: u for u in pick._units(pr) if u['kind'] == '材料'}
    provided = {n for g in review.groups(pr) if (g['action'] or {}).get('provided') for n in g['items']}
    # 补件按台账提交，不能据此认定该条的每个证明组都已补齐。
    shared = pick.shared_proof_entries(proof_requirements.values())
    results = pr.read_json('out', 'review.json', default={})
    if provided & shared:
        provided.difference_update(no for no in shared if results.get(no, {}).get('result') != '满足')
    for uid, unit in proof_requirements.items():
        rec = records.get(uid, {})
        if pick.decision(rec).get('mode') == '留空':
            missing('pick', uid, '③ ' + unit['title'], unit['section_title'], '③ 已决定留空', None)
            continue
        if reason := rec.get('no_originals'):
            if any(e['no'] not in provided and results.get(e['no'], {}).get('result') == '待投标人提供'
                   for e in unit['entries']):
                label = f'⑤ 判待投标人提供；③ 判无需原件：{reason}'
                missing('pick', uid, '③ ' + unit['title'], unit['section_title'], label, None)
            continue
        # 明确分组的证明可同时选用多件和报告缺口，已选部分不能抵消其余缺件。
        partial = unit['purpose'] and rec.get('gap')
        empty = not rec.get('use') and (unit['purpose'] or rec.get('gap'))
        if (partial or empty) and not all(e['no'] in provided for e in unit['entries']):
            missing('pick', uid, '③ ' + unit['title'], unit['section_title'], rec.get('gap') or '待提供原件', None)
    for uid, rec in records.items():
        cid = uid.split('G')[0]
        if cid not in chapters or chapters[cid]['form'] != '原件':
            continue
        financial = []
        for index, placement in enumerate(pick.placements(scope, rec), 1):
            location = f'③ {chapters[cid]["title"]} · 第 {index} 份'
            focus = placement['material']
            # 跨主体和过期各有一条提醒，避免同一提醒出现在两个分组中。
            if placement.pop('expired', False):
                expired('pick', uid, location, placement['title'], focus, placement['until'])
            add('pick', uid, location, placement, focus)
            ref = placement['source']
            if ref['kind'] == '财务' and not placement['paused'] and not placement['other'] and placement.get('pages'):
                financial.append(dict(id=focus, pages=placement['pages']))
            if not placement['paused'] and ref.get('need_invoice') and not ref['invoices']:
                missing('pick', uid, location, placement['title'], '缺发票', focus)
        if financial:
            if unit := proof_requirements.get(uid):
                text = ' '.join(dict.fromkeys([unit['section_title'], *pick.group_summaries(unit, shared)]))
                if issue := originals.finance_warning(text, financial, scope.materials):
                    missing('pick', uid, '③ ' + unit['title'], unit['section_title'], issue, financial[0]['id'])
    bodies = pr.read_json('out', 'chapters.json', default={})
    if check_names:
        notices.extend(pick.subject_warnings(scope, records, bodies))
    values, context = build.bidder_context(pr)
    personal = credentials.self_signed(pr)
    agent_warning = context['warnings'].get(credentials.AGENT)
    if scoped is None:
        scoped = chapter_fills(pr, bodies, values, (), known_brackets(pr))
    for cid, chapter in scoped.items():
        title = chapters.get(cid, {}).get('title', cid)
        for pos in chapter.rejected:
            location = (f'④ {title} · 第 {pos["line"]} 行 · 第 {pos["table"]} 表'
                        f'第 {pos["row"]} 行第 {pos["col"]} 列 · 第 {pos["start"]+1} 字')
            missing('fill', cid, location, pos['raw'], '表内新增原件占位未通过核对', None)
        for pos in chapter.originals:
            location = f'④ {title} · 第 {pos["line"]} 行'
            if pos['paused']:
                add('fill', cid, location, dict(paused=True, other=False, title=pos['raw'], label=pos['status']), pos['id'])
            elif not pos['skip'] and not pos['usable']:
                missing('fill', cid, location, pos['raw'], pos['status'], pos['id'],
                        pos['answerLine'] if not pos['manual'] else '')
            elif pos['missingInvoice'] or pos['warning']:
                label = '；'.join(filter(None, (pos['warning'], '缺发票' if pos['missingInvoice'] else '')))
                missing('fill', cid, location, pos['raw'], label, pos['id'])
            for name in pos['expired']:
                expired('fill', cid, location, name, pos['id'])
        for line, slots in chapter.slots.items():
            for slot in slots:
                if personal and build.agent_field(slot.field):
                    continue
                if slot.word or slot.value or not build.from_library(slot.field):
                    continue
                key = build.BIDDER_ALIASES.get(slot.field, slot.field)
                role = next((r for r in (credentials.LEGAL, credentials.AGENT) if key.startswith(r)), None)
                if not scope.bidder:
                    reason = '尚未指定投标主体，请在项目设置中选择。'
                elif role == credentials.AGENT:
                    reason = agent_warning or ('请在资料库“授权代表”栏目补齐本人资料。' if context['representative']
                                               else '请在项目设置中选择授权代表。')
                elif role == credentials.LEGAL:
                    reason = context['warnings'].get(role, '请在公司档案核对法定代表人的身份证件和本人资料。')
                elif key in credentials.BANK_FIELDS:
                    reason = '请补齐并确认本主体的开户证明。'
                else:
                    reason = '请核对本主体的营业执照和档案字段。'
                notices.append({'stage': 'bidder', 'chapter': cid, 'location': f'{title} · 第 {line+1} 行 · 第 {slot.start+1} 字',
                                'title': f'【{slot.field}】', 'label': '保留占位', 'message': reason})
        if cid not in chapters:
            continue
        for table in chapter.tables:
            seen = set()
            for row in table['rows']:
                for cell in row['cells']:
                    for slot in cell['slots']:
                        placement = slot['placement']
                        if not placement:
                            continue
                        number = 1 if table['vertical'] else row['number']
                        key = (number, placement['source']['id'])
                        if key not in seen:
                            seen.add(key)
                            add('fill', cid, f'④ {chapters[cid]["title"]} · 第 {table["number"]} 表 · 第 {number} 行', placement, slot['id'])
    for role, entry in pr.read_json(*binding.ROLE_PEOPLE, default={}).items():
        if entry.get('source'):
            for cid, chapter in scoped.items():
                if cid in chapters and any(s.field in entry['keys'] for slots in chapter.slots.values() for s in slots if s.key not in chapter.cells):
                    add('fill', cid, f'④ {chapters[cid]["title"]} · {role}', scope.describe(entry['source']), role)
    for group in review.groups(pr):
        for ref in (group['action'] or {}).get('sources', []):
            placement = scope.describe(ref)
            location = '⑤ ' + group['title']
            if ref['kind'] == '业绩' and ref.get('invoices'):
                placement['title'] += ' · 发票'
            add('review', group['id'], location, placement)
            if placement['paused']:
                continue
            if ref['kind'] == '资质':
                until = scope.lookup('资质', ref['id'])['expires']
                if scope.check.expired(until):
                    expired('review', group['id'], location, placement['title'], until=until)
            elif ref['kind'] == '人员':
                docs = binding.person_documents(scope.lookup('人员', ref['id']), scope.check)
                for file in ref['files']:
                    doc = docs[file]
                    if doc['expired']:
                        expired('review', group['id'], location, ref['id'] + ' · ' + doc['title'], until=doc['until'])
    if agent_warning and not any(n['message'] == agent_warning for n in notices):
        notices.append({'stage': 'bidder', 'chapter': None, 'location': '项目设置', 'title': '授权代表',
                        'label': '已停用', 'message': agent_warning})
    if not values.get('投标人名称'):
        notices.append({'stage': 'bidder', 'chapter': None, 'location': '封面', 'title': '【投标人名称】',
                        'label': '保留占位', 'message': '请核对本主体的营业执照和档案名称。' if scope.bidder
                        else '尚未指定投标主体，请在项目设置中选择。'})
    return notices


def _review_page(pr, st):
    rows = _rows(pr, st)
    ready = review.current(pr, st) is not None
    grouped = ready and st['steps']['group']['status'] == 'done'
    failed = any(t['status'] == 'gave_up' for t in st['steps']['group']['tasks'].values())
    actions = review.groups(pr) if grouped and not failed else []
    bad = {r['no'] for r in rows if r['result'] == '不满足'}
    scope = binding.Scope(pr)
    scoped = chapter_fills(pr, pr.read_json('out', 'chapters.json', default={}),
                           build.bidder_info(pr), (), known_brackets(pr))
    warnings = _warnings(pr, scoped)
    flagged = {w['chapter'] for w in warnings if w['stage'] == 'review'}
    active = [{**g, 'remaining': [n for n in g['items'] if n in bad]} for g in actions
              if bad.intersection(g['items']) or g['id'] in flagged]
    counts = dict.fromkeys(build.RESULTS, 0)
    for row in rows:
        counts[row['result']] = counts.get(row['result'], 0) + 1
    return {'warnings': warnings, 'people': _person_choices(pr, scope, scoped) if grouped else [],
            'bidder': scope.owners.get(scope.bidder), 'ready': ready, 'grouped': grouped, 'failed': failed, 'groups': active,
            'hasReviewGroups': bool(actions),
            'unhandled': [g['id'] for g in active if review.is_unhandled(g)],
            'total': len(rows), 'counts': counts,
            'rows': [e for e in rows if e['result'] != '满足'],
            'checked': pr.read_json(*CHECKS, default={}),
            'titles': {k: c['title'] for k, c in review.chapters(pr).items()},
            'cases': [{'id': r['name'], 'title': r['fields']['项目名称'], 'warning': r['warning'],
                       'invoices': [i['file'] for i in r['invoices']]}
                      for r in intake.cases(scope.bidder)] if grouped else [],
            'documents': [{'file': r['file'], 'title': r['title'], **scope.check.status(r['expires'])}
                          for r in library_manage._documents('资质')
                          if not r['sample'] and r['owner'] == scope.bidder] if grouped else []}


def inspect_word(path, facts):
    """从已落盘的合册读取节尺寸、正文样式和第一个分节符之前的封面。"""
    try:
        doc = Document(path)
        normal = doc.styles['Normal']
        rpr = normal.element.rPr
        spacing = rpr.find(qn('w:spacing')) if rpr is not None else None
        layout = (normal.font.name == '宋体' and normal.font.size == Pt(12)
                  and normal.paragraph_format.line_spacing == 1.5
                  and rpr.rFonts.get(qn('w:eastAsia')) == '宋体'
                  and (spacing is None or spacing.get(qn('w:val')) == '0')
                  and all(s.page_width and s.page_height and abs(s.page_width - Cm(21)) < Pt(1)
                          and abs(s.page_height - Cm(29.7)) < Pt(1) for s in doc.sections))
        cover = []
        for par in doc.paragraphs:
            if par._p.xpath('./w:pPr/w:sectPr'):
                break
            cover.append(par.text)
        else:
            cover.clear()
        return {'layout': bool(layout), 'cover': all(fact(facts, k) and fact(facts, k) in cover
                                                    for k in ('项目名称', '项目编号'))}
    except (BadZipFile, OSError, KeyError, ValueError, AttributeError):
        return {'layout': False, 'cover': False}


def _bid_date_check(pr, facts, bid):
    deadline = credentials.check_date(pr)
    day = '' if deadline.by_today else deadline.day
    reasons = []
    try:
        organization.bid_date(bid)
        if not bid:
            reasons.append('项目设置未填写投标日期')
    except ValueError:
        bid = ''
        reasons.append('投标日期不是有效的 YYYY-MM-DD 日期')
    if not day:
        reasons.append('无法确定递交截止日')
    row = {'key': 'bidDate', 'no': '', 'refs': facts.get('递交截止时间', {}).get('refs', []),
           'title': f'投标日期（{bid or "待确认"}）不晚于递交截止日（{day or "待确认"}）'}
    if reasons:
        return dict(row, kind='你来勾', note='，'.join(reasons) + '，请人工核对。')
    return dict(row, kind='自动', checked=bid <= day,
                note='投标日期晚于递交截止日，请核对项目设置。' if bid > day else '')


def _items(pr, st, bidder):
    entries = volumes.requirements(pr)
    facts = pr.read_json('out', 'facts.json', default={})
    tasks = []

    def add(key, title, row=None, note='', refs=(), kind='线下'):
        tasks.append({'key': key, 'title': title, 'kind': kind, 'note': note, 'no': row['no'] if row else '',
                      'refs': row['refs'] if row else list(refs)})

    if review.chapters(pr):
        style = match(entries, '正文.*(宋体|行距)|宋体.*小四')
        cover = match(entries, '封面.*项目名称.*编号')
        add('layout', '正文宋体小四、标准间距、1.5 倍行距、A4', style, '合册时统一设置', kind='自动')
        add('cover', '封面载明项目名称、项目编号', cover, '盖公章、注明日期在线下完成', kind='自动')
    tasks.append(_bid_date_check(pr, facts, bidder.get('日期', '')))
    limit = match(pr.read_json('out', 'ledger.json', default=[]), '报价.*(?:限价|无效报价)|超.*限价')
    if limit or fact(facts, '预算或最高限价') or any(c['form'] == '报价' for c in review.chapters(pr).values()):
        add('price', '报价已在 Word 里填好', limit, (limit['summary'] if limit else fact(facts, '预算或最高限价'))
            + ' · 插件不填报价，报价表有批注提示', facts.get('预算或最高限价', {}).get('refs', []), '你来填')
    seen = set()
    for key, pattern in [('sign', '签字盖章|签署.*盖章|法定代表人.*签字'), ('scan', '电子.*(?:Word|彩色扫描|PDF)'),
                         ('binding', '分别装订|分别成册|胶装|双面打印')]:
        row = (match(entries, '分别装订|分别成册') if key == 'binding' else None) or match(entries, pattern)
        if row and row['no'] not in seen:
            seen.add(row['no'])
            note = ''
            if key == 'binding':
                binding = match(entries, '胶装|双面打印')
                if binding and binding['no'] != row['no']:
                    note = binding['summary']
                    seen.add(binding['no'])
                    row = {**row, 'refs': list(dict.fromkeys(row['refs'] + binding['refs']))}
            add(key, row['summary'], row, note)
        elif key == 'binding' and fact(facts, '分册要求'):
            add(key, fact(facts, '分册要求'), refs=facts['分册要求'].get('refs', []))
    when, where = (fact(facts, k) for k in ('递交截止时间', '递交方式和地点'))
    if when or where:
        refs = [u for k in ('递交截止时间', '递交方式和地点') for u in facts.get(k, {}).get('refs', [])]
        add('deadline', when + ' 递交' if when else where, note=where if when else '', refs=refs)
    # 未审查时用台账兜底，不重复要求勾选上方已经列出的事项。
    exclude = seen if review.current(pr, st) is None else set()
    offline = [{'key': e['no'], 'title': e['summary'], 'no': e['no'], 'refs': e['refs'], 'kind': '线下'}
               for e in _offline(pr, st) if e['no'] not in exclude]
    return tasks, offline


def _save_checks(pr, st, form):
    tasks, offline = _items(pr, st, build.bidder_info(pr))
    allowed = {e['key'] for e in tasks + offline if e['kind'] != '自动'}
    keys = form.get('keys', [form.get('key')])
    if (not isinstance(keys, list) or not keys or any(not isinstance(k, str) or k not in allowed for k in keys)
            or type(form.get('checked')) is not bool):
        raise ValueError('请选择当前可手动勾选的检查项。')
    checks = pr.read_json(*CHECKS, default={})
    changes = {k: form['checked'] for k in keys if checks.get(k, False) != form['checked']}
    if changes:
        interpret.record(pr, 'assemble', '递交前检查', {k: checks.get(k, False) for k in changes}, changes)
        checks.update(changes)
        pr.write_json(checks, *CHECKS)
    return {'checked': checks}


def _checklist(pr, st, counts):
    facts = pr.read_json('out', 'facts.json', default={})
    tasks, offline = _items(pr, st, build.bidder_info(pr))
    checks = pr.read_json(*CHECKS, default={})
    lines = ['# 递交清单', '', fact(facts, '项目名称'), fact(facts, '项目编号'), '',
             ' · '.join(f'{k} {v} 份' if v is not None else f'{k} 待确认' for k, v in counts.items()), '']
    for k in ('递交截止时间', '递交方式和地点', '分册要求'):
        if fact(facts, k):
            lines.append('- ' + k + '：' + fact(facts, k))
    lines.extend(['', '## 线下事项与人工检查', ''])
    for e in tasks + offline:
        if e['kind'] != '自动' and e['key'] != 'deadline':
            lines.append('- [' + ('x' if checks.get(e['key']) else ' ') + '] ' +
                         ' '.join(filter(None, (e['no'], e['title'], e.get('note')))))
    return '\n'.join(lines) + '\n'


def _manifest(pr, edition):
    folder = '终稿' if edition == 'final' else '草稿'
    return [r for r in pr.read_json(*OUTPUT, folder, 'files.json', default=[])
            if r['file'].lower() != '封面.docx' and pr.p(*OUTPUT, folder, r['file']).is_file()]


def _word_numbers(path, ids, level):
    """逐段检查可见文字及批注，跨 run 拼接，不读取域指令。"""
    chapters = iter(ids)
    with ZipFile(path) as doc:
        for part in doc.namelist():
            if not re.fullmatch(r'word/(?:document|comments|header\d+|footer\d+)\.xml', part):
                continue
            body = part == 'word/document.xml'
            area = '封面及目录' if body else '批注'
            if 'header' in part or 'footer' in part:
                area = ('页眉' if 'header' in part else '页脚') + re.search(r'\d+', part)[0]
            cid, first = None, 0
            for n, par in enumerate(parse_xml(doc.read(part)).iter(qn('w:p')), 1):
                text = ''.join(t.text or '' for t in par.iter(qn('w:t')))
                if body and par.style == f'Heading{level}':
                    cid, first = next(chapters, None), n
                    area = text
                numbers = INTERNAL_NO.findall(text)
                if numbers:
                    yield cid, area, n, n - first, '、'.join(numbers)


def _number_warnings(pr, done):
    outline = pr.read_json('out', 'outline.json', default={}).get('volumes', [])
    ids = [c['id'] for v in outline for c in v['chapters']]
    main = pr.p(*OUTPUT, '响应文件.docx' if done else '响应文件草稿.docx')
    level = 2 if len(outline) > 1 else 1
    books = [(main, ids, level)]
    for row in _manifest(pr, 'final' if done else 'draft'):
        if row['file'].endswith('.docx'):
            books.append((main.parent / ('终稿' if done else '草稿') / row['file'], row.get('ids', ids),
                          1 if 'ids' in row else level))
    # 同一章在合一稿和分册中的全书段号不同。按章内段序归并，保留各文件的实际段号。
    found = {}
    for path, chapters, chapter_level in books:
        if not path.is_file():
            continue
        for cid, area, n, offset, numbers in _word_numbers(path, chapters, chapter_level):
            key = cid, area, offset, numbers
            found.setdefault(key, []).append(f'{path.relative_to(main.parent)} 第 {n} 段')
    return [dict(stage='assemble', chapter=cid, internal=True, message='终稿残留内部编号',
                 location=' · '.join(filter(None, (cid, area, *locations))), title=numbers,
                 label='请核对并修正原文')
            for (cid, area, _, numbers), locations in found.items()]


def _assemble_page(pr, st):
    done = st['gates'].get('6') == 'confirmed'
    data = volumes.page(pr)
    books = volumes.export_books(data)
    ready = bool(books) and st['steps']['write']['status'] == 'done'
    facts = pr.read_json('out', 'facts.json', default={})
    auto = inspect_word(pr.p(*OUTPUT, '响应文件.docx' if done else '响应文件草稿.docx'), facts)
    bidder = build.bidder_info(pr)
    tasks, offline = _items(pr, st, bidder)
    checks = pr.read_json(*CHECKS, default={})
    for row in tasks + offline:
        row.setdefault('checked', auto.get(row['key'], checks.get(row['key'], False)))
    bodies = pr.read_json('out', 'chapters.json', default={})
    scoped = chapter_fills(pr, bodies, bidder, pr.read_json('out', 'blanks.json', default=[]),
                           known_brackets(pr)) if bodies else {}
    slots = [s for ch in scoped.values() for items in ch.slots.values() for s in items]
    planned = [{'file': b['title'] + '.docx', 'ids': b['ids']} for b in books]
    planned.extend([{'file': '电子版（合一）.docx'}, {'file': '递交清单.md'}])
    generated = {entry['file']: entry for entry in _manifest(pr, 'draft')}
    for entry in planned:
        old = generated.get(entry['file'])
        if old and old.get('ids') == entry.get('ids') and 'watermark' in old:
            entry['watermark'] = old['watermark']
    return {'ready': ready, 'confirmed': done, 'checks': tasks, 'offline': offline,
            'manualReview': sum(r['result'] == review.MANUAL for r in (review.current(pr, st) or {}).values()),
            'copies': data['plan']['copies'],
            'hasReviewGroups': st['review'] and bool(pr.read_json(*review.GROUPS, default=[])),
            'warnings': _number_warnings(pr, done) + [w for w in _warnings(pr, scoped, check_names=True)
                                                      if w['stage'] != 'bidder'],
            'unchecked': sum(not r['checked'] for r in tasks + offline),
            'blanks': sum(s.blank for s in slots), 'pending': sum(s.pending for s in slots),
            'volumes': [{'name': v['name'], 'count': len(v['chapters'])} for v in data['books']],
            'draft': planned if ready else [], 'final': _manifest(pr, 'final') if done else []}


def export_pack(pr, *, st=None, final=False):
    if st is None:
        st = engine._read_state(pr)
    if final and engine._gate(pr, st) != 6:
        raise ValueError('请在关口 ⑥ 确认终稿。')
    data = volumes.page(pr)
    books = volumes.export_books(data)
    if st['steps']['write']['status'] != 'done' or not books or not pr.p('out', 'chapters.json').is_file():
        raise ValueError('分章写作完成后才能导出。')
    file = assemble._generate(pr, books=books, checklist=_checklist(pr, st, data['plan']['copies']), final=final)
    if not pr.meta()['archived']:
        volumes.persist(pr, data)
    return file


def confirm(pr, st):
    export_pack(pr, st=st, final=True)
    interpret.record(pr, 'assemble', '确认终稿', None, {'文件': [r['file'] for r in _manifest(pr, 'final')],
                                                    '勾选': pr.read_json(*CHECKS, default={})})


def _review_table(pr, st):
    if review.current(pr, st) is None:
        raise ValueError('本轮尚未完成审查。')
    doc = assemble._new_document()
    table = doc.add_table(rows=1, cols=6)
    table.style = 'Table Grid'
    for cell, value in zip(table.rows[0].cells, ('编号', '要求摘要', '结论', '理由', '所在章节', '处理情况')):
        cell.text = value
    decisions = {no: (g['action'] or g) for g in review.groups(pr) for no in g['items']}
    checks = pr.read_json(*CHECKS, default={})
    titles = review.chapters(pr)
    for row in _rows(pr, st):
        no, where = row['no'], row['where']
        action = decisions.get(no, {})
        status = ('已补 · ' if action.get('provided') else '') + action.get('method', '')
        position = where + ' ' + titles[where]['title'] if where in titles else (
            where if row['result'] == review.MANUAL else '全目录')
        values = (no, row['summary'], row['result'], row['reason'], position, status or ('已勾选' if checks.get(no) else ''))
        for cell, value in zip(table.add_row().cells, values):
            cell.text = re.sub(r'U\d{4,}', '', value)
    for warning in _warnings(pr):
        doc.add_paragraph(' · '.join(warning[k] for k in ('location', 'title', 'label', 'message')))
        if warning.get('answerLine'):
            doc.add_paragraph('模型原答　' + warning['answerLine'])
    file = pr.p(*OUTPUT, '审查表.docx')
    file.parent.mkdir(parents=True, exist_ok=True)
    assemble._publish_documents([(doc, file)])
    return {'file': file.name}


def _export(pr, st, form):
    kind = form.get('kind')
    if kind == 'review':
        return _review_table(pr, st)
    if kind == 'labels':
        return volumes.labels(pr, form.get('plan'))
    if kind == 'checklist':
        file = pr.write_text(_checklist(pr, st, volumes.page(pr)['plan']['copies']), *OUTPUT, '递交清单.md')
        return {'file': file.name}
    if kind == 'draft':
        file = pr.p(*OUTPUT, '响应文件草稿.docx')
        if not form.get('preview') or not file.is_file():
            file = export_pack(pr, st=st)
    elif kind == 'final':
        file = pr.p(*OUTPUT, '响应文件.docx')
        if st['gates'].get('6') != 'confirmed' or not file.is_file():
            raise ValueError('请先确认终稿。')
    else:
        raise ValueError('导出类型无效。')
    return {'file': file.name, 'version': str(file.stat().st_mtime_ns), 'files': _manifest(pr, kind)}


def command(name, operation, form=None):
    pr = Project(name)
    form = library_manage._mapping(form or {})
    if operation in QUERIES:
        with engine._project_lock(pr, read_only=True):
            st = engine._read_state(pr)
            data = {'review': lambda: _review_page(pr, st), 'assemble': lambda: _assemble_page(pr, st),
                    'volumes': lambda: volumes.page(pr)}[operation]()
            return {**data, 'revision': st['revision']}
    with engine._transaction(pr) as (st, _):
        if operation == 'export-delivery':
            return _export(pr, st, form)
        if pr.meta()['archived']:
            raise ValueError('已归档的项目不能修改。')
        if operation == 'review-action':
            with library.library_lock(read_only=True):
                result = review.save_action(pr, st, form)
        else:
            result = {'final-check': _save_checks, 'save-volumes': volumes.save}[operation](pr, st, form)
        st['delivery_revision'] = st.get('delivery_revision', 0) + 1
        return result
