"""财务报表。按原件位置取证，十进制值用字符串写入 JSON。"""
from decimal import Decimal, localcontext
from difflib import SequenceMatcher
import json
import re
from statistics import median

from .recognition import AUTO, HUMAN, PENDING, norm

WAIT = '待核对后再校验'
LEGACY = '这份报表是旧版识别结果，请重新识别'


def parse_rules(groups):
    def words(text):
        return tuple(norm(w) for w in text.split('、') if w.strip())

    scope = {key: words(s) for key, s in groups['范围']}
    titles = {k: words(s) for k, _, s in groups['表名']}
    main = [k for k, role, _ in groups['表名'] if role == '主表']
    subjects = {k: words(s) for k, s in groups['科目组合']}
    checks = {}
    for kind, *parts in groups['勾稽']:
        if parts[1::2] not in (['＝'], ['＋', '＝'], ['－', '＝']) or len(parts) % 2 == 0:
            raise ValueError
        checks[kind] = (parts[1], [words(s) for s in parts[::2]])
    metrics = [(k, name, words(s)) for k, name, s in groups['常用指标']]
    bid_names = {}
    for name, labels in groups['投标侧名称'] + groups['比率名称']:
        for label in words(labels):
            if bid_names.setdefault(label, name) != name:
                raise ValueError
    if not {name for name, _ in groups['投标侧名称']} <= {name for _, name, _ in metrics}:
        raise ValueError
    if (len(main) != 3 or set(main) != checks.keys() or titles.keys() != subjects.keys()
            or any(len(s) < 3 for s in subjects.values()) or any(not v for v in titles.values())
            or any(not v for v in scope.values()) or any(k not in titles or not s for k, _, s in metrics)
            or any(not v for _, terms in checks.values() for v in terms)):
        raise ValueError
    return dict(titles=titles, main=main, subjects=subjects, notes=scope['附注'], audit=scope['正文'],
                checks=checks, metrics=metrics, bid_names=bid_names)


def amount(text):
    if not text:
        return None
    s = norm(text).replace('−', '-')
    if s.startswith('(') and s.endswith(')'):
        s = '-' + s[1:-1]
    if re.fullmatch(r'[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?', s):
        return Decimal(s.replace(',', ''))
    return None


def parse(answer, kind, page):
    data = json.loads(answer, parse_float=str, parse_int=str)

    def label(value):
        return isinstance(value, str) and value.strip()

    if (not isinstance(data, dict) or not label(data.get('表名')) or not isinstance(data.get('单位'), str)
            or not isinstance(data.get('列'), list) or not data['列'] or not all(map(label, data['列']))
            or not isinstance(data.get('行'), list)):
        raise ValueError('请返回表名、单位、列和行，列为金额列标题数组。')
    rows = []
    width = len(data['列'])
    for row in data['行']:
        if not isinstance(row, dict) or not label(row.get('科目')) or not isinstance(row.get('值'), list) or any(
                v is not None and not label(v) for v in row['值']):
            raise ValueError('每行须有科目和值数组，空格填 null，仅分组标题写空数组。')
        values = row['值']
        # 列数不齐的行照读出的值展示，缺的格留空，由人核对列位。
        rows.append(dict(name=row['科目'], section=not values, page=page, ragged=len(values) not in (0, width),
                         cells=[dict(text=v) for v in (values + [None] * width)[:width]] if values else []))
    if not any(amount(c['text']) is not None for row in rows for c in row['cells']):
        raise ValueError('表中至少要有一行带金额。')
    return dict(kind=kind, title=data['表名'], pages=[page], unit=data['单位'], columns=data['列'], rows=rows)


def subject(name):
    s = re.sub(r'^(?:[一二三四五六七八九十\d]+[、,.]|\([一二三四五六七八九十\d]+\)|(?:加|减|其中):)+', '', norm(name))
    return re.sub(r'\(.*?\)', '', s).rstrip(':')


def _cell(cell, system, line):
    value, other = amount(cell['text']), amount(system)
    reason = ''
    if '□' in (cell['text'] or ''):
        reason = '原件看不清'
    elif system is not None and (other is None or value != other):
        reason = '两份识别不同：系统识别 ' + norm(system)
    elif cell['text'] is not None and system is None:
        reason = '系统识别未读到'
    cell.update(value=str(value) if value is not None else None, system=system, line=line,
                reason=reason, state='待核对' if reason else '空白' if value is None else '一致')


