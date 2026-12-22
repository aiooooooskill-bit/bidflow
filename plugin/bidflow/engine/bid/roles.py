"""章节角色：先判断招标文件每个标题下的内容属于哪一部分（如合同模板、格式模板），标注时随单元一起给出。"""
from __future__ import annotations

import re

from .project import Project
from .steps import task_doc
from .wiki import rules as wiki_rules

ROLES = ['公告与须知', '项目需求', '评分办法', '合同模板', '格式模板', '其他']


def _headings(pr: Project) -> list[dict]:
    units = pr.units()
    out = []
    for i, u in enumerate(units):
        if u.get('level') is None:
            continue
        nxt = next((v['text'][:50] for v in units[i + 1:i + 4] if v.get('level') is None), '')
        out.append({'id': u['id'], 'line': f'{u["id"]} {"  " * u["level"]}{u["text"][:60]}' + (f'  （下文：{nxt}）' if nxt else '')})
    return out


def map_tasks(pr: Project):
    hs = _headings(pr)
    if not hs:
        return []
    doc = task_doc(wiki_rules('bid-map', 'map', pr),
                   [(f'招标文件的标题清单（共 {len(hs)} 个，缩进表示层级）', '\n'.join(h['line'] for h in hs))],
                   '每个标题一行，按顺序，不要遗漏：\n编号: 角色\n角色只能是：' + '、'.join(ROLES) + '\n例：\nU0101: 公告与须知\nU0230: 合同模板')
    return [{'id': 'map', 'items': [h['id'] for h in hs], 'doc': doc}]


def map_check(pr: Project, task: dict, text: str):
    got = {}
    for line in text.splitlines():
        m = re.match(r'^\s*[-*]?\s*(U\d{4,})\s*[:：]\s*(' + '|'.join(ROLES) + r')\s*$', line)
        if m and m.group(1) in task['items']:
            got[m.group(1)] = m.group(2)
    return got, [i for i in task['items'] if i not in got]


def map_retry(pr, task, missing):
    t = map_tasks(pr)[0]
    t['items'] = missing
    t['doc'] += f'\n\n# 上一轮没有回答的标题\n\n{",".join(missing)}（只需回答这些）'
    return t


def map_finalize(pr: Project, results: list):
    """每个单元继承离它最近的上级标题的角色。"""
    heading_role = {}
    for r in results:
        heading_role.update(r)
    stack, roles = {}, {}
    for u in pr.units():
        if u.get('level') is not None:
            stack = {k: v for k, v in stack.items() if k < u['level']}
            stack[u['level']] = heading_role.get(u['id'], '其他')
        roles[u['id']] = stack[max(stack)] if stack else '其他'
    pr.write_json(roles, 'out', 'roles.json')
