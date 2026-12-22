"""正文章的写作组装：模型只写每节的开头、补充内容和对资料原文的修改清单；资料原文由程序原样放进节里。"""
from __future__ import annotations

import re

from .project import Project
from . import library

MARK = re.compile(r'^\s*\{\{\s*资料\s*(M\d{2,})\s*\}\}\s*$')
EDIT_HEAD = re.compile(r'^#{1,6}\s*修改清单\s*$')
EDIT_LINE = re.compile(r'^\s*[-*]?\s*(M\d{2,})\s*[|｜]\s*(.+?)\s*[|｜]\s*(.*?)\s*$')

BODY_FORMAT = (
    '输出本章正文（Markdown），不要写本章标题本身，不要输出解释。\n'
    '- 按“本章分节”的顺序，每节用“## 节名”开头，节名照抄；节内需要再分时用 ###、####。\n'
    '- 采用了资料的节：先写一两段开头，把本节和招标要求对上；然后单独一行写 {{资料 M12}}（编号换成本节采用的资料），'
    '表示把该资料原文整段放在这里，程序会放入原文，你不要抄写原文；再写资料里没有、但本节条目要求的补充内容。'
    '本节采用了几份资料就写几行。\n'
    '- 没有采用资料的节：按知识库“无资料时的撰写”写出完整内容。\n'
    '- 每个响应了条目的段落末尾标注条目编号，例如 [R105]；本章每个条目都要至少标注一次。\n'
    '- 交付正文结束后单独写“## 修改清单”，正文不得提及此清单。每行一处：资料编号 | 逐字连续原文 | 替换后的最终文字。'
    '原文保留标点和空格，第三栏直接写替换文本，不带“改为”等指令。只改项目名称、客户称谓、期限、数量和承诺数值；没有要改的写“无”。'
)


def writing_plan(pr, cid, entries):
    """只核对仍需写作的条目。多节共用的条目只要有一节要写就保留。"""
    from .pick import section_plan
    plan = section_plan(pr, cid)
    active = [s for s in plan if not s['blank']]
    if plan and not active:
        return [], None
    if len(active) == len(plan):
        return active, entries
    needed = {n for s in active for n in s['entries']}
    return active, [n for n in entries if n in needed]


def plan_sections(plan, led: dict, entry_line) -> list[tuple[str, str]]:
    """正文章写作任务里的“本章分节”和“采用资料的原文”两部分。"""
    cat = library.catalog()
    if not plan:
        return []
    lines, used = [], []
    for s in plan:
        ents = '\n'.join(f'  {entry_line(led[n])}' for n in s['entries'] if n in led) or '  （无指定条目）'
        seen = '；'.join(f'{r["id"]} {cat[r["id"]]["title"]} 已放在“{r["title"].split(" / ")[-1]}”一节'
                        for r in s.get('refs', []) if r['id'] in cat)
        if s['use']:
            src = '、'.join(f'{i} {cat[i]["title"]}' for i in s['use'] if i in cat)
            how = f'采用资料：{src}'
            used += [i for i in s['use'] if i not in used]
        elif seen:
            how = '采用资料：无（相关资料已放在别的节）。'
        else:
            how = f'采用资料：无（{s["gap"] or "资料库没有适用资料"}）。本节按“无资料时的撰写”写完整内容。'
        if seen:
            how += f'\n  不重复放的资料：{seen}。本节写一句指向那一节，再写本节特有的内容，不要重复那份资料的内容。'
        lines.append(f'### {s["title"]}\n{how}\n  条目：\n{ents}')
    out = [('本章分节（按这个顺序写，节名照抄）', '\n\n'.join(lines))]
    if used:
        texts = [f'### {i} {cat[i]["title"]}\n\n{library.module_text(i)}' for i in used if i in cat]
        out.append(('采用资料的原文（只用来写开头、补充和修改清单，不要抄写）', '\n\n'.join(texts)))
    return out


def _edits(raw: str, errors=None) -> tuple[str, dict]:
    """拆出“修改清单”：返回去掉清单后的正文和 {资料编号: [(原文, 改为)]}。"""
    keep, edits, in_list = [], {}, False
    for n, line in enumerate(raw.splitlines(), 1):
        if EDIT_HEAD.match(line.strip()):
            in_list = True
            continue
        if in_list and re.match(r'^#{1,2}\s', line):
            in_list = False
        if in_list:
            m = EDIT_LINE.match(line)
            if not line.strip() or line.strip() == '无':
                continue
            if not m or re.match(r'^改为\s*[:：“"]', m[3]):
                if errors is not None:
                    errors.append(f'第{n}行清单格式错误，每行写资料编号 | 原文 | 替换后的最终文字，不加指令。')
            elif m.group(2) != m.group(3):
                edits.setdefault(m.group(1), []).append((m.group(2), m.group(3)))
            continue
        keep.append(line)
    return '\n'.join(keep), edits


