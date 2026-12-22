"""目录、归章、写作和审查的出题与核对。"""
from __future__ import annotations

import re
import string
from collections import Counter

from . import credentials
from .project import Project, unit_line
from .wiki import rules as wiki_rules
from .steps import answer_line, task_doc, _ids, TYPES, FACT_FIELDS
from .written import STRICT_TAG, tag_errors

FORMS = ['模板', '正文', '原件', '报价']
ASSIGN_TYPES = {'评分', '商务技术', '资格', '其他'}
RESULTS = ['满足', '不满足', '待投标人提供', '线下办理']
PROJECT_BIDDER_FIELDS = ['日期', '投标总价']
BIDDER_FIELDS = ['投标人名称', '统一社会信用代码', '类型', '注册资本', '成立日期', '营业期限', '住所',
                 '经营范围', '通讯地址', '企业邮箱', '联系电话', '邮编', '传真', '网址', *credentials.BANK_FIELDS,
                 *sorted(credentials.PERSON_FIELDS), *PROJECT_BIDDER_FIELDS]
BIDDER_ALIASES = {
    '受邀单位名称': '投标人名称', '供应商名称': '投标人名称', '投标人全称': '投标人名称',
    '法定代表人姓名': '法定代表人', '被授权人姓名': '授权代表', '授权代表姓名': '授权代表',
    '手机': '授权代表手机', '邮箱': '授权代表邮箱', '投标日期': '日期',
    '地址': '通讯地址', '联系地址': '通讯地址', '注册地址': '住所', '单位性质': '类型', '经营期限': '营业期限',
    '被授权人': '授权代表', '受托人': '授权代表', '授权代表手机号': '授权代表手机',
    '法定代表人身份证号码': '法定代表人身份证号', '授权代表身份证号码': '授权代表身份证号',
    **{alias + field: role + field for field in ('性别', '年龄')
       for alias, role in (('被授权人', '授权代表'), ('委托代理人', '授权代表'), ('受托人', '授权代表'), ('法人', '法定代表人'))},
    '银行户名': '户名', '开户名称': '户名', '账户名称': '户名', '开户行': '开户银行',
    '账号': '银行账号', '银行帐号': '银行账号', '资质等级': '企业资质等级',
}
LIBRARY_FIELDS = set(BIDDER_FIELDS) - set(PROJECT_BIDDER_FIELDS)
PROJECT_BIDDER_PLACEHOLDERS = set(BIDDER_FIELDS) | BIDDER_ALIASES.keys()


def agent_field(key):
    return BIDDER_ALIASES.get(key, key).startswith(credentials.AGENT) or bool(credentials.AGENT_ROLE.match(key))


def from_library(key):
    return BIDDER_ALIASES.get(key, key) in LIBRARY_FIELDS

BIDDER_LINE = re.compile(r'^-\s*([^：:]+)[：:]\s*(.*)$')


def _ledger(pr: Project) -> list[dict]:
    return pr.read_json('out', 'ledger.json')


def _entry_line(e: dict) -> str:
    return f'{e["no"]} [{"/".join(e["types"])}] {e["summary"]}（{",".join(e["refs"][:4])}）'


def _format_units(pr: Project) -> str:
    labels = pr.read_json('out', 'labels.json')
    return '\n'.join(f'{u["id"]} {u["text"][:40]}' for u in pr.units() if '格式' in labels.get(u['id'], {}).get('types', []))


def _headings(pr: Project) -> str:
    return '\n'.join(f'{u["id"]} {"  " * (u["level"] or 0)}{u["text"][:50]}' for u in pr.units() if u.get('level') is not None)


def section_units(pr: Project, start: str, end: str | None = None) -> list[dict]:
    """给了起止编号就取这一段；只给起点时，取到下一个同级或更高级标题为止。"""
    units = pr.units()
    i = int(start[1:]) - 1
    if end and end > start:
        return units[i:min(int(end[1:]), i + 300)]
    if i < 0 or i >= len(units):
        return []
    lvl = units[i].get('level')
    out = [units[i]]
    for u in units[i + 1:]:
        if u.get('level') is not None and (lvl is None or u['level'] <= lvl):
            break
        out.append(u)
        if len(out) >= 200:
            break
    return out


# ---------------- 目录骨架 ----------------

def outline_tasks(pr: Project):
    facts = pr.read_json('out', 'facts.json')
    led = [e for e in _ledger(pr) if '格式' in e['types']]
    info = '\n'.join(f'- {k}：{facts.get(k, {}).get("value", "未找到")}' for k in ('项目名称', '响应文件组成', '分册要求', '包划分'))
    doc = task_doc(wiki_rules('bid-outline', 'outline', pr),
                   [('项目概况（节选）', info),
                    (f'格式要求条目（共 {len(led)} 条）', '\n'.join(_entry_line(e) for e in led)),
                    ('招标文件的标题清单（单元编号 + 标题）', _headings(pr)),
                    ('标为“格式”的原文单元（编号 + 开头文字，用来找格式模板的起止位置）', _format_units(pr))],
                   '册：册名 | 依据条目\n章：所属册名 | 章名 | 交付形态 | 依据条目 | 模板位置\n其他：不对应任何章的格式条目编号\n'
                   '交付形态只能是：模板、正文、原件、报价。模板位置写这个模板从哪个单元到哪个单元（起止编号），没有模板写“无”。\n'
                   '例：\n册：资信商务文件 | R026\n章：资信商务文件 | 磋商响应函 | 模板 | R028 | U0917-U0930\n章：资信商务文件 | 供应商情况介绍 | 正文 | R031 | 无\n其他：R047,R062')
    return [{'id': 'outline', 'items': [e['no'] for e in led], 'doc': doc}]


