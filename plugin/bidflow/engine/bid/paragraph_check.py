"""检查成稿的编号、模板说明和招标格式。"""
import json
import re

from . import build, wiki
from .steps import task_doc
from .written import paragraphs, LEDGER_TAG

ACTIONS = {
    '编号重复': ['顺延编号', '按原样'],
    '编号跳号': ['顺延编号', '按原样'],
    '残留模板说明': ['就这样', '改写'],
    '原文留空却被填写': ['就这样', '改写'],
    '与招标模板条款不一致': ['就这样', '改写'],
    '前后不一致': ['就这样', '改写'],
    '填写依据不足': ['就这样', '改写'],
    '行文问题': ['就这样', '改写'],
}
MODEL_KINDS = ('原文留空却被填写', '与招标模板条款不一致', '前后不一致', '填写依据不足', '行文问题')
NUMBER = re.compile(r'^([ \t]*(?:#{1,9}\s+)?(?:\*\*)?)(?:(\d{1,3})([、）)]|[.．](?!\d))|([一二三四五六七八九十百零]+)([、.．]))')
TEMPLATE = re.compile(r'[（(][^（）()\n]{0,70}(?:此处(?:填写|填入|注明)|格式自拟|供应商自行填写|按实际情况填写)[^（）()\n]{0,70}[）)]|^\s*(?:格式自拟|此处(?:填写|填入|注明)).{0,80}$')
DIGITS = '零一二三四五六七八九'


def _number(text):
    match = NUMBER.match(text)
    if not match:
        return None
    spelling = match[2] or match[4]
    value = 0
    if match[2]:
        value = int(spelling)
    else:
        digit = 0
        for char in spelling:
            if char in DIGITS:
                digit = DIGITS.index(char)
            else:
                value += (digit or 1) * {'十': 10, '百': 100}[char]
                digit = 0
        value += digit
    return match, value, ('中文' if match[4] else '数字', match[3] or match[5])


def _spelling(match, value):
    if match[2] or value >= 1000:
        return str(value)
    if value < 10:
        return DIGITS[value]
    hundreds, rest = divmod(value, 100)
    tens, ones = divmod(rest, 10)
    prefix = DIGITS[hundreds] + '百' if hundreds else ''
    if tens:
        prefix += (DIGITS[tens] if tens != 1 or hundreds else '') + '十'
    elif hundreds and ones:
        prefix += '零'
    return prefix + (DIGITS[ones] if ones else '')


def _runs(body):
    """中式编号与其下的数字子项分别检查，分节标题和表格可开始新列表。"""
    groups, runs = {}, []
    for number, (_, line) in enumerate(paragraphs(body), 1):
        item = _number(line)
        if not item:
            if line.lstrip().startswith(('#', '|')) or len(line.strip()) < 40 and line.rstrip().endswith(('：', ':')):
                groups = {key: rows for key, rows in groups.items() if key[0] == '中文' and not line.lstrip().startswith('#')}
            continue
        match, value, style = item
        if style[0] == '中文':
            groups = {key: rows for key, rows in groups.items() if key[0] == '中文'}
        group = groups.get(style)
        if group is None or (value == 1 and group[-1][2] > 1):
            group = []
            groups[style] = group
            runs.append(group)
        group.append((number, match, value))
    return runs


def issue(start, end, kind, note, source):
    return {'paras': [start, end], 'kind': kind, 'note': note, 'actions': ACTIONS[kind],
            'source': source, 'status': 'open'}


def program(body):
    found = []
    for group in _runs(body):
        seen = set()
        for index, (para, match, value) in enumerate(group):
            if value in seen:
                found.append(issue(para, para, '编号重复', f'“{match[2] or match[4]}”在同一列条款中出现两次。可以从本段顺延。', 'program'))
            elif index and value > group[index - 1][2] + 1:
                found.append(issue(para, para, '编号跳号', f'编号由 {group[index - 1][2]} 跳到了 {value}。可以从本段顺延。', 'program'))
            seen.add(value)
    for number, (_, line) in enumerate(paragraphs(body), 1):
        if match := TEMPLATE.search(LEDGER_TAG.sub('', line)):
            found.append(issue(number, number, '残留模板说明', f'正文仍有模板提示“{match[0].strip()}”。', 'program'))
    return sorted(found, key=lambda row: row['paras'])


def renumber(body, start):
    lines = body.splitlines(keepends=True)
    slots = paragraphs(body)
    for group in _runs(body):
        for index, (number, _, _) in enumerate(group):
            if number != start or not index:
                continue
            value = group[index - 1][2] + 1
            for number, match, _ in group[index:]:
                line = slots[number - 1][0]
                a, b = match.span(2 if match[2] else 4)
                lines[line] = lines[line][:a] + _spelling(match, value) + lines[line][b:]
                value += 1
            return ''.join(lines)
    raise ValueError('这处编号已变化，请刷新后再检查。')


