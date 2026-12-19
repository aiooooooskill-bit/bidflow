"""正文分节：把每个正文章拆成节，每节对应评审要看的一项内容；之后按节选资料、按节写。"""
from __future__ import annotations

import re

from .project import Project
from .steps import answer_line, task_doc
from .wiki import rules as wiki_rules
from .build import _ledger, _entry_line

BATCH = 4


def _body_chapters(pr: Project):
    for v in pr.read_json('out', 'outline.json')['volumes']:
        for c in v['chapters']:
            if c['form'] == '正文':
                yield v, c


def _scoring(pr: Project) -> str:
    """评分条目和格式条目（编制要点一般在格式要求里），给分节时参考。"""
    return '\n'.join(_entry_line(e) for e in _ledger(pr) if set(e['types']) & {'评分', '格式'})


def sections_tasks(pr: Project):
    led = {e['no']: e for e in _ledger(pr)}
    um = pr.unit_map()
    chs = [(v, c) for v, c in _body_chapters(pr) if c['entries']]
    ref = _scoring(pr)
    tasks = []
    for b in range(0, len(chs), BATCH):
        part = chs[b:b + BATCH]
        blocks = []
        for v, c in part:
            ents = '\n'.join(f'  {_entry_line(led[n])}\n    原文：{" ".join(um[r]["text"] for r in led[n]["refs"])[:200]}'
                             for n in c['entries'] if n in led)
            blocks.append(f'{c["id"]} {v["name"]} / {c["title"]}\n{ents}')
        doc = task_doc(wiki_rules('bid-sections', 'sections', pr),
                       [(f'需要分节的章（共 {len(part)} 章）', '\n\n'.join(blocks)),
                        ('评分和格式要求（参考，用来确定节的名称和顺序）', ref or '（无）')],
                       '每节一行，按章、按节的顺序：\n章编号 | 节名 | 本节的条目编号（多个用逗号）\n'
                       '例：\nV2C01 | 数据覆盖范围和完整性 | R101,R102\nV2C01 | 应急预案 | R110\n'
                       '每章的每个条目都必须出现在本章的某一节里。')
        tasks.append({'id': f's{b // BATCH + 1:02d}', 'items': [c['id'] for _, c in part], 'doc': doc})
    return tasks


def sections_check(pr: Project, task: dict, text: str):
    chs = {c['id']: c for _, c in _body_chapters(pr)}
    got: dict[str, list] = {}
    for line in text.splitlines():
        line = answer_line(line)
        m = re.match(r'^\s*[-*]?\s*(V\d+C\d+)\s*[|｜]\s*([^|｜]+?)\s*[|｜]\s*(.*)$', line)
        if not m or m.group(1) not in task['items']:
            continue
        cid = m.group(1)
        own = set(chs[cid]['entries'])
        ents = [n for n in dict.fromkeys(re.findall(r'R\d{3,}', m.group(3))) if n in own]
        title = re.sub(r'^[\d.．、\s]+', '', m.group(2)).strip()
        if title:
            got.setdefault(cid, []).append({'title': title, 'entries': ents})
    missing = []
    for cid in task['items']:
        covered = {n for s in got.get(cid, []) for n in s['entries']}
        missing += [n for n in chs[cid]['entries'] if n not in covered]
        if cid not in got:
            missing.append(cid)
    return got, missing


def sections_retry(pr, task, missing):
    t = next(t for t in sections_tasks(pr) if t['id'] == task['id'].split('-r')[0])
    t['doc'] += ('\n\n# 上一轮的问题\n\n以下条目没有放进任何节（或整章没有回答）：' + ','.join(missing)
                 + '\n请重新输出这几章的全部分节，每个条目都要放进某一节。')
    return t


def sections_finalize(pr: Project, results: list):
    """节编号 V2C01S01……；漏掉的条目补进本章最后一节，保证不丢。"""
    chs = {c['id']: c for _, c in _body_chapters(pr)}
    merged = {}
    for r in results:
        merged.update(r)
    out = {}
    for cid, c in chs.items():
        secs = merged.get(cid) or [{'title': c['title'], 'entries': list(c['entries'])}]
        covered = {n for s in secs for n in s['entries']}
        rest = [n for n in c['entries'] if n not in covered]
        if rest:
            secs[-1]['entries'] += rest
        out[cid] = [{'id': f'{cid}S{i:02d}', **s} for i, s in enumerate(secs, 1)]
    pr.write_json(out, 'out', 'sections.json')
