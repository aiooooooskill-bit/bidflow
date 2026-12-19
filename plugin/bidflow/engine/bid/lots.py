"""文件和分节归属。所有匹配词、证据来源和排序策略由生效知识页提供。"""
from __future__ import annotations

import re
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
from unicodedata import category

from . import docx_parse, office, wiki
from .project import Project, project_dir

COMMON = '*'
LOT_ID = re.compile('[1-9][0-9]{0,5}|[A-Z]')
CN = {docx_parse._cn(n): str(n) for n in range(1, 100)}
ROMAN = {chr(0x215f + n): str(n) for n in range(1, 13)}
ROMAN.update({docx_parse._roman(n).upper(): str(n) for n in range(1, 51)})


def _alt(words):
    return '(?:' + '|'.join(map(re.escape, sorted(words, key=len, reverse=True))) + ')'


def _numbers(kinds):
    values = {}
    if '中文' in kinds:
        values.update(CN)
    if '罗马' in kinds:
        values.update(ROMAN)
    if '字母' in kinds:
        values.update({c: c for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'})
    formats = list(filter(None, [_alt(values) if values else '', r'\d{1,6}' if '数字' in kinds else '']))
    return '(?:' + '|'.join(formats) + r')(?![A-Za-z0-9])', values


def _number(s, values):
    return str(int(s)) if s.isdecimal() else values[s]


def _has(text, words):
    return any(w in text for w in words)


class Scanner:
    def __init__(self):
        rules = self.rules = wiki.file_rules()
        self.cover = wiki.cover_fields()
        names = _alt(rules['包称谓'])
        number, self.values = _numbers(rules['编号写法'])
        patterns = {'称谓后': fr'{names}\s*({number})', '第字后': fr'第\s*({number})\s*{names}'}
        self.token = re.compile('|'.join(patterns[k] for k in rules['编号位置']))
        uncertain = _alt(rules['疑义标记'])
        self.prefix = re.compile(fr'^{names}(?=\s|[：:？?（(]|{uncertain}|$)')
        chap = re.escape(rules['章号格式']).replace(r'\#', r'\s*(' + _numbers(('中文', '数字'))[0] + r')\s*')
        self.chapter = re.compile(chap)
        self.code = re.compile(_alt(rules['编号字段']) + r'\s*[：:]?\s*([A-Za-z0-9][-A-Za-z0-9_./]+)')
        self.budget = re.compile(_alt(rules['预算字段']) + r'[^\d。；|]{0,12}([\d,.]+\s*[万亿千]?元)')
        self.name_end = re.compile(_alt(rules['包名截止词']))
        self.box = re.compile(re.escape(self.cover['空框']) + r'\s*(?:' + self.token.pattern + ')')
        self.no = 0

    def ids(self, text):
        return {_number(next(filter(None, m.groups())), self.values) for m in self.token.finditer(text)}

    def lot_name(self, text, lot, *, stored=False):
        """标题须明确标出所属包。清单里的名称可能已经去掉了编号。"""
        marker = self.token.search(text)
        if marker:
            if self.ids(text) != {lot}:
                return ''
            text = text[marker.end():]
        elif not stored:
            return ''
        trim = ' \t\r\n　' + self.rules['包名首尾标点']
        name = self.name_end.split(text, maxsplit=1)[0].lstrip(trim)
        # 名称内部的成对括号要保留，如“服务（基础版）”末尾的右括号。
        depth = end = 0
        for i, char in enumerate(name, 1):
            if char not in trim:
                end = i
            elif category(char) == 'Ps':
                depth += 1
            elif depth and category(char) == 'Pe':
                depth -= 1
                end = i
        return name[:end]

    def chapter_no(self, text, filename=False):
        match = self.chapter.search(text) if filename else self.chapter.match(text)
        return int(_number(match[1], CN)) if match else None

    def marker(self, unit):
        """返回分节标识和可选的编号层数。空集合表示需要人工指定。"""
        if unit['source'].get('embedded') or unit['kind'] != 'p':
            return None
        text = unit['text']
        if self.box.search(text):
            return {COMMON}, None
        if _has(text, self.rules['共用标记']):
            return {COMMON}, None
        criteria = self.rules['分节依据']
        prefix = re.match(r'^\s*(\d+(?:[.．]\d+)*)[.．、)）\s]*', text) if '编号后' in criteria else None
        rest = text[prefix.end():] if prefix else text
        ids = self.ids(rest)
        if len(ids) > 1 and _has(text, self.rules['合用引词']):
            return ids, None
        if prefix or '段首' in criteria:
            if self.token.match(rest):
                if _has(rest, self.rules['疑义标记']):
                    return set(), None
                return ids, len(re.split('[.．]', prefix[1])) if prefix else None
            if self.prefix.match(rest):
                return set(), None
        if unit['level'] is not None and '标题' in criteria and ids:
            return ids, None
        return None

    def read(self, root, name, index, save_assets):
        path = root / 'source' / name
        legacy = path.suffix.lower() in ('.xls', '.doc')
        if legacy:
            path = root / 'converted' / (name + 'x')
        if path.is_symlink() or path.parent.is_symlink() or not path.is_file():
            raise ValueError(f'请核对原件及转换件：{name}')
        sheet = path.suffix.lower() == '.xlsx'
        assets = root / 'embedded' if save_assets else None
        if assets and assets.is_symlink():
            raise ValueError('嵌入件目录不能是符号链接。')
        try:
            rows = office.xlsx(path) if sheet else docx_parse.parse(path, embedded_dir=assets, prefix=f'{index}-')
        except Exception as err:
            raise ValueError(f'无法读取 {name}，请检查文件格式、加密状态和内容。') from err
        if not rows:
            raise ValueError(f'{name} 没有可读取的正文或表格。')
        for pos, u in enumerate(rows, 1):
            self.no += 1
            u['source'] = {'file': name, 'position': pos, 'original': self.no, **u.get('source', {})}
            if legacy:
                u['source']['converted'] = path.name

        rules = self.rules
        evidence = rules['归包依据']
        top = {i: u for i, u in enumerate(rows[:rules['标题范围']]) if not u['source'].get('embedded')}
        headings = [u['text'] for u in top.values() if u['kind'] == 'p']
        headers = [u['text'] for u in top.values() if u.get('header_row')]
        hints = [name, *headings, *headers]
        marks, chapters = {}, {}
        for i, u in enumerate(rows):
            if not u['source'].get('embedded') and u['kind'] == 'p':
                if no := self.chapter_no(u['text']):
                    chapters[i] = no
                if (mark := self.marker(u)) is not None:
                    marks[i] = mark
        styled = {i: n for i, n in chapters.items() if rows[i]['level'] == 0}
        chapters = styled or chapters
        fallback = self.chapter_no(name, True)
        title = ' '.join(hints)
        role = 'chapter' if chapters or fallback else 'plain'
        if role == 'plain' and not _has(title, rules['普通附件标记']):
            if _has(title, rules['需求附件标记']) or sheet and rules['独立表格'] == '需求附件':
                role = 'attachment'
        file_ids = self.ids(name) if '文件名' in evidence else set()
        # 文首连续列出的包标题属于分节，不用它们给整份文件定包。
        groups = [u['text'] for i, u in top.items() if i not in marks
                  and (u['kind'] == 'p' and '标题' in evidence or u.get('header_row') and '表头' in evidence)]
        file_ids.update(self.ids(' '.join(groups)))
        codes = set(self.code.findall(' '.join(headings + headers))) if '招标编号' in evidence else set()
        explicit = set().union(*(ids - {COMMON} for ids, _ in marks.values()))
        if len(explicit) == 1 and file_ids and explicit != file_ids:
            file_ids.update(explicit)
        if len(explicit) == 1 and 0 in marks and not file_ids and '标题' in evidence:
            file_ids.update(explicit)
        return dict(name=name, rows=rows, marks=marks, chapters=chapters, fallback=fallback,
                    role=role, ids=file_ids, codes=codes, common=_has(title, rules['共用标记']))

    def sections(self, file, lots, owner, overrides):
        rows, marks, chapters = file['rows'], file['marks'], file['chapters']
        ends = self.rules['分节终点']
        current, level, depth = owner, None, None
        cuts = {}
        for i, u in enumerate(rows):
            if u['source'].get('embedded'):
                continue
            text = u['text']
            heading = u['level']
            new_chapter = i in chapters
            next_number = re.match(r'^(\d+(?:[.．]\d+)+)\s*', text)
            sibling = ('同级标题' in ends and level is not None and heading is not None and heading <= level
                       or '同级编号' in ends and depth and next_number and len(re.split('[.．]', next_number[1])) <= depth)
            if i == 0 or new_chapter or sibling:
                if self.rules['未标分节'] == '共用' and (sibling or new_chapter and '新章' in ends):
                    current = owner
                level = depth = None
                cuts[i] = current
            if i in marks:
                ids, depth = marks[i]
                if len(ids) == 1:
                    target = next(iter(ids))
                elif ids and ids == lots and _has(text, self.rules['合用引词']):
                    target = COMMON
                else:
                    target = None
                if target == COMMON and owner not in (None, COMMON):
                    target = owner
                cuts[i] = target
                if _has(text, self.rules['独立段落']) or self.box.search(text):
                    cuts[i+1] = current
                else:
                    current, level = target, heading
        number = file['fallback'] or next(iter(chapters.values()), None)
        starts = sorted(k for k in cuts if k < len(rows))
        for start, stop in zip(starts, starts[1:] + [len(rows)]):
            if start in chapters:
                number = chapters[start]
            key = str(rows[start]['source']['original'])
            target = overrides.get(key, cuts[start] if owner is not None else None)
            yield dict(key=key, file=file['name'], title=rows[start]['text'][:90], owner=target,
                       count=stop-start, chapter=number, role=file['role'], rows=rows[start:stop])


def _digest(rows):
    h = sha256()
    for u in rows:
        h.update(repr((u['kind'], u['text'].strip(), bool(u.get('header_row')))).encode())
    return h.digest()


def _duplicates(files):
    assets = defaultdict(list)
    for f in files:
        for u in f['rows']:
            if asset := u['source'].get('asset'):
                assets[asset].append(u)
    known = {_digest(rows): rows[0]['source'] for rows in assets.values()}
    for f in files:
        if match := known.get(_digest(f['rows'])):
            f['duplicate'] = match


def _arrange(parts, rules):
    if rules['拼接顺序'] == '章号':
        parts.sort(key=lambda p: p['chapter'] or 0)
    main = [p for p in parts if p['role'] == 'chapter']
    plain = [p for p in parts if p['role'] == 'plain']
    extra = [p for p in parts if p['role'] == 'attachment']
    if not main:
        main, plain = plain, []
    pos = rules['需求附件位置']
    idx = 0 if pos == '开头' else len(main)
    if pos == '需求章后':
        anchors = [p['chapter'] for p in main if _has(p['title'] + ' ' + p['file'], rules['需求章标题'])]
        if anchors:
            idx = max(i+1 for i, p in enumerate(main) if p['chapter'] == anchors[-1])
    main[idx:idx] = extra
    return plain + main if rules['无章号文件'] == '开头' else main + plain


def _shared_positions(parts, lots, rules):
    """给不同文件中一一对应的条款建立父位置索引。归属、原文件、包内次序保持不变。"""
    if len(lots) < 2 or rules['跨文件共用'] != '同章同文':
        return
    matches = defaultdict(list)
    for p in parts:
        if p['owner'] not in lots or p['role'] != 'chapter' or not p['chapter']:
            continue
        section = p['rows'][0]['text']
        for row in p['rows']:
            if row['source'].get('embedded'):
                continue
            key = (p['chapter'], section, row['kind'], row.get('header'), row['text'])
            matches[key].append((p['owner'], row['source']))
    for group in matches.values():
        if (len(group) == len(lots) and {owner for owner, _ in group} == lots
                and len({src['file'] for _, src in group}) == len(lots)):
            original = min(src['original'] for _, src in group)
            for _, src in group:
                src['shared'] = original


def materialize(parts, lot):
    tables, units = {}, []
    for p in parts:
        if p['owner'] not in (COMMON, lot):
            continue
        for raw in p['rows']:
            u = {**raw, 'source': {**raw['source'], 'owner': p['owner']}}
            if 'table' in u:
                src = u['source']
                key = src['file'], src.get('asset'), u['table']
                u['table'] = tables.setdefault(key, len(tables)+1)
            units.append(u)
    return units


def _cards(scanner, parts, lots):
    by_lot = {lot: [u for p in parts if p['owner'] == lot for u in p['rows']] for lot in lots}
    sets = [set(u['text'] for u in rows) for rows in by_lot.values()]
    shared = set.intersection(*sets) if sets else set()
    cards = []
    for lot, rows in by_lot.items():
        unique = [u for u in rows if u['text'] not in shared]
        budget = next(((u, m[1]) for u in rows if (m := scanner.budget.search(u['text']))), (None, ''))
        # 依据栏按文件给出首个差异位置，展开后可以逐行比对。
        diff = {}
        for u in unique:
            diff.setdefault(u['source']['file'], u)
        title, name = next(((u, value) for u in rows if (value := scanner.lot_name(u['text'], lot))), (None, ''))
        evidence = []
        for u in [title, budget[0], *diff.values()]:
            if u and u not in evidence:
                evidence.append(u)
        cards.append(dict(id=lot, name=name, budget=budget[1],
                          differences=[dict(position=u['source']['original'], file=u['source']['file'],
                                            text=u['text'][:350]) for u in unique[:100]], different=len(unique),
                          evidence=[dict(position=u['source']['original'], file=u['source']['file'],
                                         text=u['text'][:350]) for u in evidence]))
    return cards


def scan(pr, form=None, *, save_assets=False):
    form = form or {}
    scanner = Scanner()
    names = pr.read_json('upload.json') or sorted(p.name for p in pr.p('source').iterdir()
        if p.suffix.lower() in ('.docx', '.xlsx', '.doc', '.xls') and not p.name.startswith('~$'))
    if not names or any(Path(name).name != name for name in names):
        raise ValueError('请选择有效的招标文件。')
    files = [scanner.read(pr.dir, name, i, save_assets) for i, name in enumerate(names, 1)]
    _duplicates(files)
    known = defaultdict(set)
    lots = set()
    active = [f for f in files if 'duplicate' not in f]
    for f in active:
        ids = f['ids']
        for code in f['codes']:
            known[code].update(ids)
        lots.update(ids)
        for ids, _ in f['marks'].values():
            lots.update(ids - {COMMON})
    added = form.get('added', [])
    if not isinstance(added, list) or any(not isinstance(x, str) or not LOT_ID.fullmatch(x) for x in added):
        raise ValueError('手动包号无效。')
    lots.update(added)
    overrides = form.get('owners', {})
    if not isinstance(overrides, dict) or any(not isinstance(v, str) or v not in lots | {COMMON} for v in overrides.values()):
        raise ValueError('归属无效，请重新分包。')
    pieces = []
    for f in active:
        ids = f['ids'].copy()
        if '招标编号' in scanner.rules['归包依据']:
            for code, targets in known.items():
                if code in f['codes'] or re.search(r'(?<![A-Za-z0-9])' + re.escape(code) + r'(?![A-Za-z0-9])', f['name']):
                    ids.update(targets)
        split = any(ids_ - {COMMON} for ids_, _ in f['marks'].values())
        if len(ids) == 1:
            owner = next(iter(ids))
        elif ids or ((len(lots) > 1 or len(known) > 1) and not f['common'] and not split):
            owner = None
        else:
            owner = COMMON
        pieces.extend(scanner.sections(f, lots, owner, overrides))
    if overrides.keys() - {p['key'] for p in pieces}:
        raise ValueError('原文位置已变化，请重新分包。')
    parts = pieces
    _shared_positions(parts, lots, scanner.rules)
    # 两包的章号可能不同，先按包过滤，再为每包保存独立的拼接次序。
    orders = {}
    for lot in lots or {COMMON}:
        included = [p for p in parts if p['owner'] in (COMMON, lot)]
        if len({p['file'] for p in included}) > 1:
            included = _arrange(included, scanner.rules)
        orders[lot] = [p['key'] for p in included]
    ordered = sorted(lots, key=lambda x: (not x.isdigit(), int(x) if x.isdigit() else x))
    duplicates = [dict(file=f['name'], match=f['duplicate']) for f in files if 'duplicate' in f]
    summary = dict(lots=_cards(scanner, parts, ordered), orders=orders, duplicates=duplicates,
                   sections=[{k: v for k, v in p.items() if k != 'rows'} for p in parts],
                   pending=[p['key'] for p in parts if p['owner'] is None],
                   segments=sum(p['count'] for p in parts), files=names)
    preview = parts if len(lots) > 1 or summary['pending'] else ordered_parts(parts, summary, next(iter(lots), COMMON))
    summary['chapters'] = len(docx_parse.structure([dict(u) for p in preview for u in p['rows']]))
    return summary, parts


def ordered_parts(parts, summary, lot):
    indexed = {p['key']: p for p in parts}
    return [indexed[key] for key in summary['orders'][lot]]


def source_units(pr):
    """重跑 parse 仍使用已确认的分节，防止知识页更新悄悄改变已投包。"""
    meta = pr.meta()
    if meta.get('children'):
        raise ValueError('请进入所投包运行流程。')
    root = parent(pr) or pr
    parts = root.read_json('composition.json')
    if parts is None:
        summary, parts = scan(pr, save_assets=True)
        if summary['pending'] or len(summary['lots']) > 1:
            raise ValueError('请先核对文件归属并确认所投包。')
        if not meta.get('lot') and summary['lots']:
            meta['lot'] = summary['lots'][0]['id']
            pr.write_json(meta, 'meta.json')
    else:
        summary = root.read_json('lots.json')
    lot = meta.get('lot', COMMON)
    units = materialize(ordered_parts(parts, summary, lot), lot)
    if not units:
        raise ValueError('所投包没有可读取的内容。')
    return units


def command(name, action, form):
    from . import create_recognition, engine, library, organization
    pr = Project(name)
    if not isinstance(form, dict):
        raise ValueError('分包参数无效。')
    if action == 'lots':
        if pr.meta().get('parent'):
            raise ValueError('请使用父项目的原文件重新分包。')
        if form.get('question'):
            _, parts = scan(pr)
            prompt, units = create_recognition.question(parts, Scanner())
            return dict(prompt=prompt, units=len(units))
        summary, parts = create_recognition.inspect(pr, form)
        if 'recognition' in summary:
            # 建项前尚无项目会话，右侧按父原文位置预览解析结果。
            summary['preview'] = [dict(file=p['file'], start=int(p['key']), texts=[u['text'] for u in p['rows']])
                                  for p in parts]
        return summary
    with engine._project_lock(pr):
        if pr.p('state.json').exists() or pr.p('composition.json').exists() or pr.meta().get('parent'):
            raise ValueError('该项目已开始，请在新建时确认分包。')
        summary, parts = create_recognition.inspect(pr, form, save_assets=True)
        if summary.get('recognition', {}).get('kind') == 'uncertain' and form.get('confirmed') is not True:
            raise ValueError('分包情况不确定，请先核对并确认。')
        bid_date = organization.bid_date(form.get('bidDate', ''))
        if summary['pending']:
            raise ValueError('请先确认所有待定文件和分节的归属。')
        ids = [row['id'] for row in summary['lots']]
        selected = form.get('selected', ids if len(ids) <= 1 else [])
        if (not isinstance(selected, list) or any(i not in ids for i in selected)
                or len(set(selected)) != len(selected) or ids and not selected):
            raise ValueError('请选择要投的包。')
        if len(ids) > 1 and any(not any(p['owner'] == lot for p in parts) for lot in selected):
            raise ValueError('所选包缺少专属内容，请核对归属。')
        children = {lot: f'{name} · 包{lot}' for lot in selected} if len(ids) > 1 else {}
        if any(project_dir(key).exists() for key in children.values()):
            raise ValueError('子项目名称已存在。')
        bidder = form.get('bidder')
        with library.library_lock(read_only=True):
            choice = organization.confirm_representative(pr, bidder, form.get('representative'), form.get('version'))
        meta = {**pr.meta(), 'bidder': bidder, 'representative': choice}
        sheet = f'# 投标人信息\n\n- 日期：{bid_date}\n'
        pr.write_text(sheet, 'bidder.md')
        pr.write_json({**summary, 'selected': selected, 'bidDate': bid_date}, 'lots.json')
        pr.write_json(parts, 'composition.json')
        if children:
            pr.write_json({**meta, 'children': children, 'run_intent': 'paused'}, 'meta.json')
            for lot, child in children.items():
                project_dir(child).mkdir()
                Project(child).write_text(sheet, 'bidder.md')
                Project(child).write_json({**meta, 'parent': name, 'short_name': child, 'lot': lot}, 'meta.json')
        else:
            if ids:
                meta['lot'] = ids[0]
            pr.write_json(meta, 'meta.json')
    for child in children.values() or [name]:
        engine.parse_source(child)
    return {'project': name, **({'children': list(children.values())} if children else {})}


def parent(pr, meta=None):
    if meta is None:
        meta = pr.meta()
    if not meta.get('parent'):
        return None
    root = Project(meta['parent'])
    if root.meta().get('children', {}).get(meta.get('lot')) != pr.name:
        raise ValueError('父子项目对应关系无效。')
    return root


def task_context(pr):
    """用父项目的完整包清单出题，兼容早期把整句标题存为包名的项目。"""
    root = parent(pr)
    if root is None:
        return ''
    lot = pr.meta()['lot']
    scanner = Scanner()
    cards = root.read_json('lots.json', default={}).get('lots', [])
    names = {row['id']: scanner.lot_name(row.get('name', ''), row['id'], stored=True) or '—' for row in cards}
    if lot not in names or len(names) < 2:
        raise ValueError('父项目的分包清单不完整，请核对所投包。')
    others = '、'.join(f'包{key}（{name}）' for key, name in names.items() if key != lot)
    return (f'# 本包信息\n\n本包编号：包{lot}\n本包名称：{names[lot]}\n'
            f'同一招标共{len(names)}个包，其他包：{others}')


def cover_options(pr):
    lot = pr.meta().get('lot')
    if not lot:
        return ''
    scanner = Scanner()
    fields = scanner.cover
    boxes = {}
    for u in pr.units():
        if u.get('source', {}).get('embedded'):
            continue
        for m in scanner.box.finditer(u['text']):
            key = _number(next(filter(None, m.groups())), scanner.values)
            mark = fields['选中框'] if key == lot and fields['分包勾选'] == '仅本包' else fields['空框']
            boxes.setdefault(key, mark + m[0][len(fields['空框']):])
    return '　'.join(boxes.values()) if lot in boxes else ''


def shared_answers(pr, values=None):
    """首次填写设为默认值。后续改动只留在当前包，跨主体不复用。"""
    from .engine import _project_lock
    from .written import word_only
    root = parent(pr)
    if not root:
        return {}
    allowed = wiki.file_rules()['共用问题']
    with _project_lock(root, read_only=not values):
        bidder = root.meta()['bidder']
        if not bidder or bidder != pr.meta()['bidder']:
            return {}
        answers = root.read_json('shared-answers.json', default={})
        saved = answers.setdefault(bidder, {})
        for key, value in (values or {}).items():
            if key in allowed and value and not word_only(key):
                saved.setdefault(key, value)
        if values:
            root.write_json(answers, 'shared-answers.json')
    return {k: v for k, v in saved.items() if k in allowed and not word_only(k)}


def shared_ledger(pr, entries=None):
    """按父原文位置保存通用解读。引用在子项目内重新编号。"""
    from .engine import _project_lock
    root = parent(pr)
    if not root:
        return [] if entries is None else entries
    allowed = set(wiki.file_rules()['共用解读'])
    keys = {}
    for u in pr.units():
        source = u['source']
        if source['owner'] == COMMON:
            keys[u['id']] = source['original']
        elif 'shared' in source:
            keys[u['id']] = source['shared']
    local = {v: k for k, v in keys.items()}
    with _project_lock(root, read_only=entries is None):
        cache = root.read_json('shared-ledger.json', default=[])
        if entries is not None:
            own, fresh = [], []
            existing = {(tuple(e['refs']), tuple(e['types'])) for e in cache}
            for entry in entries:
                if (entry['refs'] and set(entry['types']) <= allowed and all(r in keys for r in entry['refs'])):
                    refs = [keys[r] for r in entry['refs']]
                    if (tuple(refs), tuple(entry['types'])) not in existing:
                        fresh.append({**entry, 'refs': refs})
                else:
                    own.append(entry)
            cache.extend(fresh)
            root.write_json(cache, 'shared-ledger.json')
        shared = [{**e, 'refs': [local[r] for r in e['refs']]} for e in cache
                  if set(e['types']) <= allowed and all(r in local for r in e['refs'])]
    if entries is None:
        return shared
    return sorted(own + shared, key=lambda e: min(e['refs']))


def _embed_title(units, index, limit=2, width=30):
    """嵌入件前面最近的正文段落，供文件清单显示。"""
    parts = []
    for u in reversed(units[:index]):
        text = u['text'].strip() if u['kind'] == 'p' and not u['source'].get('embedded') else ''
        if text:
            parts.append(text[:width] + ('…' if len(text) > width else ''))
            if len(parts) == limit:
                break
    return ' · '.join(reversed(parts))


def manifest(pr, units):
    main, assets = {}, {}
    plan = (parent(pr) or pr).read_json('lots.json', default={})
    roles = {s['file']: s['role'] for s in plan.get('sections', [])}
    for pos, u in enumerate(units, 1):
        src = u['source']
        name = src['file']
        row = main.setdefault(name, dict(file=name, converted=src.get('converted'), count=0, role=roles.get(name)))
        row['count'] += 1
        if 'asset' in src and src['asset'] not in assets:
            assets[src['asset']] = {**src, 'position': pos, 'title': _embed_title(units, pos - 1)}
    duplicates = [{**row, 'position': assets[row['match']['asset']]['position']}
                  for row in plan.get('duplicates', []) if row['match']['asset'] in assets]
    return {'components': list(main.values()), 'embedded': list(assets.values()), 'duplicates': duplicates}
