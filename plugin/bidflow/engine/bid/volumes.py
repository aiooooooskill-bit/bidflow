"""台账依据、仅用于导出的分册方案及封装用纸。"""
import re
import unicodedata

from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt

from . import assemble, build, interpret, library, wiki

PLAN = ('out', 'volumes.json')
COPIES = ('正本', '副本', '电子文档')
COPY_RE = re.compile(r'(正本|副本|电子文档|电子版|电子文件)\s*(?:为|各|共|:)?\s*[【(\[]?\s*(\d{1,4}|[一二三四五六七八九十两零]+)\s*[】)\]]?\s*份')
REQUIREMENTS = {'递交', '格式', '递交要求', '格式要求'}


def _number(s):
    if s.isdecimal():
        return int(s)
    s = s.replace('两', '二')
    if not re.fullmatch('[一二三四五六七八九]?十[一二三四五六七八九]?|[零一二三四五六七八九]', s):
        return None
    digits = '零一二三四五六七八九'
    if '十' not in s:
        return digits.index(s)
    a, b = s.split('十')
    return 10 * digits.index(a or '一') + digits.index(b or '零')


def parse_copies(text):
    result = dict.fromkeys(COPIES)
    for key, raw in COPY_RE.findall(unicodedata.normalize('NFKC', text)):
        key = '电子文档' if key.startswith('电子') else key
        if result[key] is None:
            result[key] = _number(raw)
    return result


def fact(facts, key):
    value = facts.get(key, {}).get('value')
    return value if value and value != '未找到' else ''


def _delivery_rows(ledger):
    return [e for e in ledger if REQUIREMENTS.intersection(e['types'])]


def requirements(pr):
    return _delivery_rows(pr.read_json('out', 'ledger.json', default=[]))


def match(rows, pattern):
    return next((e for e in rows if re.search(pattern, e['summary'], re.I)), None)


def _evidence(rows, facts, units):
    copies = dict.fromkeys(COPIES)
    refs = []
    excerpts = []
    for ref in dict.fromkeys(u for row in rows for u in row['refs']):
        raw = units.get(ref, {}).get('text', '')
        parsed = parse_copies(raw)
        if any(n is not None and copies[k] is None for k, n in parsed.items()):
            refs.append(ref)
            excerpts.extend(m[0] for m in COPY_RE.finditer(unicodedata.normalize('NFKC', raw)))
            copies.update({k: n for k, n in parsed.items() if n is not None and copies[k] is None})
    cards = []
    if refs:
        cards.append({'label': '份数', 'summary': '，'.join(excerpts), 'refs': refs})
    for title, pattern in [('分册', '可分册|分册编制|分[两三二]册'), ('包装', '包装|独立封装'),
                           ('封面', '封面.*正本|正本.*封面'), ('电子版', '电子.*(?:Word|彩色扫描|PDF)')]:
        row = match(rows, pattern)
        if row:
            cards.append({'label': title, **row})
        elif title == '分册' and fact(facts, '分册要求'):
            cards.append({'label': title, 'summary': fact(facts, '分册要求'), 'refs': facts['分册要求'].get('refs', [])})
    binding = list(dict.fromkeys(e['summary'] for pattern in ('胶装|不得活页|双面打印', '分别装订|分别成册', '纸质.*为准')
                                 if (e := match(rows, pattern))))
    return copies, cards, '。'.join(binding)


def _mark_instructions(text, use_envelope):
    """只取标记动作后面的文字，排除份数、装订以及只在封套上要求的正副本。"""
    text = re.sub(r'\s+', '', text)
    # 同一句可先说封面，再说封套；“分开包装的，还应标明……”则保留条件。
    envelope = r'封套|包装|封装|信封|标袋|封袋'
    for line in re.split(rf'[。；;]|[，,](?=[^，,。；;]*(?:封面|{envelope}))', text):
        scope, cover, _ = line.partition('封面')
        if not cover and not (use_envelope and re.search(envelope, line)):
            continue
        if re.search(r'硬封面|电子(?:版|文档|文件)[^，,]{0,8}封面', line):
            continue
        for clause in re.split(r'[，,](?![“"]?副本)', line):
            if re.search(r'无需|无须|不需|不必|不得|禁止|可不|不要求|不标|不印', clause):
                continue
            action = re.search(r'标明|标记|标注|标识|标示|标有|注明|写明|印明|印有|加印|载明|区分', clause)
            if action:
                yield scope if cover else None, clause[action.end():]
            elif cover and re.search(r'封面[（(：:]|封面.*字样', clause):
                yield scope, clause.split('封面', 1)[1]


