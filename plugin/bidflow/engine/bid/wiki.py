"""方法论知识库：按步骤挑选知识页，拼在技能流程后面一起出题。"""
from __future__ import annotations

import os
import re
from functools import lru_cache
from pathlib import Path

from .project import DATA_ROOT, skill_rules

WIKI = Path(os.environ.get('BIDFLOW_WIKI') or DATA_ROOT / 'wiki').resolve()
STEPS = ['parse', 'map', 'label', 'facts', 'ledger', 'focus', 'outline', 'assign', 'sections', 'pick',
         'write-template', 'write-body', 'check', 'holes', 'review', 'group', 'assemble', 'library']
CATEGORIES = ('解读', '组织', '写作', '审查', '合册', '文件')
CONDITIONS = ('全部', '多包')
COVER_PAGE = Path('合册/封面与分册.md')


def pending_dir():
    return Path(os.environ.get('BIDFLOW_PENDING') or WIKI / '_pending').absolute()


def split_page(text):
    match = re.fullmatch(r'---\n(.*?)\n---\n(.*)', text, re.S)
    if not match:
        raise ValueError('缺少页首')
    meta = dict(re.findall(r'^([\w-]+):[ \t]*(.*)$', match[1], re.M))
    return match[1], meta, match[2]


def split_changes(text):
    parts = re.split(r'^## 变更记录[ \t]*$', text, maxsplit=1, flags=re.M)
    return parts[0].strip(), parts[1].strip() if len(parts) == 2 else ''


def read_page(rel, text):
    try:
        _, meta, content = split_page(text)
        steps = [s.strip() for s in meta.get('steps', '').strip('[]').split(',') if s.strip()]
        if not steps or any(s not in STEPS for s in steps):
            raise ValueError('steps 为空或写错')
        when = meta.get('when', '全部')
        if when not in CONDITIONS:
            raise ValueError('when 只能写“全部”或“多包”')
        order = int(meta.get('order', 50))
    except ValueError as error:
        raise SystemExit(f'知识页 {rel}：{error}') from None
    body, changes = split_changes(content)
    return {'path': rel.with_suffix('').as_posix(), 'title': meta.get('title', rel.stem),
            'steps': steps, 'when': when, 'order': order, 'body': body, 'changes': changes}


@lru_cache(maxsize=1)
def pages() -> list[dict]:
    """读取全部知识页；页首写错步骤名或条件时直接报错。"""
    out = []
    for f in sorted(WIKI.rglob('*.md')):
        rel = f.relative_to(WIKI)
        if rel.parts[0].startswith('_') or len(rel.parts) == 1 or f.is_symlink():
            continue
        out.append(read_page(rel, f.read_text('utf-8')))
    return sorted(out, key=lambda p: (p['order'], p['path']))


def for_step(step: str, *, multi=False) -> list[dict]:
    if step not in STEPS:
        raise SystemExit(f'未知步骤：{step}')
    return [p for p in pages() if step in p['steps'] and (p['when'] == '全部' or multi)]


def page_fields(rel, step, schema):
    """每次只读生效页首段。schema 为字段名 →（缺省文本、解析函数），逐项回退。"""
    path = WIKI / rel
    fields = {}
    try:
        if not path.is_symlink() and not path.parent.is_symlink() and path.is_file():
            page = read_page(rel, path.read_text('utf-8'))
            if step in page['steps']:
                first = re.split(r'\n[ \t]*\n', page['body'], maxsplit=1)[0]
                for key, value in re.findall(r'^- ([^：:\n]+)[：:](.*)$', first, re.M):
                    key = key.strip()
                    fields[key] = value.strip() if key not in fields else ''
    except (OSError, UnicodeError, SystemExit):
        pass
    result = {}
    for key, (default, convert) in schema.items():
        try:
            value = fields.get(key, '')
            if not value or not value.replace('　', ' ').isprintable() or re.search(r'U\d{4,}', value):
                raise ValueError
            result[key] = convert(value)
        except ValueError:
            result[key] = convert(default)
    return result


def _choice(*allowed):
    def check(text):
        if text not in allowed:
            raise ValueError
        return text
    return check


def _words(text):
    words = tuple(w.strip() for w in re.split('[、,，]', text))
    if len(words) > 64 or len(set(words)) != len(words) or any(not 1 <= len(w) <= 40 for w in words):
        raise ValueError
    return words


def _subset(*allowed):
    def check(text):
        words = _words(text)
        if not set(words) <= set(allowed):
            raise ValueError
        return words
    return check


