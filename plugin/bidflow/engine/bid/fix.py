"""写作之后的两轮修正：占位核对（招标文件已给出的值替换进正文）、不满足的章回写一次并复审。"""
from __future__ import annotations

import re

from . import credentials, finance_fill, placement, recognition, review as handling
from .project import Project
from .written import original_markers, placeholders
from .wiki import rules as wiki_rules
from .steps import task_doc
from .compose import has_draft_marks, plan_sections, writing_plan
from .fill_tables import ChapterFill, replace_prose
from .build import (agent_field, BIDDER_FIELDS, PROJECT_BIDDER_PLACEHOLDERS, bidder_info, KNOWN_TITLE, _known, _ledger, _entry_line, section_units,
                    review_tasks, review_check, write_check, write_review)

def _chapters(pr: Project):
    for v in pr.read_json('out', 'outline.json')['volumes']:
        for c in v['chapters']:
            yield v, c


def _entries_text(pr: Project, nos: list[str], led: dict, um: dict) -> str:
    return '\n'.join(f'{_entry_line(led[n])}\n    原文：{" ".join(um[r]["text"] for r in led[n]["refs"])[:300]}'
                     for n in nos if n in led)


def _template(pr: Project, c: dict) -> list[dict]:
    if c['form'] in ('模板', '报价') and c.get('template'):
        return section_units(pr, c['template'], c.get('template_end'))
    return []


# ---------------- 占位核对 ----------------

def _holes(body: str, known: set) -> list[str]:
    skip = set(BIDDER_FIELDS) | known | PROJECT_BIDDER_PLACEHOLDERS
    chapter = ChapterFill('', body, known=skip)
    fields = dict.fromkeys(slot.field for slots in chapter.slots.values() for slot in slots
                           if not slot.word and not slot.auto and slot.key == slot.field and len(slot.field) <= 30)
    names = recognition.rules('财务')['bid_names'] if fields else {}
    return [f for f in fields if not finance_fill.metric_name(recognition.norm(f).replace('*', ''), names)[0]]


def holes_tasks(pr: Project):
    bodies = pr.read_json('out', 'chapters.json')
    led = {e['no']: e for e in _ledger(pr)}
    um = pr.unit_map()
    rules = wiki_rules('bid-holes', 'holes', pr)
    tasks = []
    personal = credentials.self_signed(pr)
    for v, c in _chapters(pr):
        body = bodies.get(c['id'], '')
        holes = _holes(body, set(bidder_info(pr)))
        if personal:
            holes = [key for key in holes if not agent_field(key)]
        if not holes:
            continue
        ctx = []
        for h in holes:
            lines = [l.strip()[:150] for l in body.splitlines() if f'【{h}】' in l][:2]
            ctx.append(f'【{h}】\n' + '\n'.join(f'    所在句：{l}' for l in lines))
        tpl = _template(pr, c)
        sections = [(KNOWN_TITLE, _known(pr)),
                    (f'本章：{v["name"]} / {c["title"]}', ''),
                    ('本章响应的条目及招标文件原文', _entries_text(pr, c['entries'], led, um) or '（无）')]
        if tpl:
            sections.append(('本章模板原文（带单元编号）', '\n'.join(f'{u["id"]} {u["text"]}' for u in tpl)))
        sections.append((f'需要判断的占位（共 {len(holes)} 个）', '\n'.join(ctx)))
        tasks.append({'id': c['id'], 'chapter': c['id'], 'items': holes, 'doc': task_doc(
            rules, sections,
            '每个占位一行，按顺序，不要遗漏：\n【占位名称】: 投标人\n【占位名称】: 替换值 | 依据单元编号\n'
            '例：\n【项目经理姓名】: 投标人\n【交付天数】: 30 | U0456')})
    original = placement.task(pr, bodies, rules)
    if original:
        tasks.append(original)
    return tasks