def outline_form_errors(pr: Project, chapters) -> list[str]:
    """多列表格需要逐格填写，单格的证明粘贴处仍可归为原件。"""
    errors = []
    for chapter in chapters:
        start, end = chapter.get('template'), chapter.get('template_end')
        if not start or chapter['form'] in ('模板', '报价'):
            continue
        for unit in section_units(pr, start, end):
            if unit['kind'] == 'row' and ' | ' in unit['text']:
                span = f'{start}-{end}' if end else start
                errors.append(f'章“{chapter["title"]}”的模板位置 {span} 含待填表格（如 {unit["id"]}），'
                              '交付形态必须写“模板”（报价表写“报价”）；随表要附的证明，归章时用“随表”。')
                break
    return errors


def outline_check(pr: Project, task: dict, text: str, *, include_origin=False):
    vols, other, cur = [], set(), None
    nos = {e['no'] for e in _ledger(pr)}

    def vol(name):
        v = next((x for x in vols if x['name'] == name), None)
        if v is None:
            v = {'name': name, 'refs': [], 'chapters': []}
            vols.append(v)
        return v

    for line in text.splitlines():
        line = line.strip().lstrip('-*').strip()
        head, _, rest = line.partition('：') if '：' in line[:4] else line.partition(':')
        head = head.strip()
        parts = ([x.strip().replace(r'\|', '|') for x in re.split(r'(?<!\\)\|', rest)]
                 if include_origin else [x.strip() for x in rest.split('|')])
        if head == '册' and parts[0]:
            cur = vol(parts[0])
            cur['refs'] += [r for r in re.findall(r'R\d{3,}', '|'.join(parts[1:])) if r in nos]
        elif head == '章':
            if len(parts) >= 3 and parts[2] in FORMS:      # 所属册 | 章名 | 形态 | 依据 | 模板位置
                v, title, form, rest_ = vol(parts[0]), parts[1], parts[2], parts[3:]
            elif len(parts) >= 2 and parts[1] in FORMS:    # 章名 | 形态 | 依据 | 模板位置（跟在册后面）
                v, title, form, rest_ = cur or vol('响应文件'), parts[0], parts[1], parts[2:]
            else:
                continue
            refs = [r for r in re.findall(r'R\d{3,}', rest_[0] if rest_ else '') if r in nos]
            span = re.findall(r'U\d{4,}', rest_[1] if len(rest_) > 1 else '')
            v['chapters'].append({'title': title, 'form': form, 'refs': refs,
                                  'template': span[0] if span else None,
                                  'template_end': span[1] if len(span) > 1 else None})
            if include_origin:
                origin = rest_[2] if len(rest_) > 2 else ''
                v['chapters'][-1].update(origin=None if origin in ('', '新章') else origin,
                                         new_chapter=origin == '新章')
        elif head == '其他':
            other |= set(re.findall(r'R\d{3,}', rest))
    vols = [v for v in vols if v['chapters']]
    chapters = [c for v in vols for c in v['chapters']]
    used = other | {r for v in vols for r in v['refs']} | {r for c in chapters for r in c['refs']}
    missing = [n for n in task['items'] if not vols or n not in used]
    missing.extend(outline_form_errors(pr, chapters))
    return {'volumes': vols, 'other': sorted(other)}, missing


def outline_retry(pr, task, missing):
    t = outline_tasks(pr)[0]
    nos = [m for m in missing if m.startswith('R')]
    errors = [m for m in missing if not m.startswith('R')]
    if nos:
        t['doc'] += ('\n\n# 上一轮漏掉的条目\n\n以下格式条目既没有放进任何册或章，也没有列在“其他”里，'
                     f'这次必须全部处理：{",".join(nos)}')
    if errors:
        t['doc'] += '\n\n# 上一轮的问题\n\n' + '\n'.join(f'- {error}' for error in errors)
    t['doc'] += '\n\n请输出完整的目录，包含全部册、章和其他条目。'
    return t


def outline_finalize(pr: Project, results: list):
    best = max(results, key=lambda r: sum(len(v['chapters']) for v in r['volumes']))
    for vi, v in enumerate(best['volumes'], 1):
        v['id'] = f'V{vi}'
        for ci, c in enumerate(v['chapters'], 1):
            c['id'] = f'V{vi}C{ci:02d}'
            c['entries'] = list(c['refs'])
    pr.write_json(best, 'out', 'outline.json')


# ---------------- 条目归章（闭集） ----------------

_PUNCTUATION = str.maketrans({ord(c) + 0xFEE0: c for c in string.punctuation})


def proof_parts(proof):
    """目录按条保存答卷的四栏。只在标题栏拆组，每组沿用同一用途和附票要求。"""
    return [dict(proof, title=t.strip()) for t in proof['title'].split('；')]


def proof_key(proof):
    # 只统一空白和宽标点，保留大小写、数字、字母宽度、词序和全部用词。
    title = ''.join(proof['title'].translate(_PUNCTUATION).split())
    return proof['purpose'], title, proof['invoice']


def _outline_list(ol) -> str:
    out = []
    for v in ol['volumes']:
        out.append(f'{v["id"]} 册：{v["name"]}')
        for c in v['chapters']:
            out.append(f'  {c["id"]} {c["title"]}（{c["form"]}）')
    return '\n'.join(out)


