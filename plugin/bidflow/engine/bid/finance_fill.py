"""投标侧财务字段。一次 chapter_fills 内共用主体和原表，每次读取重新计算。"""
from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP, localcontext
from functools import cached_property
import re

from . import recognition, statements
from .written import BID_PRICE

OFF = ('out', 'finance-off.json')
SCALE = {'元': 1, '万元': 10_000, '亿元': 100_000_000}
RATIOS = {
    '资产负债率': ('总负债', '总资产'),
    '流动比率': ('流动资产', '流动负债'),
    '速动比率': ('流动资产', '存货', '流动负债'),
    '销售净利率': ('净利润', '营业收入'),
}
PERCENT = {'资产负债率', '销售净利率'}
YEAR = re.compile(r'(?<!\d)(\d{4})(?!\d)(?:年度?)?')
UNIT = re.compile(r'[亿万千百美欧日港澳加]*元|%|倍')
SUMMARY = re.compile(r'年均|平均(?:值|数)?|合计|累计')


def metric_name(label, names):
    # 整个名称匹配，避免将非流动资产、净资产收益率等识别成别的指标。
    text = re.sub(r'^(?:[一二三四五六七八九十\d]+[.、]|\([一二三四五六七八九十\d]+\))', '', label)
    text = YEAR.sub('', text).replace('()', '')
    text = re.sub(r'\(?(?:单位:?)?(?:人民币)?(?:[万亿千百]*元|%|倍)\)?$', '', text).strip(':/-')
    if text in names:
        return names[text], False
    if SUMMARY.search(text):
        text = re.sub(r'(?:近|前)?[一二三四五六七八九十两\d]+年度?', '', text)
        return names.get(SUMMARY.sub('', text)), True
    return None, False


def _column(columns, year, prior):
    pattern = (r'上期|上年(?:同期|年末|末|度|数|发生额)' if prior
               else r'本期(?!初)|本年(?!年?初)|期末|年末')
    for i, col in enumerate(columns):
        text = recognition.norm(col)
        if match := YEAR.search(text):
            if match[1] == year:
                return i
        elif re.match(pattern, text):
            return i
    return None


def _format(value, metric, unit):
    if metric not in RATIOS:
        value /= SCALE[unit]
    return str(value.quantize(Decimal('.01'), rounding=ROUND_HALF_UP)) + ('%' if metric in PERCENT else '')


def _calculate(metric, unit, values):
    def number(v):
        return f'{v:,f}'

    value = values[0]
    formula = number(value)
    if metric in RATIOS:
        if not values[-1]:
            return None, '分母为零'
        if metric == '速动比率':
            value -= values[1]
            formula = f'（{formula} − {number(values[1])}）'
        value /= values[-1]
        formula += ' ÷ ' + number(values[-1])
        if metric in PERCENT:
            value *= 100
            formula += ' × 100%'
    elif SCALE[unit] != 1:
        formula += f' ÷ {SCALE[unit]:,}'
    return value, formula + ' = ' + _format(value, metric, unit)


def comment(detail):
    if detail.get('manual'):
        return detail.get('reason') or '手填'
    source = '取自 ' + '、'.join(detail['sources']) if detail.get('sources') and not detail.get('reason') else ''
    return '；'.join(filter(None, (source, detail.get('formula'), detail.get('reason'), detail.get('note'))))


