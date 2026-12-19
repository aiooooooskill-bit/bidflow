"""成稿段落、待补占位及 Word 合册共用规则。"""
from hashlib import sha256
import re

INTERNAL_NO = re.compile(r'(?<![A-Za-z0-9])(?:R\d{3,}|U\d{4}|V\d+C\d+)(?![A-Za-z0-9])')

# 交卷只认严格标记。原有的排版清理规则独立保留。
STRICT_TAG = re.compile(r'\[(R\d{3,})\]')
_BRACKETS = re.compile(r'[\[【［][^\[\]【】［］\n]*[\]】］]')
_LEDGER_NO = re.compile(r'(?<![A-Za-z0-9])R\d{3,}(?![A-Za-z0-9])')
LEDGER_TAG = re.compile(r'[^\S\n]*[\[【](R\d{3,}(?:\s*[,，、]\s*R\d{3,})*)[\]】]')
TABLE_SEPARATOR = re.compile(r'^\s*(?:\|\s*:?-{2,}:?\s*\||\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?)\s*$')
BID_PRICE = re.compile(r'报[价價]|投标(?:单?价|金额)|总价|税[率额]')
OFFER = re.compile(BID_PRICE.pattern + r'|金额|单价|合计价|合同价|服务价格|价税合计|成本价|含税合计')
FINANCIAL = re.compile(r'^(?:总资产|流动资产|总负债|流动负债|营业收入|税前利润|税后利润|净利润|现金及现金等价物净增加额)$')
ORIGINAL = re.compile(r'插入原件|证明材料|复印件|扫描件|印模')
PAGE_NUMBER = re.compile(r'页码|页号|所在页|起止页')


def tag_errors(body):
    return [f'第{n}行的台账编号标记 {m[0]} 格式错误。请逐个写成 [R123]。'
            for n, line in enumerate(body.splitlines(), 1) for m in _BRACKETS.finditer(line)
            if not STRICT_TAG.fullmatch(m[0]) and _LEDGER_NO.search(m[0])]


def word_only(field):
    return bool(word_category(field))


def offer_column(label):
    label = ''.join(label.split())
    return bool(OFFER.search(label) and not re.search(r'限价|最高|上限', label))


def word_category(field, column=''):
    field = ''.join(field.split())
    if field.startswith('此处插入原件：'):
        return 'original'
    if PAGE_NUMBER.search(field) or PAGE_NUMBER.search(column):
        return 'page'
    if ORIGINAL.search(field):
        return 'original'
    if OFFER.search(field) or FINANCIAL.fullmatch(field) or offer_column(column):
        return 'price'
    return ''


_FIELD_TOKEN = re.compile(r'【|】|\n|(?<!!)\[([^【】\]\n]{1,80})\](?!\(|\[)')


def placeholders(text):
    """只取同一行配平的最外层字段，内部的示例字段属于原文。"""
    depth = 0
    for match in _FIELD_TOKEN.finditer(text):
        token = match[0]
        if token == '\n':
            depth = 0
        elif token == '【':
            if not depth:
                start = match.start()
            depth += 1
        elif token == '】' and depth:
            depth -= 1
            if depth:
                continue
            field = text[start+1:match.start()]
            if field and (len(field) <= 80 or field.startswith('此处插入原件：')) and not LEDGER_TAG.fullmatch(text[start:match.end()]):
                yield start, match.end(), field
        elif not depth and match[1] and ORIGINAL.search(match[1]):
            yield match.start(), match.end(), match[1]


def whole_field(text):
    return any(a == 0 and b == len(text) and text.startswith('【') for a, b, _ in placeholders(text))


def original_markers(text):
    return [text[a:b] for a,b,field in placeholders(text) if field.startswith('此处插入原件：')]


def chapter_digest(body):
    return sha256(body.encode()).hexdigest()


def paragraphs(body):
    """章标题在页头统一展示，正文、节标题和表格行按源顺序编号。"""
    rows = [(index, line) for index, line in enumerate(body.splitlines())
            if line.strip() and not TABLE_SEPARATOR.fullmatch(line)]
    return rows[1:] if rows and rows[0][1].lstrip().startswith('# ') else rows


def known_brackets(pr):
    facts = pr.read_json('out', 'facts.json', default={})
    return {value for key in ('项目编号', '项目名称')
            if (value := facts.get(key, {}).get('value')) and value != '未找到'}