def _assign_doc(pr, ol, items):
    led = {e['no']: e for e in _ledger(pr)}
    um = pr.unit_map()
    templates = []
    for v in ol['volumes']:
        for c in v['chapters']:
            if c.get('template'):
                lines = section_units(pr, c['template'], c.get('template_end'))
                templates.append(c['id'] + ' ' + c['title'] + '\n' + '\n'.join(
                    f'{u["id"]} {u["text"].split("（表头：")[0].split("（承接：")[0]}' for u in lines))
            elif c['form'] == '原件':
                refs = dict.fromkeys(r for n in c['refs'] if n in led and '格式' in led[n]['types']
                                     for r in led[n]['refs'] if r in um)
                if refs:
                    templates.append(c['id'] + ' ' + c['title'] + '\n' + '\n'.join(
                        f'{r} {um[r]["text"]}' for r in refs))
    raw = dict.fromkeys(ref for no in items for ref in led[no]['refs'] if ref in um)
    context = [e['summary'] for no, e in led.items() if no not in items and '资格' in e['types']]
    return task_doc(wiki_rules('bid-assign', 'assign', pr),
                    [('投标人单位性质（只适用对应分支）', bidder_info(pr).get('类型') or '未确认'),
                     ('其他批次资格摘要（只核对相同要求与交件范围，不作答、不引用）', '\n'.join(context) or '无'),
                     ('响应文件目录（章编号 + 章名 + 交付形态）', _outline_list(ol)),
                     ('模板、随表附注与原件章格式依据', '\n'.join(templates) or '无'),
                     ('需要归章的条目', '\n'.join(_entry_line(led[no]) for no in items)),
                     ('本批要求原文', '\n'.join(ref + ' ' + um[ref]['text'] for ref in raw))],
                    '每个条目一行，只选一种写法。普通条目：R045: V2C03；新增正文：R046: 新增 V2 | 数据安全保障方案；不响应必须写一句理由：R047: 不响应 | 采购人评审规则。\n'
                    '完全相同的归处可写 R048: 同 R045。只能引用本批有有效答案的编号，不得跨批。\n'
                    '原件要求必须用以下专用格式，最后一栏只写“需发票”或“无发票”。用途写资格或评分。\n'
                    '以下章号仅示例，必须换成目录中形态相符的实际章号。同一随附证明的各个条目各写一行，使用相同的随表章号。\n'
                    '模板原位或随表附：R101: 随表 V1C03\n'
                    '仅标题栏可写多个独立组，组间用全角“；”，同组材料用“、”。每组写全，一个条目只答一行。\n'
                    '已有原件章或对应册补充章：R102: 证明 V1C04 | 资格 | 完整标题一；完整标题二 | 无发票\n'
                    '紧跟指定章新增原件章：R103: 新增原件 V2C03 | 评分 | 服务认证证明 | 无发票')


def assign_tasks(pr: Project):
    ol = pr.read_json('out', 'outline.json')
    led = [e['no'] for e in _ledger(pr) if set(e['types']) & ASSIGN_TYPES]
    return [{'id': f'a{b // 30 + 1:02d}', 'items': led[b:b+30], 'doc': _assign_doc(pr, ol, led[b:b+30])}
            for b in range(0, len(led), 30)]


def assign_check(pr: Project, task: dict, text: str):
    ol = pr.read_json('out', 'outline.json')
    cids = {c['id']: c['form'] for v in ol['volumes'] for c in v['chapters']}
    vids = {v['id'] for v in ol['volumes']}
    got, aliases = {}, {}
    seen, duplicates = set(), set()
    for line in text.splitlines():
        line = answer_line(line)
        m = re.match(r'^\s*[-*]?\s*(R\d{3,})\s*[:：]\s*(.+?)\s*$', line)
        if not m or m.group(1) not in task['items']:
            continue
        no, val = m[1], m[2].strip()
        if no in seen:
            duplicates.add(no)
            continue
        seen.add(no)
        if same := re.fullmatch(r'同\s*(R\d{3,})', val):
            aliases[no] = same[1]
            continue
        if skip := re.fullmatch(r'不响应\s*[|｜]\s*([^|｜]+)', val):
            if skip[1].strip():
                got[no] = dict(skip=True, reason=skip[1].strip())
            continue
        proof = re.fullmatch(r'(证明|新增原件)\s*(V\d+C\d+)\s*[|｜]\s*(资格|评分)\s*[|｜]\s*([^|｜]+?)\s*[|｜]\s*(需发票|无发票)', val)
        if proof:
            op, cid, purpose, title, invoice = proof.groups()
            requirement = dict(purpose=purpose, title=title, invoice=invoice == '需发票')
            parts = proof_parts(requirement)
            if not all(p['title'] for p in parts) or len({proof_key(p) for p in parts}) != len(parts):
                continue
            if cid in cids and (op == '新增原件' or cids[cid] in ('原件', '正文')):
                got[no] = dict(chapter=cid, after=op == '新增原件', proof=requirement)
            continue
        attach = re.fullmatch(r'随表\s*(V\d+C\d+)', val)
        if attach and cids.get(attach[1]) in ('模板', '报价'):
            got[m[1]] = dict(chapter=attach[1], attached=True)
            continue
        mm = re.match(r'^新增\s*(V\d+)\s*[|｜]\s*(.+)$', val)
        if mm and mm.group(1) in vids:
            got[m.group(1)] = {'new': mm.group(2).strip(), 'volume': mm.group(1)}
        elif val in cids:
            got[no] = {'chapter': val}
    # 先校验整批再解引用，前向引用与后向引用一致。环、跨批、缺答、重复答均进入原重问流程。
    for no in duplicates:
        got.pop(no, None)
        aliases.pop(no, None)
    for no, target in aliases.items():
        path = {no}
        while target in aliases and target not in path:
            path.add(target)
            target = aliases[target]
        if target in got:
            got[no] = got[target].copy()
    return got, [i for i in task['items'] if i not in got]


def assign_retry(pr, task, missing):
    ol = pr.read_json('out', 'outline.json')
    return {'items': missing, 'doc': _assign_doc(pr, ol, missing)}