def _volume_word(name, instruction):
    # 卷名只用来匹配招标文件给出的字样，不能自行拼一个“某某标”印到封面。
    short = re.sub(r'^(?:第[一二三四五六七八九十\d]+[册卷][：:、. ]*)', '', name)
    short = re.sub(r'(?:响应文件|投标文件|文件|标|册|卷|部分)$', '', short)
    if not short:
        return ''
    word = re.search(re.escape(short) + r'(?:响应文件|投标文件|文件|标(?!准|书)|册|卷|部分)', instruction)
    return word[0] if word else ''


def _cover_marks(books, rows, facts, units):
    copy_text, use_envelope = wiki.cover_defaults()
    refs = dict.fromkeys(ref for item in [*rows, *facts.values()] for ref in item.get('refs', []))
    copies = {book['key']: [] for book in books}
    copies['merged'] = []
    words = {}
    for ref in refs:
        for scope, instruction in _mark_instructions(units.get(ref, {}).get('text', ''), use_envelope):
            # 封套只能提供册名。若原文指明了哪一册的封面，不把要求套到其他册。
            if (scope is not None and re.search(r'正[、/／或和与]?副本|正本.*副本|副本.*正本', instruction)
                    and '份数' not in instruction and not COPY_RE.search(instruction)):
                named = [b['key'] for b in books if _volume_word(b['name'], scope)]
                for key in named or copies:
                    copies[key].append(ref)
            for book in books:
                key = book['key']
                word = _volume_word(book['name'], instruction)
                if word and (key not in words or scope is not None):
                    words[key] = (word, ref)
    marks, sources = {}, {}
    for key, copy_refs in copies.items():
        word, ref = words.get(key, ('', None))
        marks[key] = ' · '.join(filter(None, (copy_text if copy_refs else '', word)))
        sources[key] = list(dict.fromkeys(copy_refs + ([ref] if ref else [])))
    return marks, sources


def _books(pr):
    result = []
    used = {'电子版（合一）'}
    volumes = pr.read_json('out', 'outline.json', default={}).get('volumes', [])
    for i, v in enumerate(volumes, 1):
        if not v['chapters']:
            continue
        short = re.sub(r'(?:响应文件|投标文件|文件|标)$', '', v['name'])
        title = short + '响应文件'
        try:
            library.component(title + '.docx')
        except ValueError:
            title = f'第{i}册响应文件'
        while title in used:
            title += f'（{i}）'
        used.add(title)
        result.append({'key': f'V{i}', 'name': v['name'], 'title': title, 'label': short + '标' if short else v['name'],
                       'chapters': [{'id': c['id'], 'title': c['title']} for c in v['chapters']]})
    return result


def _validate(books, plan, fallback_marks):
    if not isinstance(plan, dict):
        raise ValueError('分册方案无效。')
    ids = [c['id'] for v in books for c in v['chapters']]
    layout = plan.get('layout')
    if (not books or type(plan.get('merged')) is not bool or not isinstance(layout, list)
            or len(layout) != len(books) or any(not isinstance(v, list) or not v for v in layout)
            or any(not isinstance(n, str) for v in layout for n in v)
            or sorted(n for v in layout for n in v) != sorted(ids)):
        raise ValueError('请保留每册至少一章，所有章节各出现一次。')
    counts = plan.get('copies')
    if (not isinstance(counts, dict) or set(counts) != set(COPIES)
            or any(n is not None and (type(n) is not int or not 0 <= n <= 9999) for n in counts.values())):
        raise ValueError('份数请填写非负整数，未知时留空。')
    marks = plan.get('coverMarks', fallback_marks)
    if (not isinstance(marks, dict) or set(marks) != set(fallback_marks)
            or any(not isinstance(m, str) or len(m) > 80 or not m.replace('　', ' ').isprintable()
                   or re.search(r'U\d{4,}', m) for m in marks.values())):
        raise ValueError('请为每册填写一行不超过 80 字的封面标记，不印时留空。')
    return {'layout': layout, 'merged': plan['merged'], 'copies': counts,
            'coverMarks': {k: m.strip() for k, m in marks.items()}}