def _short(value):
    if len(value) > 40:
        raise ValueError
    return value


def _depth(value):
    if not value.isdecimal() or not 1 <= int(value) <= 50:
        raise ValueError
    return int(value)


def _chapter_pattern(text):
    if text.count('#') != 1 or len(text) < 2:
        raise ValueError
    return _short(text)


COVER = {
    '正副本标记': ('正本 / 副本', _short),
    '册标记来源': ('封面及封套', _choice('仅封面', '封面及封套')),
    '分包勾选': ('仅本包', _choice('仅本包', '保留空框')),
    '空框': ('□', _short), '选中框': ('☑', _short),
}
LOT_PAGE = Path('文件/分包识别.md')
ORDER_PAGE = Path('文件/文件组成与拼接.md')
LOTS = {
    '包称谓': ('包件、标包、标段、子包、包', _words),
    '编号位置': ('称谓后、第字后', _subset('称谓后', '第字后')),
    '疑义标记': ('待定、待确认、未知', _words),
    '分节终点': ('新章、同级标题、同级编号', _subset('新章', '同级标题', '同级编号')),
    '编号写法': ('数字、中文、罗马、字母', _subset('数字', '中文', '罗马', '字母')),
    '共用标记': ('适用于各包件、适用于所有包、各包通用、各包共用、所有标段通用、共用', _words),
    '合用引词': ('适用、通用', _words),
    '未标分节': ('共用', _choice('共用', '上一包')),
    '分节依据': ('段首、编号后、标题', _subset('段首', '编号后', '标题')),
    '归包依据': ('文件名、标题、招标编号、表头', _subset('文件名', '标题', '招标编号', '表头')),
    '标题范围': ('6', _depth),
    '编号字段': ('招标编号、采购编号、项目编号', _words),
    '独立段落': ('预算、限价', _words),
    '预算字段': ('预算、最高限价、限价', _words),
    '包名截止词': ('限价、预算、最高限价', _words),
    '包名首尾标点': ('：:、，,。.;；-—（）()【】[]', _short),
    '疑义处理': ('询问用户', _choice('询问用户')),
    '跨文件共用': ('同章同文', _choice('同章同文', '仅同一原文')),
    '共用解读': ('递交、格式、履约后果', _subset('递交', '格式', '履约后果', '废标', '待澄清', '其他')),
    '共用问题': ('日期', _words),
}
ORDER = {
    '拼接顺序': ('章号', _choice('章号', '上传顺序')),
    '章号格式': ('第#章', _chapter_pattern),
    '无章号文件': ('末尾', _choice('开头', '末尾')),
    '需求附件标记': ('需求、采购清单、字段表、字段清单、数据清单、技术明细', _words),
    '独立表格': ('需求附件', _choice('需求附件', '无章号文件')),
    '普通附件标记': ('评分、评标、评审', _words),
    '需求附件位置': ('需求章后', _choice('需求章后', '开头', '末尾')),
    '需求章标题': ('项目需求、采购需求、技术需求、技术服务规范、技术要求', _words),
}


QUOTE = {'报价表补充留空列': ('增值税、含税价、不含税价、含税、不含税', _words)}


def quote_headers():
    return page_fields(Path('写作/模板填写.md'), 'write-template', QUOTE)['报价表补充留空列']


def file_rules():
    return page_fields(LOT_PAGE, 'parse', LOTS) | page_fields(ORDER_PAGE, 'parse', ORDER)


def cover_fields():
    return page_fields(COVER_PAGE, 'assemble', COVER)


def cover_defaults():
    fields = cover_fields()
    return fields['正副本标记'], fields['册标记来源'] == '封面及封套'


def rules(skill: str | None, step: str, pr=None, *, conditional_only=False) -> str:
    """技能流程 + 本步骤加载的知识页。"""
    from .lots import task_context
    context = task_context(pr) if pr else ''
    ps = for_step(step, multi=bool(context))
    if conditional_only:
        ps = [p for p in ps if p['when'] != '全部']
    base = skill_rules(skill) if skill else ''
    if context:
        base = context + '\n\n' + base
    if not ps:
        return base
    parts = [base, '', '# 知识库', '',
             '本任务加载的知识页：' + '、'.join(p['path'] for p in ps)]
    for p in ps:
        parts += ['', f'## 知识页：{p["title"]}', '', p['body']]
    return '\n'.join(parts)