def assign_finalize(pr: Project, results: list):
    ol = pr.read_json('out', 'outline.json')
    chap = {c['id']: c for v in ol['volumes'] for c in v['chapters']}
    vol = {v['id']: v for v in ol['volumes']}
    merged = {}
    for r in results:
        merged.update(r)
    new_by_name = {}
    insertions = {}
    located = {no for no, answer in merged.items() if answer.get('attached') or answer.get('proof') or answer.get('skip')}
    for c in chap.values():
        c['entries'] = [no for no in c['entries'] if no not in located]
    ol['other'] = [no for no in ol.get('other', []) if no not in located]
    for no, a in sorted(merged.items()):
        if 'chapter' in a:
            c = chap[a['chapter']]
            if a.get('after'):
                # 新增的仍是一章。台账只审一次，章内按每个标题独立选材。
                parts = proof_parts(a['proof'])
                title = '、'.join(p['title'] for p in parts)
                key = tuple(proof_key(p)[1] for p in parts)
                siblings = insertions.setdefault(c['id'], {})
                c = siblings.setdefault(key, {'title': title, 'form': '原件', 'entries': [], 'refs': [], 'template': None})
            if no not in c['entries']:
                c['entries'].append(no)
            if a.get('attached'):
                c.setdefault('attached', []).append(no)
            if a.get('proof'):
                c.setdefault('proofs', {})[no] = a['proof']
                c['form'] = '原件'
        elif 'new' in a:
            key = (a['volume'], a['new'])
            if key not in new_by_name:
                v = vol[a['volume']]
                c = {'id': f'{v["id"]}C{len(v["chapters"]) + 1:02d}', 'title': a['new'], 'form': '正文',
                     'refs': [], 'template': None, 'entries': []}
                v['chapters'].append(c)
                chap[c['id']] = c
                new_by_name[key] = c
            new_by_name[key]['entries'].append(no)
    for v in ol['volumes']:
        ordered = []
        for c in v['chapters']:
            ordered.append(c)
            ordered.extend(insertions.get(c['id'], {}).values())
        v['chapters'] = ordered
        for n, c in enumerate(ordered, 1):
            c['id'] = f'{v["id"]}C{n:02d}'
    ol['skip_reasons'] = {n: a['reason'] for n, a in merged.items() if a.get('skip')}
    ol['skipped'] = sorted(ol['skip_reasons'])
    from .interpret import apply_assignments
    apply_assignments(pr, ol)
    write_outline(pr, ol)


def write_outline(pr, ol):
    # ② 改判和原文人工指定都会改变归处，不能保留已撤销的不响应理由。
    if 'skip_reasons' in ol:
        skipped = set(ol.get('skipped', ())) - set(ol.get('audit', ())) - set(ol.get('review', ()))
        ol['skip_reasons'] = {n: why for n, why in ol['skip_reasons'].items() if n in skipped}
    pr.write_json(ol, 'out', 'outline.json')
    lines = ['# 响应文件目录', '']
    for v in ol['volumes']:
        lines.append(f'## {v["name"]}')
        for c in v['chapters']:
            lines.append(f'- {c["title"]}（{c["form"]}）：响应条目 {", ".join(c["entries"]) or "—"}'
                         + (f'；模板位置 {c["template"]}' if c.get('template') else ''))
        lines.append('')
    review = set(ol.get('review', ())) | set(ol.get('audit', ()))
    lines.append('不需要在响应文件里响应的条目')
    for no in ol.get('skipped', ()):
        if no not in review:
            lines.append(f'- {no} {ol.get("skip_reasons", {}).get(no, "")}')
    if review:
        lines.append(f'交给逐条审查的条目：{", ".join(sorted(review))}')
    pr.write_text('\n'.join(lines) + '\n', 'out', 'views', '11-响应文件目录.md')


def bidder_info(pr: Project) -> dict:
    return bidder_context(pr)[0]


def project_values(pr):
    from .binding import role_values
    from .lots import shared_answers
    overrides = shared_answers(pr)
    for key in pr.read_json('bidder-blanks.json', default=[]):
        overrides.pop(key, None)
    path = pr.p('bidder.md')
    if path.is_file():
        for line in path.read_text('utf-8').splitlines():
            m = BIDDER_LINE.match(line)
            if m and BIDDER_ALIASES.get(m[1].strip(), m[1].strip()) == '日期' and m[2].strip():
                overrides['日期'] = m[2].strip()
    overrides.update(role_values(pr, pr.read_json('out', 'fill.json', default={})))
    return {BIDDER_ALIASES.get(key, key): value for key, value in overrides.items()}


def bidder_context(pr: Project):
    from .library import library_lock
    from .written import word_only
    overrides = project_values(pr)
    with library_lock(read_only=True):
        out, chosen, warnings = credentials.project_profile(pr, bid_date=overrides.get('日期', ''))
    for key, value in overrides.items():
        if not from_library(key) and not word_only(key):
            out[BIDDER_ALIASES.get(key, key)] = value
    for alias, key in BIDDER_ALIASES.items():
        if key in out:
            out[alias] = out[key]
    if credentials.self_signed(pr):
        out = {k: v for k, v in out.items() if not agent_field(k)}
    return out, {'representative': chosen, 'warnings': warnings}


# ---------------- 写作 ----------------

KNOWN_TITLE = '已知信息（招标文件已给出的值照填；主体资料和投标日期按下列【占位】原样输出，合册时按已确认记录填入）'