def has_draft_marks(text):
    return any(MARK.match(line) or EDIT_HEAD.match(line.strip()) for line in text.splitlines())


def edit_errors(pr, cid, raw):
    from .pick import section_plan
    errors = []
    text, edits = _edits(raw, errors)
    if '修改清单' in text:
        errors.append('正文中不能引用内部的修改清单。')
    if edits:
        selected = {mid for section in section_plan(pr, cid) for mid in section['use']}
        for mid, pairs in edits.items():
            if mid not in selected:
                errors.append(f'{mid} 不在本章选用范围内。')
                continue
            if mid not in library.catalog():
                errors.append(f'方案模块 {mid} 已删除，请重新选择。')
                continue
            _, applied = _module(mid, pairs)
            if applied != len(pairs):
                errors.append(f'{mid} 有{len(pairs)-applied}处替换未命中，请逐字复制原句，保留空格和标点。')
    return errors


def _module(mid: str, edits: list) -> tuple[str, int]:
    text = library.module_text(mid)
    applied = 0
    for old, new in edits:
        if old in text:
            text = text.replace(old, new)
            applied += 1
    # 资料自带的标题从 ## 开始，放进“## 节”里要降一级
    text = re.sub(r'^(#{1,8})(\s)', r'#\1\2', text, flags=re.M)
    return text, applied


def _blank_sections(lines, plan, heading):
    """按原分节顺序插回留空节，忽略稿中意外写出的该节正文。"""
    blank = {s['title'] for s in plan if s['blank']}
    if not blank:
        return lines
    before, pending = {}, []
    for s in plan:
        if s['blank']:
            pending.extend(['', '## ' + s['title'], '', '（此处留空，待补写）', ''])
        elif pending:
            before[s['title']] = pending
            pending = []
    out, skip = [], False
    for line in lines:
        if match := heading.match(line):
            skip = match[1] in blank
            out.extend(before.pop(match[1], []))
        if not skip:
            out.append(line)
    for group in before.values():
        out.extend(group)
    return out + pending


def expand(pr: Project, cid: str, raw: str) -> tuple[str, dict]:
    """把写作稿里的 {{资料 Mxx}} 换成资料原文（按修改清单改过）。本节采用了却没写标记的资料，补在该节末尾。"""
    from .pick import section_plan
    body, edits = _edits(raw)
    plan = section_plan(pr, cid)
    heading = re.compile(r'^##\s+(.+?)\s*$')
    lines = _blank_sections(body.splitlines(), plan, heading)
    titles = {match.group(1) for line in lines if (match := heading.match(line))}
    planned = {s['title'] for s in plan}
    owners = {mid: s['title'] for s in plan for mid in s['use']}
    placed = set()
    # 有计划的章节只接受已选资料。有对应节标题时，把资料放回该节并去掉重复标记。
    if plan:
        current, filtered = None, []
        for line in lines:
            if match := heading.match(line):
                current = match.group(1)
            if match := MARK.match(line):
                mid = match.group(1)
                if mid not in owners or mid in placed or owners[mid] in titles and owners[mid] != current:
                    continue
                placed.add(mid)
            filtered.append(line)
        lines = filtered
    # 漏写标记的资料补到对应节的末尾
    for s in plan:
        miss = [i for i in s['use'] if i not in placed]
        if not miss:
            continue
        heads = [(k, match[1]) for k, l in enumerate(lines) if (match := heading.match(l))]
        # 节名带了编号等前缀时也能找到，但不能落到另一节。
        at = next((k for k, title in heads if title == s['title']),
                  next((k for k, title in heads if s['title'] in title and title not in planned), None))
        if at is None:
            lines += [''] + [f'{{{{资料 {i}}}}}' for i in miss]
        else:
            end = next((k for k in range(at + 1, len(lines)) if re.match(r'^##\s+', lines[k])), len(lines))
            lines[end:end] = [''] + [f'{{{{资料 {i}}}}}' for i in miss] + ['']
        placed |= set(miss)
    out, stats = [], {'modules': 0, 'edits': 0}
    cat = library.catalog()
    for l in lines:
        m = MARK.match(l)
        if m and m.group(1) in cat:
            text, n = _module(m.group(1), edits.get(m.group(1), []))
            out.append(text)
            stats['modules'] += 1
            stats['edits'] += n
        elif not m:
            out.append(l)
    return '\n'.join(out), stats


def gaps(pr: Project) -> list[str]:
    """没有企业资料依据、由写作撰写的节。"""
    out = []
    picks = pr.read_json('out', 'picks.json', default={})
    for cid, secs in pr.read_json('out', 'sections.json', default={}).items():
        for s in secs:
            rec = picks.get(s['id'], {})
            if not rec.get('use') and not rec.get('refs') and rec.get('selection', {}).get('mode') != '留空':
                reason = rec.get('gap') or '无适用资料'
                out.append(f'{s["id"]} {s["title"]}：{reason}')
    return out