def _text_rows(table, lines):
    """文字层只在当前科目后顺序取数，列数不足且空列无法定位时不猜。"""
    start = 0
    for row in table['rows']:
        name = subject(row['name'])
        for i in range(start, len(lines)):
            label = re.split(r'(?=[(（+\-－−]?\d[\d,，]*[.．]\d)|\s+(?=[(（+\-－−]?\d)', lines[i])[0]
            if not name or subject(label) != name:
                continue
            start = i + 1
            tail = lines[i][len(label):]
            while start < len(lines) and amount(lines[start]) is not None:
                tail += ' ' + lines[start]
                start += 1
            tail = re.sub(r'([,，])\s+', r'\1', tail)
            count = len(row['cells'])
            if tail.startswith('\t') and tail.count('\t') == count:
                values = tail[1:].split('\t')
            else:
                values = tail.split()
            if count and len(values) > count and all(v.isdigit() for v in values[:-count]):
                values = values[-count:]
            if len(values) == count:
                for cell, raw in zip(row['cells'], values):
                    if amount(raw) is not None:
                        _cell(cell, raw, None)
            elif 0 < len(values) < count and all(amount(raw) is not None for raw in values):
                # 文字层会丢空列。只有金额与非空位逐个同序相等才接受。
                present = [c for c in row['cells'] if c['text'] is not None]
                if [amount(c['text']) for c in present] == [amount(v) for v in values]:
                    for cell, raw in zip(present, values):
                        _cell(cell, raw, None)
                elif not present:
                    for cell in row['cells']:
                        cell.update(state='待核对', reason='系统识别有金额，未能定位列')
            break


def _columns(numbers, width):
    # 金额按右端对齐。小整数可能只是行次或注释号，不用它们发现新列。
    amounts = [b for b in numbers if not norm(b[-1]).isdigit() or len(norm(b[-1])) > 3]
    edges = []
    for x in sorted(b[2] for b in (amounts or numbers)):
        if not edges or x - edges[-1][0] > .018:
            edges.append([])
        edges[-1].append(x)
    if len(edges) not in (width, 2 * width):
        return []
    return [median(group) for group in edges]


def _image_rows(table, lines, boxes):
    # 竖置扫描的坐标转到阅读方向，line 仍指向原始行框。
    rotated = sum(h > w for x, y, w, h in boxes) > len(boxes) / 2
    numbers, labels = [], []
    width = len(table['columns'])
    for line, (raw, (x, y, w, h)) in enumerate(zip(lines, boxes), 1):
        if rotated:
            x, y, w, h = 1-y-h, x, h, w
        entry = (line, x, x+w, y+h/2, h, raw)
        if amount(raw) is not None or re.fullmatch(r'[-(]?\d[\dO,□.]+\)?', norm(raw)):
            numbers.append(entry)
        elif re.search('[一-鿿]', raw):
            labels.append(entry)
    edges = _columns(numbers, width)
    if not edges:
        headers = [[b for b in labels if norm(b[-1]) == norm(col)] for col in table['columns']]
        if not all(len(group) == 1 for group in headers):
            return
        edges = [group[0][2] for group in headers]
    split = edges[width-1] if len(edges) > width else 1
    labels.sort(key=lambda b: (b[1] >= split, b[3]))
    used = set()
    names = [subject(r['name']) for r in table['rows']]
    positions = [re.sub(r'^[一-鿿]、', '', subject(b[-1])) for b in labels]
    # 先锁定完全匹配，再在上下已知科目之间容忍错字。定位不使用模型金额。
    anchors = {}
    start = 0
    for i, name in enumerate(names):
        if name and name in positions[start:]:
            j = positions.index(name, start)
            anchors[i] = j
            start = j + 1
    start = 0
    for i, row in enumerate(table['rows']):
        j = anchors.get(i)
        if j is None:
            end = next((v for k, v in anchors.items() if k > i), len(labels))
            scores = []
            for candidate in range(start, end):
                matcher = SequenceMatcher(None, names[i], positions[candidate])
                score = matcher.ratio()
                if matcher.get_matching_blocks()[0].size >= 6 and names[i][:6] == positions[candidate][:6]:
                    score = max(score, .7)
                scores.append((score, candidate))
            scores.sort(reverse=True)
            if not scores or scores[0][0] < .6 or (len(scores) > 1 and scores[0][0] == scores[1][0]):
                continue
            j = scores[0][1]
        start = j + 1
        label, x, _, y, height, _ = labels[j]
        offset = width if x >= split else 0
        for k, cell in enumerate(row['cells']):
            col = offset + k
            cell['line'] = label
            candidates = [(line, raw) for line, left, right, cy, h, raw in numbers
                          if line not in used and left > x and abs(cy-y) < max(h, height)*.75
                          and abs(right-edges[col]) <= .045
                          and min(range(len(edges)), key=lambda m: abs(right-edges[m])) == col]
            if len(candidates) == 1:
                line, raw = candidates[0]
                used.add(line)
                _cell(cell, raw, line)