def _known(pr: Project) -> str:
    facts = pr.read_json('out', 'facts.json')
    b = bidder_info(pr)
    lines = [f'- {k}：{facts[k]["value"]}' for k in FACT_FIELDS if k in facts and facts[k]['value'] != '未找到']
    lines += [f'- {k}：{v}' for k, v in b.items() if k not in PROJECT_BIDDER_PLACEHOLDERS]
    if credentials.self_signed(pr):
        lines.append('- ' + credentials.SELF_NOTE + '。保留授权委托书原格式，授权代表栏保留占位，不附代理人身份证。')
    lines += [f'- {k}：【{k}】' for k in BIDDER_FIELDS if k != '投标总价']
    return '\n'.join(lines)


def _qualifications(pr):
    from .binding import own_catalog
    check = credentials.check_date(pr)
    for mid, item in own_catalog(pr).items():
        if item['kind'] == '资质' and not check.expired(item['info']['expires']):
            yield mid, item


def template_facts(pr):
    return '\n'.join(f'{mid} {item["title"]} · {item["line"]}' for mid, item in _qualifications(pr)) or '无'


def _template_line(unit):
    if 'boxes' in unit:
        return '{{框组 ' + unit['id'] + '}} | ' + ' | '.join(unit['boxes'])
    return unit['text']


def _fill_notes(pr: Project, c: dict, led: dict, um: dict) -> str:
    """招标文件别处写的、关于这类表格怎么填写的说明（如偏离表“全部满足即可”）。
    按章名的末尾几个字（表格的类名，如“偏离表”“授权书”）去找格式类条目，不按固定词。"""
    name = re.sub(r'[《》“”\s（）()]', '', c['title'])
    key = name[-3:] if len(name) >= 3 else name
    if not key:
        return ''
    own = set(c['entries'])
    hits = [e for e in led.values() if '格式' in e['types'] and e['no'] not in own
            and (key in e['summary'] or any(key in um[r]['text'] for r in e['refs']))]
    return '\n'.join(f'{_entry_line(e)}\n    原文：{" ".join(um[r]["text"] for r in e["refs"])[:300]}' for e in hits[:15])


def _write_template(pr, c):
    tpl = section_units(pr, c['template'], c.get('template_end')) if c.get('template') else []
    if tpl:
        return tpl
    led = {e['no']: e for e in _ledger(pr)}
    um = pr.unit_map()
    return [um[r] for n in c['entries'] if n in led for r in led[n]['refs']]


def write_tasks(pr: Project):
    from .compose import BODY_FORMAT, plan_sections, writing_plan
    ol = pr.read_json('out', 'outline.json')
    led = {e['no']: e for e in _ledger(pr)}
    um = pr.unit_map()
    records = template_facts(pr)
    tasks = []
    for v in ol['volumes']:
        for c in v['chapters']:
            if c['form'] == '原件':
                continue
            items = [n for n in c['entries'] if n in led]
            planned = []
            sections = [(KNOWN_TITLE, _known(pr)),
                        ('本章在目录中的位置', f'{v["name"]} / {c["title"]}（{c["form"]}）')]
            if c['form'] in ('模板', '报价'):
                tpl = _write_template(pr, c)
                sections.append(('本主体已确认的资质记录（已排除过期，不代表已附）', records))
                sections.append(('招标文件给出的模板原文', '\n'.join(map(_template_line, tpl))))
                attached = [n for n in c.get('attached', []) if n in c['entries']]
                if attached:
                    sections.append(('在对应格或紧跟对应表后写【此处插入原件：…】的条目', '、'.join(attached)))
                notes = _fill_notes(pr, c, led, um)
                if notes:
                    sections.append(('招标文件里关于这类表格怎么填写的说明（填写前先看）', notes))
                rules = wiki_rules('bid-template', 'write-template', pr)
                fmt = ('输出填好的模板全文（Markdown）。表格用 Markdown 表格。不要输出解释。\n'
                       '表内原件占位只填在模板原有的占位格或粘贴格。原格粘贴说明逐字保留，占位紧跟说明。'
                       '本次项目全称和编号只写 {{本项目名称}}、{{本项目编号}}，程序按已知信息展开。'
                       '填写已有资质名称只引用清单内的 {{资质 Q编号}}，无对应记录写独立占位。'
                       '仅在要求随表附时，在表后每份原件独占一行，直接写占位，不加列表符号。\n'
                       '在响应了条目的填写处或表格行末尾标注条目编号，例如 [R105]。只按模板填写，不在模板之外另加章节或段落。')
                if any('boxes' in u for u in tpl):
                    fmt += ('\n每个 {{框组 单元编号}} 原位保留一行，按框顺序用竖线分隔各格内容。'
                            '需贴原件的格只填一个原件占位，非粘贴格按原要求填文字或占位，可紧随条目标记。不要重复框标签，不自行画表。'
                            '示例：{{框组 U0123}} | 【此处插入原件：第一格要求】 | 【此处插入原件：第二格要求】')
            else:
                plan, items = writing_plan(pr, c['id'], items)
                if items is None:
                    continue
                planned = plan_sections(plan, led, _entry_line)
                rules = wiki_rules('bid-write', 'write-body', pr)
                fmt = BODY_FORMAT
            if planned:
                sections += planned
            else:
                entries = '\n'.join(f'{_entry_line(led[n])}\n    原文：{" ".join(um[r]["text"] for r in led[n]["refs"])[:300]}' for n in items)
                sections.append((f'本章需要响应的条目（共 {len(c["entries"])} 条）', entries or '（无指定条目，按章名和项目需求编写）'))
            # 模板章只按模板填写，不要求每个条目都有位置；正文章的每个条目都要标注
            fmt += '\n条目编号只写成 [R123]，多个编号逐个写成 [R123][R124]。使用半角方括号，括号内不加空格。'
            tasks.append({'id': c['id'], 'items': items if c['form'] == '正文' else [],
                          'doc': task_doc(rules, sections, fmt), 'chapter': c['id']})
    return tasks


