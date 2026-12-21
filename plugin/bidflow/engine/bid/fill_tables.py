"""按成稿中的表、行、列定位占位，供补填、核对与 Word 导出共用。"""
from collections import Counter, defaultdict
from dataclasses import dataclass
import re

from . import credentials
from .build import BIDDER_ALIASES, agent_field, from_library
from .finance_fill import Finance
from .written import BID_PRICE, LEDGER_TAG, whole_field, chapter_digest, original_markers, placeholders, word_category

TABLE_FILLS = ('out', 'fill-tables.json')
REJECTED_CELLS = ('out', 'rejected-original-cells.json')
PIPE = re.compile(r'(?<!\\)\|')
DIVIDER = re.compile(r':?-{2,}:?')
SERIAL = re.compile(r'^(?:序号|序列号)$')
PERSON = re.compile(r'姓名|姓\s*名|人员简历|负责人简历')
CASE = re.compile(r'业绩|项目(?:[一二三四五六七八九十\d]+)?(?:名[称字]|情况)|合同签订日期|委托人名称')
CASE_NUMBER = re.compile(r'^(?:类似|同类)项目[一二三四五六七八九十\d]+')
CASE_AMOUNT = re.compile(r'合同(?:金额|价款|价格|价)(?:[（(](?:人民币)?万?元[）)])?')
ROW_GROUP = re.compile(r'^(?:[一二三四五六七八九十]+[、．.]|[（(][一二三四五六七八九十]+[）)])')
FENCE = re.compile(r'^\s{0,3}(`{3,}|~{3,})')
EMPTY = {'', '—', '－', '-', '/'}


def cell_spans(line):
    """保留空单元格与转义竖线，并返回每格在源行里的字符范围。"""
    start, end = len(line) - len(line.lstrip()), len(line.rstrip())
    boundaries = [m.start() for m in PIPE.finditer(line, start, end)]
    if not boundaries:
        return []
    if boundaries[0] == start:
        start = boundaries.pop(0) + 1
    if boundaries and boundaries[-1] == end - 1:
        end = boundaries.pop()
    spans = []
    for stop in [*boundaries, end]:
        raw = line[start:stop]
        first = start + len(raw) - len(raw.lstrip())
        spans.append((first, max(first, start + len(raw.rstrip()))))
        start = stop + 1
    return spans


def table_blocks(lines):
    """识别带分隔行的 Markdown 表，兼容历史成稿中连续的竖线行。"""
    i = 0
    fence = ''
    while i < len(lines):
        line = lines[i]
        marker = FENCE.match(line)
        if marker:
            delimiter = marker[1]
            if not fence:
                fence = delimiter
            elif delimiter[0] == fence[0] and len(delimiter) >= len(fence):
                fence = ''
            i += 1
            continue
        spans = cell_spans(line) if not fence and '|' in line else []
        if not spans or len(spans) == 1 and not line.lstrip().startswith('|'):
            i += 1
            continue
        following = cell_spans(lines[i + 1]) if i + 1 < len(lines) else []
        aligned = len(following) == len(spans) and all(
            DIVIDER.fullmatch(lines[i + 1][start:end]) for start, end in following)
        if not aligned and not line.lstrip().startswith('|'):
            i += 1
            continue
        first = i
        rows = [(i, spans)]
        i += 2 if aligned else 1
        while i < len(lines) and '|' in lines[i] and (aligned or lines[i].lstrip().startswith('|')):
            spans = cell_spans(lines[i])
            if len(spans) < 2 and not lines[i].lstrip().startswith('|'):
                break
            rows.append((i, spans))
            i += 1
        yield first, i, rows


def _box_labels(rows):
    """原文中并列文本框解析成一段。答卷的说明与占位须整行或整列一一对应。"""
    def single(cell):
        return original_markers(cell) == [cell]

    if len(rows) == 2 and len(rows[0]) == len(rows[1]) and all(map(single, rows[1])):
        return rows[0]
    if (len(rows) > 1 and all(len(row) == 2 for row in rows)
            and not any(map(original_markers, rows[0])) and all(single(row[1]) for row in rows[1:])):
        return [row[0] for row in rows[1:]]
    return []


