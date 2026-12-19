"""从原表还原评审因素和评分项。只读原文和台账，不参与解读生成。"""
from __future__ import annotations

import re
from unicodedata import normalize

NUMBER = r'\d+(?:\.\d+)?'
TIER = re.compile(rf'([\u4e00-\u9fff]{{1,8}}?)的?得({NUMBER})(?:分)?\(不含\)[-~—–至]({NUMBER})分\(含\)')
POINTS = re.compile(rf'\(({NUMBER})分\)')
METHOD = re.compile(r'综合评分法|综合评估法|最低评标价法|经评审的最低投标价法|最低价法')
TOTAL = re.compile(rf'总分(?:共|为|计|:)?【?({NUMBER})】?分')
PRICE_RANGE = re.compile(rf'(报价得分|价格分|报价分)\(({NUMBER})[-~—–至]({NUMBER})分\)')


def _compact(text):
    return ''.join(normalize('NFKC', text).split())


def _number(value):
    return float(value) if '.' in value else int(value)


def _item(unit, description, chapters):
    compact = _compact(description)
    tiers = [[name, _number(low), _number(high)] for name, low, high in TIER.findall(compact)]
    title = re.split(r'[：:。；;\n]', description, maxsplit=1)[0].strip()
    if TIER.fullmatch(_compact(title)):
        title = ''
    else:
        title = re.sub(r'\s*[（(]\s*\d+(?:\.\d+)?\s*分[）)]$', '', title)
        title = re.sub(r'\s*[（(][^（）()]*[）)]$', '', title).strip()
    points = POINTS.search(re.split('[。；;]', compact, maxsplit=1)[0])
    score = _number(points[1]) if points else max((b for _, _, b in tiers), default=None)
    return {'unit': unit, 'name': title, 'score': score, 'text': description, 'tiers': tiers,
            'type': '主观' if tiers else '客观', 'chapters': chapters}


def _columns(cells):
    factor = next((i for i, key in enumerate(cells) if key in ('评审因素', '评分因素', '评审项目', '评分项目')), None)
    score = next((i for i, key in enumerate(cells) if key in ('分值', '分值(分)')), None)
    detail = next((i for i, key in enumerate(cells) if re.search('标准|说明|细则', key)), None)
    item = next((i for i, key in enumerate(cells) if key in ('分项', '评分项')), None)
    if None not in (factor, score, detail):
        return factor, score, item, detail


def _tables(units, destinations):
    tables = []
    header = None
    for unit in units:
        if unit['kind'] != 'row':
            header = None
            continue
        cells = [v.strip() for v in unit['text'].split('|')]
        keys = [_compact(cell) for cell in cells]
        columns = _columns(keys)
        if columns:
            factor_col, score_col, item_col, detail_col = columns
            header, width, groups = unit, len(cells), []
            continue
        if not header or unit.get('table') != header.get('table'):
            header = None
            continue
        if len(cells) != width:
            return []
        factor, points, description = cells[factor_col], keys[score_col], cells[detail_col]
        if not factor or factor in ('合计', '总分', '总计') or not description or description == '·':
            header = None
            continue
        merged = factor == '·'
        if merged and not groups:
            return []
        if not merged:
            if not groups:
                tables.append({'header': header['id'], 'groups': groups})
            groups.append({'name': factor, 'points': [], 'items': []})
        group = groups[-1]
        item = _item(unit['id'], description, destinations.get(unit['id'], []))
        if item_col is not None and cells[item_col] not in ('', '·'):
            item['name'] = cells[item_col]
        item['name'] = item['name'] or group['name']
        if re.fullmatch(NUMBER + '分?', points):
            group['points'].append(_number(points.removesuffix('分')))
        elif not merged or points != '·':
            return []
        group['items'].append(item)

    for table in tables:
        for group in table['groups']:
            # 浦发只合并因素名，分值逐项给出。上海银行分值也合并，首行是整组分。
            values = group.pop('points')
            group['score'] = round(sum(values), 8)
            if len(values) == len(group['items']):
                for item, value in zip(group['items'], values):
                    item['score'] = value
            elif len(values) != 1:
                return []
    return tables


def parse_score(units, ledger, chapters):
    destinations = {}
    by_no = {entry['no']: entry['refs'] for entry in ledger}
    for n, chapter in enumerate(chapters, 1):
        refs = {ref for no in chapter['entries'] for ref in by_no.get(no, [])}
        for ref in refs:
            destinations.setdefault(ref, []).append(f"第 {n} 章 {chapter['title']}")
    tables = _tables(units, destinations)
    if not tables:
        return None

    factors = []
    inside = set()
    for table in tables:
        inside.add(table['header'])
        for group in table['groups']:
            factors.append({'name': group['name'], 'score': group['score']})
            inside.update(item['unit'] for item in group['items'])
    table_total = round(sum(f['score'] for f in factors), 8)
    outside = [e for e in ledger if '评分' in e['types'] and e['refs'] and inside.isdisjoint(e['refs'])]
    texts = {u['id']: u['text'] for u in units}
    method = stated = price = None
    rules = []
    for entry in outside:
        summary = _compact(entry['summary'])
        rule = dict(entry)
        for ref in entry['refs']:
            raw = texts[ref]
            text = _compact(raw)
            method = method or METHOD.search(text)
            stated = stated or TOTAL.search(text)
            # 只取明示的报价区间上限，不从总分倒推。
            match = PRICE_RANGE.search(text)
            if match and not price:
                price = {'name': match[1], 'score': _number(match[3]), 'unit': ref}
            if re.search(r'(?:评审价|基准价|报价得分|价格分|报价分|价格得分)=', text):
                rule['formula'] = raw
        method = method or METHOD.search(summary)
        stated = stated or TOTAL.search(summary)
        rule['price'] = 'formula' in rule or bool(re.search('评审价|基准价|报价得分|价格分|报价分|价格得分', summary))
        rules.append(rule)
    for text in texts.values():
        if method and stated:
            break
        text = _compact(text)
        method = method or METHOD.search(text)
        stated = stated or TOTAL.search(text)
    if price:
        factors.insert(0, price)
    total = round(sum(f['score'] for f in factors), 8)
    stated_total = _number(stated[1]) if stated else None
    warning = None
    if stated_total is not None and stated_total != table_total:
        warning = f'表内因素合计 {table_total:g} 分，原文总分 {stated_total:g} 分。'
        if price:
            warning += f'表外{price["name"]}最高 {price["score"]:g} 分，合计 {total:g} 分。'
    elif stated_total is not None and total != stated_total:
        warning = f'各因素合计 {total:g} 分，原文总分 {stated_total:g} 分，请核对。'
    return {'method': method[0] if method else None, 'tables': tables, 'factors': factors,
            'table_total': table_total, 'total': total, 'stated_total': stated_total,
            'warning': warning, 'rules': rules}