def _response_text(text):
    """只排除独立的内部审核附录。"""
    lines = []
    excluded = 0
    for line in text.splitlines():
        heading = re.match(r'^(#{1,9})\s+(.+)', line)
        if heading:
            level, title = len(heading[1]), heading[2].strip('* ')
            if excluded and level <= excluded:
                excluded = 0
            if not excluded and re.search(
                    r'^(?:[一二三四五六七八九十\d]+[、.．]\s*)?(?:本次原件清单补充说明|本轮补充说明|'
                    r'待补事项[（(]供合册前确认)', title):
                excluded = level
        if not excluded:
            lines.append(line)
    return '\n'.join(lines).strip()


def _rejected_cells(pr, cid, body):
    from .fill_tables import original_cell_errors
    from .review import chapters
    if '【此处插入原件：' not in body or '|' not in body:
        return []
    c = chapters(pr)[cid]
    if c['form'] not in ('模板', '报价'):
        return []
    return original_cell_errors(_write_template(pr, c), body)


def _split_cells(text):
    return re.split(r'(?<!\\)\|', text)


def _box_lines(lines, boxes):
    """回写时框组已展开为表格，先还原成框组行，与初次写作按同一规则核对。"""
    from .written import TABLE_SEPARATOR
    waiting = {key: labels for key, labels in boxes.items() if not any('{{框组 ' + key + '}}' in line for line in lines)}
    i = 0
    while i < len(lines):
        row = [s.strip().replace(r'\|', '|') for s in _split_cells(lines[i].strip())][1:-1]
        key = next((key for key, labels in waiting.items() if labels == row), None)
        if key and i + 2 < len(lines) and TABLE_SEPARATOR.fullmatch(lines[i + 1]):
            del waiting[key]
            yield '{{框组 ' + key + '}} | ' + lines[i + 2].strip().removeprefix('|').removesuffix('|')
            i += 3
        else:
            yield lines[i]
            i += 1


def _template_response(pr, chapter, body, errors):
    from .written import LEDGER_TAG, original_markers
    units = _write_template(pr, chapter)
    boxes = {u['id']: u['boxes'] for u in units if 'boxes' in u}
    facts = pr.read_json('out', 'facts.json', default={})
    values = {'本' + k: facts[k]['value'] for k in ('项目名称', '项目编号')
              if k in facts and facts[k]['value'] not in ('', '未找到')}
    if re.search(r'\{\{\s*资质', body):
        values.update({'资质' + mid: item['title'] for mid, item in _qualifications(pr)})

    def replace(match):
        key = re.sub(r'^资质\s+(?=Q\d+$)', '资质', match[1].strip())
        if key in values:
            return values[key].replace('|', r'\|')
        errors.append(f'未找到已确认的字段引用 {match[0]}，请保留对应占位。')
        return '【待核对字段】'

    output = []
    seen = []
    for line in _box_lines(body.splitlines(), boxes):
        match = re.fullmatch(r'\s*\{\{框组\s+(U\d+)\}\}\s*\|(.+)', line)
        if not match:
            output.append(re.sub(r'\{\{([^{}]+)\}\}', replace, line))
            continue
        key = match[1]
        labels = boxes.get(key, [])
        cells = [re.sub(r'\{\{([^{}]+)\}\}', replace, s.strip()) for s in _split_cells(match[2])]
        clean = [LEDGER_TAG.sub('', cell).strip() for cell in cells]
        if (len(cells) != len(labels) or key in seen
                or any(not cell or original_markers(cell) not in ([], [cell]) for cell in clean)):
            errors.append(f'{key} 框组必须按原顺序写 {len(labels)} 格，粘贴格只填一个原件占位。')
            continue
        seen.append(key)
        output.extend(['', '| ' + ' | '.join(s.replace('|', r'\|') for s in labels) + ' |',
                       '|' + '---|' * len(labels), '| ' + ' | '.join(cells) + ' |', ''])
    if seen != list(boxes):
        errors.append('请按模板位置逐行写框组：' + '、'.join(boxes))
    return '\n'.join(output)


def write_check(pr: Project, task: dict, text: str):
    from .review import chapters
    from .compose import edit_errors
    body = _response_text(text.strip())
    cid = task['chapter']
    errors = tag_errors(body)
    chapter = chapters(pr).get(cid)
    if chapter and chapter['form'] in ('模板', '报价'):
        body = _template_response(pr, chapter, body, errors)
    elif chapter and chapter['form'] == '正文':
        errors.extend(edit_errors(pr, cid, body))
    errors.extend(f'第{line}行（第{table}表第{row}行第{col}列）'
                  '新增原件占位，没有对应的模板原占位或原格粘贴说明。'
                  for line, table, row, col in _rejected_cells(pr, cid, body))
    if errors:
        return {cid: body}, errors
    if len(body) < 20:
        return {cid: body}, ['正文为空']
    tagged = set(STRICT_TAG.findall(body))
    return {cid: body}, [n for n in task['items'] if n not in tagged]


def write_retry(pr, task, missing):
    """整章重写，指出格式错误或漏标条目。"""
    t = next(t for t in write_tasks(pr) if t['chapter'] == task['chapter'])
    if missing == ['正文为空']:
        return t
    if not all(re.fullmatch(r'R\d{3,}', row) for row in missing):
        t['doc'] += '\n\n# 上一轮格式未通过核对\n\n' + '\n'.join(missing) + '\n请修正以上错误，重新输出本章全文。'
        if not t['items']:
            t['doc'] += '按模板逐格填写。保留原有粘贴格，不要把误加的占位挪到表外。'
    else:
        led = {e['no']: e for e in _ledger(pr)}
        t['doc'] += ('\n\n# 上一轮漏掉的条目\n\n上一轮的正文没有响应下面这些条目。请重新输出本章全文，把它们写进对应的节里并标注编号：\n'
                     + '\n'.join(_entry_line(led[n]) for n in missing if n in led))
    return t