def original_cell_errors(template, body):
    """按题面表序、行序和列号核对原格。粘贴说明由答卷原样引用，不解析占位名称。"""
    tables, paragraphs, boxes = {}, Counter(), Counter()
    for unit in template:
        if unit['kind'] == 'row':
            tables.setdefault(unit['table'], []).append(unit['text'].split(' | '))
        elif 'boxes' in unit:
            boxes[tuple(unit['boxes'])] += 1
        elif unit['kind'] == 'p':
            paragraphs[unit['text']] += 1
    sources = iter(tables.values())
    lines = body.splitlines()
    errors = []
    for number, (_, _, block) in enumerate(table_blocks(lines), 1):
        rows = [[_cell_text(lines[i], span) for span in spans] for i, spans in block]
        header = tuple(rows[0])
        if (boxes[header] and len(rows) == 2 and len(header) == len(rows[1])
                and all(original_markers(s) in ([], [s]) for s in rows[1])):
            boxes[header] -= 1
            continue
        labels = _box_labels(rows)
        quoted = ''.join(labels)
        if quoted and all(labels) and not original_markers(quoted) and paragraphs[quoted]:
            paragraphs[quoted] -= 1
            continue
        source = next(sources, [])
        for ri, row in enumerate(rows):
            for ci, cell in enumerate(row):
                marks = original_markers(cell)
                if not marks:
                    continue
                old = source[ri][ci] if ri < len(source) and ci < len(source[ri]) else ''
                if len(marks) <= len(original_markers(old)):
                    continue
                if old not in ('', '·') and len(marks) == 1 and cell.removesuffix(marks[0]).strip() == old:
                    continue
                errors.append((block[ri][0]+1, number, ri+1, ci+1))
    return errors


def _cell_text(line, span):
    return LEDGER_TAG.sub('', line[slice(*span)]).replace(r'\|', '|').strip()


def _label(text):
    return re.sub(r'[\s*]', '', text)


def _record_kind(grid):
    """纵表按原列成对读取，最右空列不影响前面的键值对。"""
    from .library_manage import PEOPLE_FIELDS
    from .recognition import rules
    keys = {_label(row[i]) for row in grid for i in range(0, len(row) - 1, 2)
            if row[i] and not list(placeholders(row[i])) and list(placeholders(row[i+1]))}
    if len(keys) < 2:
        return ''
    if '姓名' in keys and len(keys.intersection(PEOPLE_FIELDS)) >= 2:
        return 'person'
    fields = keys.intersection(rules('业绩')['fields'])
    if len(fields) >= 2 or fields and any(CASE_AMOUNT.fullmatch(key) for key in keys):
        return 'case'
    return ''


def _table_heading(lines, start):
    for line in reversed(lines[max(0, start - 6):start]):
        title = LEDGER_TAG.sub('', line).strip().lstrip('# ').strip()
        title = re.sub(r'^\d+[.．、]\s*', '', title)
        if len(title) <= 48 and re.search(r'表\s*$|^主要工作经历$|^相关专业资质及证书$', title):
            return title
    return ''


def _finance_title(lines, start):
    """只看紧邻本表的标题及独立的单位行，不能沿用上一张表的年度和单位。"""
    parts = []
    for i in range(start - 1, -1, -1):
        text = _label(LEDGER_TAG.sub('', lines[i])).lstrip('#')
        if not text:
            continue
        if '|' in text or '【' in text or len(text) > 80:
            break
        if re.match(r'[（(]?单位', text):
            parts.append(text)
        elif lines[i].lstrip().startswith(('#', '**')) or re.search(r'表|财务|报价|年度', text):
            parts.append(text)
            break
        else:
            break
    return ' '.join(reversed(parts))


@dataclass
class Slot:
    field: str
    start: int
    end: int
    word: str
    key: str
    value: str = ''
    blank: bool = False
    auto: bool = False
    original: dict | None = None
    finance: dict | None = None

    @property
    def pending(self):
        return not self.value and not self.blank and not (self.original and self.original['skip'])

    def fill_finance(self, finance, detail, line):
        self.finance = detail
        self.value = finance.fill(detail, self.value, self.blank)
        if self.value.endswith('%') and line[self.end:self.end + 1] in ('%', '％'):
            self.end += 1