def holes_check(pr: Project, task: dict, text: str):
    if task['chapter'] == placement.TASK:
        return placement.check(task, text)
    um = pr.unit_map()
    got = {}
    for line in text.splitlines():
        line = line.strip().lstrip('-* ').strip()
        field = next(placeholders(line), None)
        if not field or field[0] or field[2] not in task['items']:
            continue
        name = field[2]
        answer = line[field[1]:].strip()
        if not answer.startswith((':', '：')) or not answer[1:].strip():
            continue
        val, _, ref = answer[1:].replace('｜', '|').partition('|')
        val = val.strip()
        refs = [r for r in re.findall(r'U\d{4,}', ref) if r in um]
        if val == '投标人' or not refs or not val or '【' in val:
            got[name] = None
        else:
            got[name] = {'value': val, 'refs': refs}
    return {task['chapter']: got}, [h for h in task['items'] if h not in got]


def holes_retry(pr, task, missing):
    t = next(t for t in holes_tasks(pr) if t['chapter'] == task['chapter'])
    t['items'] = missing
    t['doc'] += f'\n\n# 上一轮没有回答的占位\n\n{"、".join("【" + h + "】" for h in missing)}（只需回答这些）'
    return t


def holes_finalize(pr: Project, results: list):
    bodies = pr.read_json('out', 'chapters.json')
    values = bidder_info(pr)
    blanks = set(pr.read_json('out', 'blanks.json', default=[]))
    merged = {}
    for r in results:
        for cid, got in r.items():
            merged.setdefault(cid, {}).update(got)
    lines = ['# 占位核对', '', '写作后留下的【占位】中，招标文件已给出值的，已按原文替换：', '',
             '| 章 | 占位 | 替换为 | 依据 |', '|---|---|---|---|']
    replacements = {}
    for cid, got in merged.items():
        if cid not in bodies:
            continue
        allowed = set(_holes(bodies[cid], set(values)))
        applied = {}
        for h, v in got.items():
            if v and h in allowed and h not in blanks:
                applied[h] = v['value']
                lines.append(f'| {cid} | {h} | {v["value"]} | {",".join(v["refs"])} |')
        if applied:
            bodies[cid] = replace_prose(bodies[cid], applied)
            replacements[cid] = applied
    pr.write_json(bodies, 'out', 'chapters.json')
    pr.write_json(replacements, 'out', 'holes.json')
    if placement.TASK in merged:
        placement.finalize(pr, bodies, merged[placement.TASK])
    pr.write_text('\n'.join(lines) + '\n', 'out', 'views', '14-占位核对.md')


# ---------------- 不满足回写 ----------------

def rewrite_tasks(pr: Project):
    review = handling.failures(pr)
    selected = handling.selected(pr)
    bodies = pr.read_json('out', 'chapters.json')
    led = {e['no']: e for e in _ledger(pr)}
    um = pr.unit_map()
    tasks = []
    for v, c in _chapters(pr):
        bad = [n for n, cid in selected.items() if cid == c['id'] and n in led]
        if bad and c['form'] == '正文':
            plan, bad = writing_plan(pr, c['id'], bad)
        if not bad or c['form'] == '原件' or c['id'] not in bodies:
            continue
        problems = '\n'.join(f'{_entry_line(led[n])}\n    审查意见：{review[n]["reason"]}\n'
                             f'    原文：{" ".join(um[r]["text"] for r in led[n]["refs"])[:300]}' for n in bad if n in led)
        tpl = _template(pr, c)
        sections = [(KNOWN_TITLE, _known(pr)),
                    ('本章在目录中的位置', f'{v["name"]} / {c["title"]}（{c["form"]}）')]
        added = handling.additions(pr, c['id'], for_prompt=True)
        if added:
            sections.append(('本轮已补资料', '\n'.join(title for title, _ in added)))
        rules = wiki_rules('bid-template', 'write-template', pr) if tpl else wiki_rules('bid-write', 'write-body', pr)
        if tpl:
            sections.append(('招标文件给出的模板原文', '\n'.join(u['text'] for u in tpl)))
        raw = pr.read_json('out', 'chapters_raw.json', default={}).get(c['id']) if c['form'] == '正文' else None
        if raw:
            sections += plan_sections(plan, {n: led[n] for n in bad}, _entry_line)
        sections += [('本章现在的写作稿' if raw else '本章现在的内容', raw or bodies[c['id']]),
                     (f'审查判为不满足的条目（共 {len(bad)} 条）', problems)]
        fmt = ('输出修改后的本章写作稿全文，格式和现在的写作稿相同：保留 {{资料 Mxx}} 标记和最后的“## 修改清单”，不要抄写资料原文。\n'
               if raw else '输出修改后的本章全文（Markdown），不要写本章标题本身，不要输出解释。\n')
        tail = ('只改审查指出的问题，已经满足的内容保持不变；保留原标记，回写条目逐个标注编号，例如 [R105]。' if not tpl else
                '只在模板的填写位置上改，不在模板之外另加章节或段落；模板里没有位置的问题不在本章处理。')
        tasks.append({'id': c['id'], 'chapter': c['id'], 'items': bad if not tpl else [],
                      'doc': task_doc(rules, sections, fmt + tail + '原件占位及其次序、报价表、金额、税率和报价占位一律保留原样。')})
    return tasks