class Finance:
    def __init__(self, scope):
        self.scope = scope
        self.off = scope.pr.read_json(*OFF, default={})

    @cached_property
    def schema(self):
        return recognition.rules('财务')

    @cached_property
    def reports(self):
        result = defaultdict(list)
        if self.scope.bidder:
            for item in self.scope.catalog.values():
                if item['kind'] != '财务' or item['info'].get('owner') != self.scope.bidder:
                    continue
                rec = item['info'].get('recognition', {})
                if 'statements' not in rec or rec['status'] == '识别中':
                    continue
                anchors = {a['name']: a for a in rec['anchors']}
                year = anchors['年度']['value']
                unchecked = [k for k in ('年度', '持有单位') if anchors[k]['reason'] or not anchors[k]['value']]
                tables = {t['kind']: t for t in rec['statements']}
                rows = {m['name']: (tables[m['kind']], tables[m['kind']]['rows'][m['row']])
                        for m in statements.indicators(self.schema, rec) if m['row'] is not None}
                result[year].append((item['path'].name, rec['files'], unchecked, rows))
        return result

    def classify(self, field, row='', column='', title=''):
        field, row, column, title = labels = [recognition.norm(v).replace('*', '') for v in (field, row, column, title)]
        names = self.schema['bid_names']
        matches = [metric_name(s, names) for s in labels[:3]]
        metric = next((m for m, _ in matches if m), None)
        if not metric:
            return '', None
        if any(BID_PRICE.search(s) or '单价' in s for s in labels):
            return 'price', None
        years = next((hits for s in (column, row, field, title) if (hits := YEAR.findall(s))), [])
        year = years[0] if len(set(years)) == 1 else ''
        unit = next((m[0] for s in labels if (m := UNIT.search(s))), '')
        detail = dict(metric=metric, year=year, unit=unit)
        if any(summary for _, summary in matches) or SUMMARY.search(title):
            detail['reason'] = '跨年汇总请手填'
        elif not year:
            detail['reason'] = '未能确定年度'
        elif metric not in RATIOS and unit not in SCALE:
            detail['reason'] = '单位不明'
        return '', detail

    def fill(self, detail, value, blank):
        if value or blank:
            detail.update(manual=True, reason='手动留空' if blank else '')
            return value
        if detail.get('reason'):
            return ''
        year, metric, unit = detail['year'], detail['metric'], detail['unit']
        following = str(int(year) + 1)
        prior = year not in self.reports
        records = self.reports.get(following if prior else year)
        if not records:
            detail['reason'] = f'缺 {year} 年度财务报表'
            return ''
        with localcontext() as ctx:
            ctx.prec = 100
            number, evidence = _read(records, year, prior, metric, unit)
            detail.update(evidence)
            if prior and detail['sources']:
                detail['note'] = f'取自 {following} 年报告的上年数'
            elif number is not None and following in self.reports:
                other, _ = _read(self.reports[following], year, True, metric, unit)
                if other is not None and other != number:
                    shown = _format(other, metric, unit)
                    if metric not in RATIOS:
                        shown += ' ' + unit
                    detail['note'] = f'{following} 年报告的上年数为 {shown}'
            return '' if number is None else _format(number, metric, unit)


def _read(records, year, prior, metric, unit):
    """逐份尝试。一次计算只用一张原表的一列，不能用另一份补齐缺项。"""
    from .intake import locate
    first = None
    for record, files, unchecked, rows in sorted(records, key=lambda r: bool(r[2])):
        sources, values = [], []
        detail = dict(record=record, sources=sources)
        if first is None:
            first = detail
        if unchecked:
            detail['reason'] = '、'.join(unchecked) + '未核对，请到资料库确认'
            continue
        inputs = RATIOS.get(metric, (metric,))
        if missing := next((key for key in inputs if key not in rows), None):
            detail['reason'] = f'{year} 年缺少{missing}科目'
            continue
        table = rows[inputs[0]][0]
        col = _column(table['columns'], year, prior)
        if col is None or any(rows[key][0] is not table for key in inputs):
            detail['reason'] = f'{year} 年缺少同一期间或时点的原表数据'
            continue
        raw_unit = recognition.norm(table['unit']).removeprefix('单位:').removeprefix('人民币')
        if raw_unit not in SCALE:
            detail['reason'] = '原表单位不明'
            continue
        for key in inputs:
            row = rows[key][1]
            cell = row['cells'][col]
            file, page = locate(files, row['page'])
            source = f"{file['name']} 第 {page} 页 {row['name']} {table['columns'][col]}"
            amount = statements.amount(cell['value'])
            if cell['state'] == '空白' or (cell['state'] == '已确认' and cell['value'] is None):
                if metric != '速动比率' or key != '存货':
                    detail['reason'] = f"{year} 年{row['name']}原表空白"
                    sources.append(source)
                    break
                amount = Decimal(0)
                sources.append(source + ' 空白，按 0 计')
            elif cell['state'] not in ('一致', '已确认') or amount is None:
                detail['reason'] = f'{year} 年{key}待核对，请到资料库确认'
                sources.append(source)
                break
            else:
                source += f' {amount:,f} {raw_unit}'
                if raw_unit != '元':
                    source += f'（{amount * SCALE[raw_unit]:,f} 元）'
                sources.append(source)
            values.append(amount * SCALE[raw_unit])
        else:
            result, formula = _calculate(metric, unit, values)
            if result is not None:
                return result, dict(detail, formula=formula)
            detail['reason'] = formula
    return None, first