def compare(table, page):
    for row in table['rows']:
        for cell in row['cells']:
            _cell(cell, None, None)
    lines = page['B'].split('\n')
    if page.get('boxes'):
        _image_rows(table, lines, page['boxes'])
    else:
        _text_rows(table, lines)
    for row in table['rows']:
        if row.get('ragged'):
            for cell in row['cells']:
                if cell['text'] is not None:
                    cell.update(state='待核对', reason='原表列数不齐，请核对列位')
    return table


def combine(parts):
    tables = {}
    for part in parts:
        kind = part['kind']
        if kind not in tables:
            tables[kind] = dict(part, pages=list(part['pages']), rows=list(part['rows']))
            continue
        table = tables[kind]
        # 续页是另一次读图，标题里的空格和全半角可能不同。
        if ([norm(c) for c in part['columns']] != [norm(c) for c in table['columns']]
                or part['unit'] and table['unit'] and norm(part['unit']) != norm(table['unit'])):
            raise ValueError(f'{kind}续页的列或单位不一致，请调整页码。')
        table['unit'] = table['unit'] or part['unit']
        table['pages'].extend(part['pages'])
        table['rows'].extend(part['rows'])
    return list(tables.values())


def _find(table, names):
    return next((i for i, r in enumerate(table['rows']) if not r['section'] and subject(r['name']) in names), None)


def indicators(schema, result):
    tables = {t['kind']: t for t in result['statements']}
    return [dict(kind=k, name=name, source=names[0], row=_find(tables[k], names) if k in tables else None)
            for k, name, names in schema['metrics']]


def _check(table, op, terms):
    formula = op.join(t[0] for t in terms[:-1]) + '＝' + terms[-1][0]
    rows = [_find(table, names) for names in terms]
    states = []
    for col, column in enumerate(table['columns']):
        cells = [table['rows'][i]['cells'][col] if i is not None else None for i in rows]
        values = [amount(c['value']) if c else None for c in cells]
        # 两端明示的合计本身矛盾时须同时标黄，不能因其中一格也与 B 冲突而漏掉另一端。
        conflict = (op == '＝' and None not in values and values[0] != values[1]
                    and all(c['system'] is not None or 'confirmed' in c for c in cells))
        if not conflict and any(c and c['state'] == '待核对' for c in cells):
            states.append(WAIT)
            continue
        if op == '－' and values[1] is None:
            values[1] = Decimal(0)
        if op == '＋' and values[0] is None and cells[0] and values[1] == values[2]:
            # 首期无期初余额时，仅能核对当期净增加额与期末余额。
            values[0] = Decimal(0)
        if None in values:
            states.append(WAIT)
            continue
        with localcontext() as ctx:
            ctx.prec = max(28, sum(len(str(v)) for v in values))
            left = values[0]
            if op == '＋':
                left += values[1]
            elif op == '－':
                left -= values[1]
        if left != values[-1]:
            states.append('✗')
            for cell in cells:
                if cell:
                    cell.update(state='待核对', reason=f'勾稽不平：{column} {formula}')
        else:
            states.append('✓')
    # 即使两端相等，资产负债表中仍有遮挡时也应暂缓通过。
    if op == '＝' and any(c['reason'] == '原件看不清' for r in table['rows'] for c in r['cells']):
        states.append(WAIT)
    return dict(kind=table['kind'], formula=formula, state='✗' if '✗' in states else WAIT if WAIT in states else '✓')


def refresh(schema, result):
    tables = {t['kind']: t for t in result['statements']}
    cells = [c for k in schema['main'] if k in tables for r in tables[k]['rows'] for c in r['cells']]
    for cell in cells:
        if cell['reason'].startswith('勾稽不平'):
            if 'confirmed' in cell:
                cell.update(state='已确认', reason='')
            else:
                _cell(cell, cell['system'], cell['line'])
    result['checks'] = [_check(tables[k], op, terms) for k, (op, terms) in schema['checks'].items() if k in tables]
    result['pendingCells'] = sum(c['state'] == '待核对' for c in cells)
    result['missing'] = [k for k in schema['main'] if k not in tables or not any(
        c['value'] is not None or c['state'] == '待核对' for r in tables[k]['rows'] for c in r['cells'])]
    if (result['missing'] or result['pendingCells'] or result.get('reason')
            or any(a['reason'] or not a['value'] for a in result['anchors'])):
        result['status'] = PENDING
    else:
        result['status'] = HUMAN if result.get('manualFields') or any('confirmed' in c for c in cells) else AUTO


def confirm(cell, text):
    value = amount(text)
    if text is not None and value is None:
        raise ValueError('请输入完整的金额，或确认原表此格空白。')
    cell.update(confirmed=text, value=str(value) if value is not None else None, state='已确认', reason='')