def evidence(pr, chapter):
    units = pr.unit_map() if pr.p('parse', 'units.jsonl').is_file() else {}
    ledger = {row['no']: row for row in pr.read_json('out', 'ledger.json', default=[])}
    start, stop = chapter.get('template'), chapter.get('template_end')
    template = build.section_units(pr, start, stop) if start in units else []
    refs = dict.fromkeys(ref for no in dict.fromkeys([*chapter.get('refs', []), *chapter.get('entries', [])])
                         for ref in ledger.get(no, {}).get('refs', []) if ref in units)
    return template, [units[ref] for ref in refs]


def tasks(pr):
    bodies = pr.read_json('out', 'chapters.json', default={})
    # 时长只用于提供可定位的对照原句，是否同一条件、能否同时成立由答卷判断。
    durations = {cid: [f'{cid} 第{n}段 {line}' for n, (_, line) in enumerate(paragraphs(body), 1)
                       if re.search(r'\d\s*(?:分钟|小时|工作日|日历日|个月|年内|天内)', line)]
                 for cid, body in bodies.items()}
    known = build._known(pr)
    records = build.template_facts(pr)
    rows = []
    for volume in pr.read_json('out', 'outline.json', default={}).get('volumes', []):
        for chapter in volume['chapters']:
            cid = chapter['id']
            if cid not in bodies or not paragraphs(bodies[cid]):
                continue
            tpl, refs = evidence(pr, chapter)
            numbered = '\n'.join(f'第 {no} 段  {line}' for no, (_, line) in enumerate(paragraphs(bodies[cid]), 1))
            sections = [('当前章节', chapter['title']), ('当前正文（每行带段号）', numbered),
                        ('招标格式原文', '\n'.join(row['text'] for row in tpl) or '无独立模板'),
                        ('对应招标条款原文', '\n'.join(row['text'] for row in refs)),
                        ('本次项目事实', known)]
            if tpl:
                sections.append(('本主体已确认的资质记录', records))
            if durations[cid]:
                other = '\n'.join(line for key, lines in durations.items() if key != cid for line in lines)
                if other:
                    sections.append(('别章时限原句（只对照，不报告别章段号）', other))
            doc = task_doc(wiki.rules(None, 'check', pr), sections, '按知识页要求提交 JSON 数组。')
            rows.append({'id': cid, 'chapter': cid, 'doc': doc})
    return rows


def parse_json(text):
    return json.loads(re.sub(r'^\s*```(?:json)?\s*|\s*```\s*$', '', text.strip(), flags=re.I))


def check(pr, task, text):
    cid = task['chapter']
    count = len(paragraphs(pr.read_json('out', 'chapters.json')[cid]))
    try:
        rows = parse_json(text)
        if not isinstance(rows, list):
            raise ValueError
        result = []
        for row in rows:
            a, b = row['paras']
            kind, note = row['kind'], row['note']
            if (type(a) is not int or type(b) is not int or not 1 <= a <= b <= count
                    or kind not in MODEL_KINDS or not isinstance(note, str) or not 1 <= len(note.strip()) <= 240
                    or '\n' in note or row['actions'] != ACTIONS[kind]):
                raise ValueError
            candidate = issue(a, b, kind, note.strip(), 'ai')
            if candidate not in result:
                result.append(candidate)
        return {cid: result}, []
    except (ValueError, TypeError, KeyError):
        return {}, [f'请核对问题类型、建议动作和段号。合法段号为 1–{count}，无问题时返回 []。']


def retry(pr, task, missing):
    # 复用首次出题的正文和格式，不重新读取已经校对的章节。
    name = task['id'].split('-r', 1)[0]
    doc = pr.p('tasks', 'check', f'{name}.md').read_text('utf-8')
    return {'doc': doc + '\n\n# 上一轮校验结果\n\n' + '\n'.join(missing)}


def finalize(pr, results):
    models = {cid: rows for result in results for cid, rows in result.items()}
    old = pr.read_json('out', 'check.json', default={})
    output = {}
    for cid, body in pr.read_json('out', 'chapters.json', default={}).items():
        saved = {(row['source'], row['kind'], tuple(row['paras']), row['note']): row['status'] for row in old.get(cid, [])}
        rows = program(body) + models.get(cid, [row for row in old.get(cid, []) if row['source'] == 'ai'])
        for row in rows:
            key = row['source'], row['kind'], tuple(row['paras']), row['note']
            row['status'] = saved.get(key, row['status'])
        output[cid] = sorted(rows, key=lambda row: row['paras'])
    pr.write_json(output, 'out', 'check.json')