class ChapterFill:
    def __init__(self, chapter, body, values=None, blanks=(), known=(), saved=None, rejected=(), *, personal=False,
                 finance=None):
        self.finance = finance
        self.personal = personal
        self.chapter = chapter
        self.revision = chapter_digest(body)
        self.lines = body.split('\n')
        self.slots = defaultdict(list)
        self.originals = []
        self.rejected = []
        self.materials = {}
        self.tables = []
        self.table_lines = {}
        self.cells = {}
        self.stale = 0
        values, saved = values or {}, saved or {}
        covered = set()
        for number, (_, _, rows) in enumerate(table_blocks(self.lines), 1):
            self.table_lines.update(rows)
            self._add_table(number, rows, known, saved, values, rejected)
            covered.update(index for index, _ in rows)
        for index, line in enumerate(self.lines):
            if index in covered or '【' not in line and '[' not in line:
                continue
            for start, end, field in placeholders(line):
                if field not in known:
                    word = word_category(field)
                    skip = personal and agent_field(field)
                    slot = Slot(field, start, end, word, field, '' if word or skip else values.get(field, ''),
                                skip or field in blanks, auto=skip)
                    if finance and not word and not skip and not from_library(field):
                        slot.word, detail = finance.classify(field)
                        if detail:
                            slot.fill_finance(finance, detail, line)
                    self.slots[index].append(slot)
        self.stale = sum(key not in self.cells or entry.get('revision') != self.revision
                         for key, entry in saved.items())

    def _add_table(self, number, rows, known, saved, values, rejected):
        if not any(field not in known for index, _ in rows for _, _, field in placeholders(self.lines[index])):
            return
        first = rows[0][0]
        header = [_cell_text(self.lines[first], span) for span in rows[0][1]]
        head = _table_heading(self.lines, first)
        title = _finance_title(self.lines, first)
        columns = max(len(spans) for _, spans in rows)
        header += [''] * (columns - len(header))
        # 简历等模板从首行就开始填写。实际列仍按原件保留。
        has_header = not any(list(placeholders(cell)) for cell in header)
        if has_header and re.search(r'财务|报价|单位[：:]', header[0]):
            title = header[0] + ' ' + title
        grid = [[_cell_text(self.lines[index], span) for span in spans] for index, spans in rows]
        record = _record_kind(grid)
        vertical = bool(record) or not has_header or columns == 2 and _label(header[-1]) in ('内容', '填写内容')
        labels = ''.join(header)
        if '索引' in labels or any('投标文件名称及页码' in cell for cell in header):
            kind = 'index'
        elif record:
            kind = record
        elif not vertical and PERSON.search(labels):
            kind = 'person'
        elif not vertical and (CASE.search(labels) or any(CASE_NUMBER.match(field) for row in grid for cell in row
                                                       for _, _, field in placeholders(cell))):
            kind = 'case'
        else:
            kind = ''
        label = head or {'person': '人员表', 'case': '业绩表', 'index': '索引表'}.get(kind) or ' / '.join(filter(None, header[:3]))
        if kind == 'person' and '组成表' in label:
            label = '人员表'
        table = {'id': f'{self.chapter}:{number}', 'chapter': self.chapter, 'number': number,
                 'revision': self.revision, 'kind': kind, 'label': label or '表格', 'columns': columns,
                 'headers': header if has_header else [], 'vertical': vertical, 'rows': []}
        off = self.finance and self.finance.off.get(table['id']) == self.revision
        row_number = 0
        for source_row, (index, spans) in enumerate(rows):
            line = self.lines[index]
            texts = grid[source_row]
            headings = has_header and source_row == 0
            group = (len(texts) > 1 and ROW_GROUP.match(texts[0]) and not any(texts[1:]))
            if not headings and not group:
                row_number += 1
            cells = []
            row_label = texts[1] if SERIAL.fullmatch(_label(header[0])) and len(texts) > 1 else texts[0]
            if list(placeholders(row_label)):
                row_label = ''
            for col, (start, end) in enumerate(spans, 1):
                text = texts[col - 1]
                column = (texts[col - 2] if vertical and col % 2 == 0 else header[col - 1]) if has_header or col % 2 == 0 else ''
                matches = [(start + a, start + b, field) for a, b, field in placeholders(line[start:end]) if field not in known]
                cell = {'text': text, 'label': column, 'slots': []}
                row = 0 if headings else row_number
                prefix = f'{self.chapter}:{number}:{row}:{col}'
                if [number, source_row + 1, col] in rejected:
                    # 拒收格里的原件只保留字面原文，不生成可匹配、可带入或可改选的字段。
                    for a, b, field in matches:
                        if field.startswith('此处插入原件：') and not (self.personal and credentials.agent_id_only(field)):
                            self.rejected.append(dict(line=index+1, table=number, row=source_row+1,
                                                      col=col, start=a, raw=line[a:b]))
                    matches = [(a, b, f) for a, b, f in matches if not f.startswith('此处插入原件：')
                               or self.personal and credentials.agent_id_only(f)]
                if (not headings and not group and SERIAL.fullmatch(_label(column)) and
                        (text in EMPTY or text.isdecimal() or len(matches) == 1 and whole_field(text))):
                    self.slots[index].append(Slot('序号', start, end, '', prefix, str(1 if vertical else row), auto=True))
                    cell['text'] = str(1 if vertical else row)
                else:
                    for occurrence, (a, b, field) in enumerate(matches, 1):
                        key = prefix if len(matches) == 1 else f'{prefix}:{occurrence}'
                        word = word_category(field, column)
                        if (kind == 'case' and word == 'price' and not BID_PRICE.search(_label(field))
                                and CASE_AMOUNT.fullmatch(_label(column))
                                and not BID_PRICE.search(_label(labels + head))):
                            word = ''
                        previous = saved.get(key, {})
                        if previous.get('revision') != self.revision:
                            previous = {}
                        placement = previous.get('placement')
                        if placement and placement['paused']:
                            previous = {}
                        dated = BIDDER_ALIASES.get(field, field) == '日期' and bool(values.get(field))
                        skip = self.personal and agent_field(field)
                        bound = skip or (from_library(field) or dated) and not word
                        detail = None
                        if self.finance and not word and not bound and not CASE_AMOUNT.fullmatch(_label(column)):
                            # 备注列不沿用左侧金额行名。纵表的 column 已经是相邻键名。
                            label = '' if vertical or _label(column) in ('备注', '说明') else row_label
                            word, detail = self.finance.classify(field, label, column, title)
                            if detail:
                                table['financeOff'] = off
                        value = values.get(field, '') if bound else previous.get('value', '')
                        slot = Slot(field, a, b, word, key, '' if word or skip else value,
                                    skip or not value and bool(previous.get('blank')), auto=skip)
                        if detail and not off:
                            slot.fill_finance(self.finance, detail, line)
                        self.slots[index].append(slot)
                        self.cells[key] = slot
                        cell['slots'].append({'id': key, 'field': field, 'value': slot.value, 'blank': slot.blank, 'word': word,
                                              'bound': bound, 'placement': placement,
                                              **({'category': 'finance', 'finance': detail} if slot.finance else {})})
                cells.append(cell)
            if not headings:
                cells += [{'text': '', 'label': header[col], 'slots': []} for col in range(len(cells), columns)]
                table['rows'].append({'number': None if group else row_number, 'cells': cells})
        table['row_count'] = row_number
        self.tables.append(table)

    def pending(self):
        return Counter(slot.key for rows in self.slots.values() for slot in rows if slot.pending)

    def display_cells(self, index):
        line = self.lines[index]
        result = []
        slots = self.slots.get(index, ())
        for start, end in self.table_lines[index]:
            pieces = []
            for slot in slots:
                if not start <= slot.start <= slot.end <= end:
                    continue
                pieces.append([LEDGER_TAG.sub('', line[start:slot.start]).replace(r'\|', '|'), 'text'])
                pieces.append([slot.value or line[slot.start:slot.end], 'filled' if slot.value else 'hole'])
                start = slot.end
            pieces.append([LEDGER_TAG.sub('', line[start:end]).replace(r'\|', '|'), 'text'])
            result.append(pieces)
        return result

    def render_line(self, index, *, keep_tags=False, original=None, annotate=None):
        line = self.lines[index]
        parts = []
        start = 0
        for slot in self.slots.get(index, ()):
            if slot.original and slot.original['skip']:
                value = ''
            elif slot.original and slot.original['usable'] and original:
                value = original(slot.original)
            elif annotate and (slot.finance or slot.word == 'price'):
                value = annotate(slot, line[slot.start:slot.end])
            elif slot.value:
                value = slot.value
            else:
                continue
            if index in self.table_lines:
                value = value.replace('|', r'\|').replace('\n', '<br>')
                if value.endswith('\\') and line[slot.end:slot.end + 1] == '|':
                    value += ' '
            parts.extend((line[start:slot.start], value))
            start = slot.end
        text = ''.join([*parts, line[start:]])
        return text if keep_tags else LEDGER_TAG.sub('', text)

    def render(self, *, keep_tags=False, original=None, annotate=None):
        return '\n'.join(self.render_line(index, keep_tags=keep_tags, original=original, annotate=annotate)
                         for index in range(len(self.lines)))


def chapter_fills(pr, bodies, values, blanks, known, saved=None, *, bind_originals=True):
    saved = pr.read_json(*TABLE_FILLS, default={}) if saved is None else saved
    from .binding import Scope
    by_chapter = defaultdict(dict)
    scope = Scope(pr)
    finance = Finance(scope)
    for key, entry in saved.items():
        if entry.get('source'):
            entry = {**entry, 'placement': scope.describe(entry['source'])}
        by_chapter[key.split(':', 1)[0]][key] = entry
    rejected = pr.read_json(*REJECTED_CELLS, default={})
    personal = credentials.self_signed(pr)
    chapters = {cid: ChapterFill(cid, body, values, blanks, known, by_chapter[cid], rejected.get(cid, ()),
                                 personal=personal, finance=finance)
                for cid, body in bodies.items()}
    if bind_originals and any('【此处插入原件：' in body for body in bodies.values()):
        from .placement import bind
        bind(pr, chapters)
    return chapters


def replace_prose(body, values):
    chapter = ChapterFill('', body, values)
    return '\n'.join(line if index in chapter.table_lines else chapter.render_line(index, keep_tags=True)
                     for index, line in enumerate(chapter.lines))