def page(pr):
    books = _books(pr)
    ledger = pr.read_json('out', 'ledger.json', default=[])
    facts = pr.read_json('out', 'facts.json', default={})
    units = pr.unit_map() if pr.p('parse', 'units.jsonl').is_file() else {}
    copies, cards, binding = _evidence(_delivery_rows(ledger), facts, units)
    defaults, refs = _cover_marks(books, ledger, facts, units)
    saved = pr.read_json(*PLAN, default={})
    try:
        plan = _validate(books, saved, defaults)
    except ValueError:
        plan = {'layout': [[c['id'] for c in v['chapters']] for v in books], 'merged': False,
                'copies': copies, 'coverMarks': defaults.copy()}
    else:
        # 与上次自动值相同的格子跟随新依据和知识页，手改值（包括清空）保留。
        baseline = saved.get('coverDefaults')
        if isinstance(baseline, dict):
            for key, mark in plan['coverMarks'].items():
                if mark == baseline.get(key):
                    plan['coverMarks'][key] = defaults[key]
    return {'books': books, 'plan': plan, 'evidence': cards, 'binding': binding,
            'coverDefaults': defaults, 'coverRefs': refs}


def persist(pr, data, *, manual=False):
    previous = pr.read_json(*PLAN)
    defaults = data['coverDefaults'].copy()
    # 记录每格上次变动时的默认值。新规则碰巧等于手填值时，不能把它转成自动值。
    if isinstance(previous, dict) and all(isinstance(previous.get(k), dict) for k in ('coverDefaults', 'coverMarks')):
        for key, mark in data['plan']['coverMarks'].items():
            if mark == previous['coverMarks'].get(key) and key in previous['coverDefaults']:
                defaults[key] = previous['coverDefaults'][key]
    value = {**data['plan'], 'coverDefaults': defaults}
    if previous != value:
        pr.write_json(value, *PLAN)
        if manual:
            interpret.record(pr, 'assemble', '分册与份数', previous, value)


def save(pr, st, form):
    data = page(pr)
    data['plan'] = _validate(data['books'], form, data['plan']['coverMarks'])
    persist(pr, data, manual=True)
    return data['plan']


def export_books(data):
    plan = data['plan']
    marks = plan['coverMarks']
    if plan['merged'] and data['books']:
        return [{'title': '响应文件', 'label': '响应文件', 'mark': marks['merged'],
                 'ids': [c['id'] for v in data['books'] for c in v['chapters']]}]
    return [{'title': v['title'], 'label': v['label'], 'mark': marks[v['key']], 'ids': ids}
            for v, ids in zip(data['books'], plan['layout'])]


def labels(pr, plan=None):
    data = page(pr)
    if plan is not None:
        data['plan'] = _validate(data['books'], plan, data['plan']['coverMarks'])
    counts = data['plan']['copies']
    books = export_books(data)
    if not books or any(counts[k] is None for k in COPIES):
        raise ValueError('请先核对分册与份数。')
    facts = pr.read_json('out', 'facts.json', default={})
    name, code, buyer, deadline = [fact(facts, key) for key in ('项目名称', '项目编号', '采购人', '递交截止时间')]
    bidder = build.bidder_info(pr).get('投标人名称', '')
    deadline = re.split(r'[（(]', deadline)[0].strip()
    copies = [key + (f' {i + 1}' if key == '副本' or counts[key] > 1 else '')
              for key in COPIES[:2] for i in range(counts[key])]
    tags = [b['label'] + ' · ' + copy for b in books for copy in copies] + ['电子文档（电子版）'] * counts['电子文档']
    if not tags:
        raise ValueError('没有要生成的份数。')
    doc = assemble._new_document()
    for index, tag in enumerate(tags):
        if index:
            doc.add_page_break()
        lines = [('采购人：' + buyer, 15), ('项目名称：' + name, 18), ('项目编号：' + code, 15),
                 ('响应文件 · ' + tag, 18), (f'在 {deadline or "年　月　日　时　分"}（即响应文件递交截止时间）前不得开启', 14),
                 ('供应商：' + bidder + '　（加盖单位公章）', 14)]
        for line, size in lines:
            par = doc.add_paragraph()
            par.alignment = WD_ALIGN_PARAGRAPH.CENTER
            par.paragraph_format.space_before = Pt(14)
            run = par.add_run(line)
            run.font.size = Pt(size)
            run.bold = size >= 18

    file = pr.p('out', 'docx', '封套标签.docx')
    file.parent.mkdir(parents=True, exist_ok=True)
    assemble._publish_documents([(doc, file)])
    return {'file': file.name, 'pages': len(tags)}