def write_finalize(pr: Project, results: list):
    """chapters_raw.json 是写作稿（含资料标记和修改清单）；chapters.json 是放入资料原文后的正文。"""
    from .compose import expand
    from .fill_tables import REJECTED_CELLS
    raw = {}
    for r in results:          # 按任务编号排序，重写稿（-r2、-r3）排在后面，覆盖前一稿
        for cid, body in r.items():
            if len(body.strip()) >= 20 or cid not in raw or _rejected_cells(pr, cid, body):
                raw[cid] = body
    # 整章留空不发写作题，仍须生成章节供核对和合册。
    from .pick import decision
    picks = pr.read_json('out', 'picks.json', default={})
    for cid, sections in pr.read_json('out', 'sections.json', default={}).items():
        if sections and all(decision(picks.get(s['id'], {})).get('mode') == '留空' for s in sections):
            raw[cid] = ''
    pr.write_json(raw, 'out', 'chapters_raw.json')
    out, log, rejected = {}, [], {}
    for cid, body in raw.items():
        out[cid], st = expand(pr, cid, body)
        # 只按最终稿记录表格坐标，表外段落补填不会改变表内行列。
        if errors := _rejected_cells(pr, cid, out[cid]):
            rejected[cid] = [[table, row, col] for _, table, row, col in errors]
        if st['modules']:
            log.append(f'{cid} 放入资料 {st["modules"]} 份，按修改清单改 {st["edits"]} 处')
    pr.write_json(rejected, *REJECTED_CELLS)
    pr.write_json(out, 'out', 'chapters.json')
    pr.log('compose', step='write', detail=log)


# ---------------- 审查 ----------------

def _table_sources(scoped):
    for chapter in scoped.values():
        for table in chapter.tables:
            if table['kind'] not in ('person', 'case'):
                continue
            records = []
            for row in table['rows']:
                for cell in row['cells']:
                    for slot in cell['slots']:
                        place = slot['placement']
                        if place and not place['paused'] and slot['value']:
                            records.append(f'行{row["number"]} {place["title"]}')
            yield f'{table["id"]} {table["label"]} · ' + ('、'.join(dict.fromkeys(records)) or '无有效绑定')

def _review_templates(pr, chapters):
    """按目录模板定位招标原文章节。整段保留相邻模板之间未单独建章的单元。"""
    units = pr.unit_map()
    sections = set()
    for c in chapters:
        start = c.get('template')
        if start not in units:
            continue
        first = units[start]['chapter']
        last = units.get(c.get('template_end'), units[start])['chapter']
        sections.update(range(first, max(first, last) + 1))
    return '\n'.join(f'{u["id"]} {u["text"]}' for u in units.values() if u['chapter'] in sections)