def rewrite_check(pr, task, text):
    from .written_pages import _original_price_tables, _protected_fields
    result, missing = write_check(pr, task, text)
    cid = task['chapter']
    chapter = handling.chapters(pr)[cid]
    before = pr.read_json('out', 'chapters.json').get(cid, '')
    if chapter['form'] == '正文':
        raw = pr.read_json('out', 'chapters_raw.json', default={}).get(cid)
        before = raw or before
        if not raw and has_draft_marks(text):
            missing.append('本章已放入资料原文，请直接输出正文，不写资料标记和修改清单。')
    if original_markers(before) != original_markers(text):
        missing.append('请原样保留全部原件占位和顺序。')
    if _protected_fields(before) != _protected_fields(text) or (chapter['form'] == '报价'
            and _original_price_tables(before) != _original_price_tables(text)):
        missing.append('请保留原报价表、金额和税率占位。')
    return ({} if missing else result), missing


def rewrite_retry(pr, task, missing):
    t = next(t for t in rewrite_tasks(pr) if t['chapter'] == task['chapter'])
    t['doc'] += f'\n\n# 上一轮未通过核对的内容\n\n{",".join(missing)}（重新输出完整内容）'
    return t


def rewrite_finalize(pr: Project, results: list):
    from .compose import expand
    from .written_pages import _update_checks
    bodies = pr.read_json('out', 'chapters.json')
    before = dict(bodies)
    raws = pr.read_json('out', 'chapters_raw.json', default={})
    holes = pr.read_json('out', 'holes.json', default={})
    done = []
    for r in results:
        for cid, body in r.items():
            if cid not in bodies or len(body) < 20:
                continue
            if cid in raws and pr.read_json('out', 'sections.json', default={}).get(cid):
                raws[cid] = body
                body, _ = expand(pr, cid, body)
                body = replace_prose(body, holes.get(cid, {}))
            bodies[cid] = body
            done.append(cid)
    pr.write_json(raws, 'out', 'chapters_raw.json')
    pr.write_json(bodies, 'out', 'chapters.json')
    for cid in dict.fromkeys(done):
        _update_checks(pr, cid, before.get(cid, ''), bodies[cid])
    pr.write_json(sorted(set(done)), 'out', 'rewritten.json')


def rereview_tasks(pr: Project):
    done = set(pr.read_json('out', 'rewritten.json', default=[]))
    # 只补原件的组不回写。新提交的实际材料直接送复审。
    provided = {no for g in handling.groups(pr) if (g['action'] or {}).get('provided') for no in g['items']}
    selected = {no: cid for no, cid in handling.selected(pr).items()
                if cid in done or cid is None or no in provided}
    return review_tasks(pr, selected) if selected else []


def rereview_retry(pr, task, missing):
    t = next(t for t in rereview_tasks(pr) if t['id'] == task['id'].split('-r')[0])
    t['items'] = missing
    t['doc'] += f'\n\n# 上一轮没有给出结论的条目\n\n{",".join(missing)}（只需回答这些）'
    return t


def rereview_finalize(pr: Project, results: list):
    merged = pr.read_json('out', 'review.json')
    for r in results:
        merged.update(r)
    write_review(pr, merged)