def review_tasks(pr: Project, selected=None):
    from . import review
    from .assemble import _clean
    from .fill_tables import chapter_fills
    from .pick import proof_summary, review_originals
    from .written import known_brackets, word_only

    ol = pr.read_json('out', 'outline.json')
    led = {e['no']: e for e in _ledger(pr)}
    bodies = pr.read_json('out', 'chapters.json')
    rules = wiki_rules('bid-review', 'review', pr)
    values = bidder_info(pr)
    blanks = set(pr.read_json('out', 'blanks.json', default=[]))
    scoped = chapter_fills(pr, bodies, values, blanks, known_brackets(pr))
    attached = list(review_originals(pr, ol, led, scoped))
    chapters = [c for v in ol['volumes'] for c in v['chapters']]
    directory = '\n'.join(f'{c["id"]} {c["title"]}（{c["form"]}）'
                          + (' 有正文' if bodies.get(c['id']) else '') for c in chapters)
    templates = _review_templates(pr, chapters)
    tables = '\n'.join(_table_sources(scoped))

    personal = credentials.self_signed(pr)

    def book(items):
        locations = []
        for no in items:
            ids = [c['id'] for c in chapters if no in c['entries']]
            if ids:
                locations.append(no + ' → ' + '、'.join(ids))
        signing = [('项目签署方式', credentials.SELF_NOTE + '。授权代表栏有意留空，不要求授权代表身份证。')] if personal else []
        return [*signing, ('响应文件目录和交付形态', directory), ('本题条目承接位置', '\n'.join(locations) or '全书核对'),
                ('招标格式原文（据此核对适用范围，不能据此认定已响应）', templates or '无')]
    tasks = []
    for v in ol['volumes']:
        for c in v['chapters']:
            items = ([n for n in c['entries'] if n in led] if selected is None else
                     [n for n, cid in selected.items() if cid == c['id'] and n in led])
            if not items:
                continue
            body = bodies.get(c['id'])
            got = []
            if body:
                body = _clean(scoped[c['id']], keep_tags=True)
            else:
                got = list(proof_summary(pr, c['id'], items)) if c['form'] == '原件' else []
                body = ('同一条目核对全部要求组后只给一个结论。组名仅表示要求，以实际附入的材料为准。材料本身的真伪和盖章由投标人负责。\n'
                        + '\n'.join(got) if got
                        else f'（本章为“{c["form"]}”，资料库里没有对应材料，需投标人提供：{c["title"]}）')
            if personal and c['form'] == '原件' and credentials.agent_id_only(c['title']):
                body = credentials.SELF_NOTE
            if selected is not None:
                added = '\n'.join(title for title, _ in review.additions(pr, c['id'], for_prompt=True))
                if added:
                    body = '\n'.join(filter(None, (body if bodies.get(c['id']) or got else '', '审查后补入：' + added)))
            sections = [*book(items), ('投标人单位性质（核对适用条件）', values.get('类型') or '未确认'),
                        (f'响应文件章节：{c["title"]}', body)]
            if c['id'] in scoped:
                local = [line for cid, _, line in attached if cid == c['id']]
                if scoped[c['id']].originals:
                    sections.append(('本章实件逐项清单（姓名、证件与页次以此为准）', '\n'.join(local) or '无'))
                if tables and any(t['kind'] in ('case', 'person') for t in scoped[c['id']].tables):
                    sections.append(('全书表内绑定（不代表已附原件）', tables))
            if c['form'] == '原件' or (c['id'] in scoped and scoped[c['id']].originals):
                # 定向复审只展示命中的要求组，同章其余组也要提供实件，但不引入题外条目。
                other = [line for cid, nos, line in attached
                         if cid != c['id'] or (nos is not None and nos.isdisjoint(items))]
                if other:
                    sections.append(('全书其他位置已附入的资料',
                                     '本组或本位置为空不代表全书未附。逐项核对其他位置的实件能否覆盖要求，'
                                     '在理由中写明相关资料编号、位置、已附和仍缺的部分。重复位置不重复计件。\n'
                                     + '\n'.join(other)))
            sections.append(('需要核对的条目', '\n'.join(_entry_line(led[n]) for n in items)))
            tasks.append({'id': c['id'], 'items': items, 'doc': task_doc(
                rules, sections,
                '每个条目一行：\n条目编号: 结论 | 理由或证据位置\n结论只能是：' + '、'.join(RESULTS) + '\n'
                '例：\nR105: 满足 | 第二节第一段写明按季度更新\nR106: 待投标人提供 | 项目负责人姓名仍是占位\n'
                'R107: 不满足 | 未写明故障响应时间\nR108: 线下办理 | 须在平台加密上传')})
    # 废标条款和人工指定由审查核对的条目对照整份目录。
    from .outline import review_entries
    audit = review_entries(ol)
    provided = '\n'.join(f'- {key}：{value}' for key, value in values.items()
                         if key not in blanks and not word_only(key))
    summary = provided or '（暂无已补填的信息）'
    fb = [e for e in led.values() if '废标' in e['types'] or e['no'] in audit]
    if selected is not None:
        fb = [e for e in fb if e['no'] in selected and not selected[e['no']]]
    for b in range(0, len(fb), 25):
        items = fb[b:b + 25]
        tasks.append({'id': f'fb{b // 25 + 1}', 'items': [e['no'] for e in items], 'doc': task_doc(
            rules, [*book([e['no'] for e in items]), ('已知投标人信息', summary), ('保留占位的信息', '、'.join(sorted(blanks)) or '（无手动留空）'),
                    ('需要核对的废标条款及人工指定条目' if audit else '需要核对的废标条款',
                     '\n'.join(_entry_line(e) for e in items))],
            '每个条目一行：条目编号: 结论 | 理由\n结论只能是：' + '、'.join(RESULTS) + '。\n'
            '按招标格式原文排除明确不适用的部分。适用部分在目录里有对应安排、且不依赖投标人尚未填写的信息，判“满足”；目录里缺少应有的章节，判“不满足”；'
            '只差投标人信息、原件或签字盖章，判“待投标人提供”；递交、加密上传、保证金、报价修正等程序动作，判“线下办理”。')})
    return tasks


def review_check(pr: Project, task: dict, text: str):
    got = {}
    seen = set()
    for line in text.splitlines():
        line = answer_line(line)
        m = re.fullmatch(r'\s*[-*]?\s*(R\d{3,})\s*[:：]\s*(' + '|'.join(RESULTS) + r')\s*[|｜]\s*(\S.*)', line)
        if m and m.group(1) in task['items']:
            if m[1] in seen:
                got.pop(m[1], None)
                continue
            seen.add(m[1])
            got[m[1]] = {'result': m[2], 'reason': m[3].strip(), 'where': task['id'].split('-r', 1)[0]}
    return got, [i for i in task['items'] if i not in got]


def review_retry(pr, task, missing):
    t = next(t for t in review_tasks(pr) if t['id'] == task['id'].split('-r')[0])
    t['items'] = missing
    t['doc'] += f'\n\n# 上轮缺答、重复或未写理由的条目\n\n{",".join(missing)}（只需回答这些，每条一个结论及理由）'
    return t


def review_finalize(pr: Project, results: list):
    merged = {}
    for r in results:
        merged.update(r)
    write_review(pr, merged)


def write_review(pr: Project, merged: dict):
    from .review import MANUAL
    pr.write_json(merged, 'out', 'review.json')
    led = {e['no']: e for e in _ledger(pr)}
    order = {k: i for i, k in enumerate([MANUAL, '不满足', '待投标人提供', '线下办理', '满足'])}
    rows = sorted(merged.items(), key=lambda kv: (order[kv[1]['result']], kv[0]))
    counts = Counter(v['result'] for _, v in rows)
    cnt = '，'.join(f'{k} {counts[k]} 条' for k in order if k != MANUAL or counts[k])
    lines = ['# 审查结果', '', cnt + '。', '',
             '| 条目 | 类型 | 要求 | 结论 | 理由 | 核对位置 |', '|---|---|---|---|---|---|']
    for no, v in rows:
        e = led[no]
        lines.append(f'| {no} | {"/".join(e["types"])} | {e["summary"].replace("|", "｜")} | {v["result"]} | {v["reason"].replace("|", "｜")} | {v["where"]} |')
    pr.write_text('\n'.join(lines) + '\n', 'out', 'views', '12-审查结果.md')
