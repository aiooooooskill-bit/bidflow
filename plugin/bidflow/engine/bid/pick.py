"""资料选用：按节选资料（参考 bidv4）。程序按节推荐候选，模型逐个判断适用性；没有适用资料的节登记缺口。
正文章的每一节从方案模块里选；证明节分别选用资质、财务、人员证件及业绩。"""
from __future__ import annotations

import re
from collections import Counter

from .project import Project
from .steps import answer_line, task_doc
from .wiki import rules as wiki_rules
from .build import _ledger, _entry_line, proof_key, proof_parts
from . import binding, library, originals

BATCH = 10          # 每个任务包含的节（或原件章）数
TOP = 5             # 每节推荐的候选数
VERDICTS = ('部分适用', '不适用', '适用')


# ---------------- 候选推荐 ----------------

def _grams(text: str) -> set:
    """中文按相邻两字切分，英文和数字按整词；用来比较两段文字说的是不是同一件事。"""
    text = re.sub(r'!\[\]\([^)]*\)', ' ', text)
    out = set()
    for run in re.findall(r'[一-鿿]+', text):
        out |= {run[i:i + 2] for i in range(len(run) - 1)}
    out |= {w.lower() for w in re.findall(r'[A-Za-z][A-Za-z0-9]+', text)}
    return out


def _module_features(cat: dict) -> dict:
    feats = {}
    for k, x in cat.items():
        if x['kind'] != '模块':
            continue
        body = x['path'].read_text('utf-8').split('\n---\n', 1)[-1][:600]
        useful = x['title'] + ' ' + x.get('usage', '')
        feats[k] = (_grams(useful), _grams(useful + ' ' + body))
    return feats


def recommend(query: str, feats: dict, limit: int = TOP) -> list[str]:
    """和 bidv4 一样只看“区分性”的词：大多数模块都有的词说明不了什么，不计分。
    标题对上一个区分词，或正文开头对上两个，才进候选。"""
    if not feats:
        return []
    spread = Counter(g for _, every in feats.values() for g in every)
    cap = max(1, len(feats) // 4)
    wanted = {g for g in _grams(query) if spread[g] <= cap}
    scored = []
    for k, (title, every) in feats.items():
        t, e = len(title & wanted), len(every & wanted)
        if t >= 1 or e >= 2:
            scored.append((t * 3 + e, k))
    return [k for _, k in sorted(scored, key=lambda x: (-x[0], x[1]))[:limit]]


# ---------------- 出题 ----------------

def _proof_units(c, led, first):
    groups = {}
    proofs = c.get('proofs', {})
    for no in c['entries']:
        if no in led and no in proofs:
            for proof in proof_parts(proofs[no]):
                _, nos = groups.setdefault(proof_key(proof), (proof['title'], []))
                nos.append(no)
    ungrouped = [n for n in c['entries'] if n in led and n not in proofs]
    if not groups or any(set(led[n]['types']) & {'资格', '评分'} for n in ungrouped):
        groups['', c['title'], False] = c['title'], ungrouped
    # 只有格式类型的目录依据不参加归章。保留对应原文作本章上下文，不另建选用位置。
    context = [r for n in ungrouped if n in c.get('refs', []) and '格式' in led[n]['types']
               for r in led[n]['refs']]
    out = []
    for i, (key, (title, nos)) in enumerate(groups.items(), 1):
        purpose, _, invoice = key
        if purpose and key in first:
            unit = first[key]
            unit['entries'].extend(led[n] for n in nos)
            unit['format_refs'].extend(context)
        else:
            label = ' · '.join(filter(None, [purpose, title, '附发票' if invoice else '']))
            unit = dict(id=f'{c["id"]}G{i:02d}' if purpose else c['id'], chapter=c['id'],
                        kind='材料', purpose=purpose, invoice=invoice, chapter_title=c['title'],
                        title=f'{c["title"]} / {label}' if purpose else label, section_title=label,
                        entries=[led[n] for n in nos], format_refs=list(context))
            if purpose:
                first[key] = unit
        out.append(unit)
    return out


def _proofs(pr, outline, led):
    """以当前目录顺序确定唯一选用位置，重复章只引用该组，不单独选材。"""
    first = {}
    from . import credentials
    personal = credentials.self_signed(pr)
    return {c['id']: [u for u in _proof_units(c, led, first)
                      if not (personal and credentials.agent_id_only(u['section_title']))]
            for volume in outline['volumes'] for c in volume['chapters'] if c['form'] == '原件'}


def shared_proof_entries(units):
    counts = Counter(e['no'] for u in units if u.get('purpose') for e in u['entries'])
    return {no for no, count in counts.items() if count > 1}


def group_summaries(unit, shared):
    # 多组共用的摘要可能含其它组的年度、凭证等要求，校验只取模型写给本组的标题。
    return [unit['section_title'] if unit.get('purpose') and e['no'] in shared else e['summary']
            for e in unit['entries']]


def _units(pr: Project):
    led = {e['no']: e for e in _ledger(pr)}
    secs = pr.read_json('out', 'sections.json', default={})
    out = []
    outline = pr.read_json('out', 'outline.json')
    groups = _proofs(pr, outline, led)
    for v in outline['volumes']:
        for c in v['chapters']:
            if c['form'] == '正文':
                for s in secs.get(c['id'], []):
                    out.append({'id': s['id'], 'kind': '模块', 'title': f'{c["title"]} / {s["title"]}',
                                'chapter': c['id'], 'chapter_title': c['title'], 'section_title': s['title'],
                                'entries': [led[n] for n in s['entries'] if n in led]})
            elif c['form'] == '原件':
                out.extend(u for u in groups[c['id']] if u['chapter'] == c['id'])
    return out


def pick_tasks(pr: Project):
    scope = binding.Scope(pr)
    cat = {k: x for k, x in scope.catalog.items() if x['kind'] == '模块'}
    mats = scope.materials
    if not cat and not mats:
        return []
    feats = _module_features(cat)
    um = pr.unit_map()
    units = _units(pr)
    # 选材题保留②中已经指定随表的条目，只给模型作上下文，不改变任何条目的归处。
    led = {e['no']: e for e in _ledger(pr)}
    attached = [f'{c["id"]} {c["title"]} · {_entry_line(led[n])}'
                for v in pr.read_json('out', 'outline.json')['volumes'] for c in v['chapters']
                for n in c.get('attached', []) if n in led and n in c['entries']]
    mods = '\n'.join(f'{k} {x["title"]} {x["line"]}' + (f' 适用场景：{x["usage"]}' if x['usage'] else '')
                     for k, x in cat.items())
    tasks = []
    # 证明节合入已有批次，同一章的不同用途一起问，不挤占原来的节数。
    base = [u for u in units if not u.get('purpose')]
    batches = [base[b:b+BATCH] for b in range(0, len(base), BATCH)]
    proofs = {}
    for u in units:
        if u.get('purpose'):
            proofs.setdefault(u['chapter'], []).append(u)
    if proofs and not batches:
        batches.append([])
    for cid, items in proofs.items():
        target = next((part for part in batches if any(u['id'] == cid for u in part)), None)
        if target is None:
            target = min(batches, key=len)
        target.extend(items)
    for number, part in enumerate(batches, 1):
        blocks = []
        for u in part:
            ents = '\n'.join(f'    {_entry_line(e)}' for e in u['entries']) or '    （无指定条目）'
            if u['kind'] == '模块':
                query = u['title'] + ' ' + ' '.join(e['summary'] + ' ' + ' '.join(um[r]['text'] for r in e['refs'])
                                                     for e in u['entries'])
                rec = recommend(query, feats)
                cands = '\n'.join(f'    {k} {cat[k]["title"]} {cat[k]["line"]}' for k in rec) \
                    or '    （程序没有找到推荐候选，可从方案模块清单里找）'
                blocks.append(f'{u["id"]} {u["title"]}（从方案模块里选）\n  条目：\n{ents}\n  推荐候选：\n{cands}')
            else:
                refs = dict.fromkeys(r for e in u['entries'] for r in e['refs'] if r in um)
                raw = '\n'.join(f'    {r} {um[r]["text"]}' for r in refs)
                context = dict.fromkeys(r for r in u['format_refs'] if r in um and r not in refs)
                if context:
                    raw += '\n  所在章的格式依据（只核对本组要求）：\n' + '\n'.join(
                        f'    {r} {um[r]["text"]}' for r in context)
                blocks.append(f'{u["id"]} {u["title"]}（原件）\n  条目（同一编号可分属多组，只核本组标题所列部分）：\n{ents}\n  要求原文：\n{raw}')
        if attached and any(u['kind'] == '材料' for u in part):
            blocks.append('② 已归随表的条目（仅核对重复，不作答）\n' + '\n'.join(attached))
        doc = task_doc(wiki_rules('bid-pick', 'pick', pr) + '\n原件按本组用途和要求原文选择，业绩须对照合同字段、服务原句和证明页，人员按人及证件选择，不能凭项目名或职位认定。财务材料按要求的年度逐年选，每年最多一份；明确要求审计报告时只选标记为审计报告的材料。',
                       [(f'需要选资料的节（共 {len(part)} 个）', '\n\n'.join(blocks)),
                        ('方案模块清单（全部）', mods or '（无）'), ('资质、财务、人员证件和业绩（本投标主体）', originals.prompt(mats) if any(u['kind'] == '材料' for u in part) else '本批仅选模块')],
                       '每个判断一行：\n节编号 | 资料编号 | 适用/部分适用/不适用 | 一句话理由\n'
                       '推荐候选要逐个判断，另选清单里的资料也按这个格式写。需要资料但有缺件时写：\n节编号 | 缺口 | 缺什么\n'
                       '仅原件组确定没有独立交件要求时，整组只写一行：\n节编号 | 本组无需原件 | 具体理由\n'
                       '例：\nV2C01S01 | M12 | 适用 | 讲的就是本节要求的数据更新机制\n'
                       'V2C01S01 | M07 | 不适用 | 讲的是售后热线，与本节无关\n'
                       'V2C01S02 | 缺口 | 资料库没有针对本项目接口改造的方案\nV1C06 | 缺口 | 缺少营业执照\n'
                       '每行必须以节编号开头，不要用小标题分组。')
        task = {'id': f'p{number:02d}', 'items': [u['id'] for u in part], 'doc': doc}
        if any(u['kind'] == '材料' for u in part):
            task['tokens'] = {key: (item['token'], item.get('invoiceToken')) for key, item in mats.items()}
        tasks.append(task)
    return tasks


def pick_check(pr: Project, task: dict, text: str):
    scope = binding.Scope(pr)
    cat = {k: x for k, x in scope.catalog.items() if x['kind'] == '模块'} | scope.materials
    units = {u['id']: u for u in _units(pr)}
    shared = shared_proof_entries(units.values())
    audit_required = {uid for uid, unit in units.items() if any(
        '审计报告' in text and not re.search(r'审计报告.{0,10}(?:或|任选|任一)|(?:或|任选|任一).{0,10}审计报告', text)
        for text in group_summaries(unit, shared))}
    got: dict[str, dict] = {}
    answers = Counter()
    for line in text.splitlines():
        parts = [p.strip() for p in re.split(r'[|｜]', answer_line(line))]
        if len(parts) < 2 or parts[0] not in task['items']:
            continue
        uid, mid = parts[:2]
        answers[uid] += 1
        rec = got.setdefault(uid, {'use': [], 'assess': [], 'gap': ''})
        if mid == '本组无需原件' and units[uid]['kind'] == '材料':
            rec['no_originals'] = parts[2] if len(parts) == 3 else ''
            continue
        if mid == '缺口' and len(parts) == 3 and parts[2]:
            rec['gap'] = parts[2]
            continue
        if mid not in cat or len(parts) != 4 or parts[2] not in VERDICTS or not parts[3]:
            continue
        if (units[uid]['kind'] == '模块') != (cat[mid]['kind'] == '模块'):
            continue
        if units[uid]['kind'] == '材料' and 'tokens' in task:
            stamp, bills = task['tokens'].get(mid, (None, None))
            if stamp != cat[mid]['token'] or (units[uid]['invoice'] and bills != cat[mid].get('invoiceToken')):
                rec['gap'] = '资料已更新，请重新选择'
                continue
        verdict, reason = parts[2:]
        financial = cat[mid] if cat[mid]['kind'] == '财务' else {}
        if verdict != '不适用' and financial:
            if uid in audit_required and not financial['audit']:
                verdict, reason = '不适用', '要求提供审计报告，此材料未标为审计报告'
            elif financial['year'] and any(cat[chosen].get('year') == financial['year']
                                           for chosen in rec['use'] if chosen != mid and cat[chosen]['kind'] == '财务'):
                verdict, reason = '不适用', '同年度已有一份财务材料'
        rec['assess'].append({'id': mid, 'verdict': verdict, 'reason': reason})
        if verdict != '不适用' and mid not in rec['use']:
            rec['use'].append(mid)
            if cat[mid]['kind'] != '模块':
                include_invoice = cat[mid]['kind'] == '业绩' and units[uid]['invoice']
                rec.setdefault('sources', {})[mid] = originals.source(cat[mid], include_invoice)
    done = {}
    for uid, rec in got.items():
        if 'no_originals' in rec:
            if answers[uid] != 1 or not rec['no_originals']:
                continue
        elif not rec['gap'] and not rec['assess']:
            continue
        done[uid] = rec
    return done, [u for u in task['items'] if u not in done]


def pick_retry(pr, task, missing):
    t = next(t for t in pick_tasks(pr) if t['id'] == task['id'].split('-r')[0])
    t['items'] = missing
    t['doc'] += f'\n\n# 上一轮没有回答的节\n\n{",".join(missing)}（只需回答这些）'
    return t


def _dedupe(units: list, picks: dict, original_owners=None):
    """每个方案模块在整份文件里只放一次。放在哪一节，依次比较：判为“适用”的优先；
    带评分条目的节优先（评审打分的地方要有完整内容）；该资料在本节排得靠前的优先；最后按出现顺序。
    其他选了它的节去掉这份资料，改记“见某节”，写作时只写一句指向，不重复放原文。"""
    original_owners = original_owners or {}
    order = {u['id']: i for i, u in enumerate(units)}
    scored = {u['id']: any('评分' in e['types'] for e in u['entries']) for u in units}
    titles = {u['id']: u['title'] for u in units}
    owner = {}
    for u in units:
        rec = picks[u['id']]
        verdicts = {a['id']: a['verdict'] for a in rec['assess']}
        for pos, mid in enumerate(rec['use']):
            if not mid.startswith('M'):
                continue
            manual = rec.get('selection', {}).get('mode') == '指定'
            rank = (not manual, original_owners.get(mid) != u['id'], verdicts.get(mid) != '适用',
                    not scored[u['id']], pos, order[u['id']])
            if mid not in owner or rank < owner[mid][0]:
                owner[mid] = (rank, u['id'])
    for u in units:
        rec = picks[u['id']]
        keep, refs = [], []
        for mid in rec['use']:
            if mid.startswith('M') and owner.get(mid, (None, u['id']))[1] != u['id']:
                refs.append({'id': mid, 'at': owner[mid][1], 'title': titles[owner[mid][1]]})
            else:
                keep.append(mid)
        rec['use'] = keep
        rec['refs'] = refs


def decision(rec):
    choice = rec.get('selection', {})
    return choice if choice.get('mode') in ('指定', '留空') else {}


def apply_selections(units, records, section, selection):
    """从原始选用和人工决定重新计算主放置节及引用，避免留下指向旧底稿的链接。"""
    base = {u['id']: records.get(u['id'], {}).get('automatic', records.get(u['id'], {})) for u in units}
    manual = {uid: decision(records.get(uid, {})) for uid in base}
    manual[section] = selection
    if not any(manual.values()):
        return {**records, **base}
    original_owners = {mid: u['id'] for u in units for mid in base[u['id']].get('use', [])}
    picks = {}
    for uid, baseline in base.items():
        rec = dict(baseline)
        rec['automatic'] = baseline
        rec.setdefault('assess', [])
        rec.setdefault('gap', '')
        rec['use'] = list(dict.fromkeys([*rec.get('use', []), *(r['id'] for r in rec.get('refs', []))]))
        choice = manual[uid]
        if choice:
            rec['selection'] = choice
            rec.pop('no_originals', None)
            rec['use'] = choice.get('ids', [])
            if 'sources' in choice or 'sources' in rec:
                rec['sources'] = choice.get('sources', {})
            rec['gap'] = ''
        picks[uid] = rec
    _dedupe(units, picks, original_owners)
    return {**records, **picks}


def pick_finalize(pr: Project, results: list):
    picks = {}
    for r in results:
        picks.update(r)
    units = _units(pr)
    for u in units:
        picks.setdefault(u['id'], {'use': [], 'assess': [], 'gap': ''})
    _dedupe(units, picks)
    for u in units:
        rec = picks[u['id']]
        if not rec['use'] and not rec.get('refs') and not rec['gap'] and not rec.get('no_originals'):
            rec['gap'] = '推荐候选均不适用' if rec['assess'] else '未作答'
    pr.write_json(picks, 'out', 'picks.json')
    write_view(pr, picks)


def placements(scope, rec):
    rows = []
    for mid in rec.get('use', []):
        ref = rec.get('sources', {}).get(mid)
        if not ref:
            continue
        row = scope.describe(ref)
        if not row['paused']:
            if row['other']:
                # 人工加入的跨主体资料不在本主体候选清单内。
                until = scope.lookup(ref['kind'], mid)['expires']
            else:
                row['pages'] = ref.get('pages', [])
                until = scope.materials[mid].get('until', '')
            row.update(scope.check.status(until))
            if ref.get('need_invoice'):
                row['label'] += f' · 附发票 {len(ref["invoices"])} 份' if ref['invoices'] else ' · 缺发票'
        rows.append(dict(row, material=mid))
    return rows


def write_view(pr, picks):
    scope = binding.Scope(pr)
    cat = scope.catalog
    lines = ['# 资料选用', '', '| 节 | 采用的资料 | 缺口 |', '|---|---|---|']
    for u in _units(pr):
        rec = picks[u['id']]
        if u['kind'] == '材料':
            used = '；'.join(f'{r["source"]["id"]} {r["title"]}（{r["label"]}）' + r.get('expiryWarning', '')
                            for r in placements(scope, rec))
        else:
            used = '；'.join(f'{i} {cat[i]["title"]}' for i in rec['use'] if i in cat)
        seen = '；'.join(f'{r["id"]} 见 {r["at"]}' for r in rec.get('refs', []))
        choice = decision(rec).get('mode')
        detail = {'留空': '留空并批注', '指定': '已指定'}.get(choice) or rec.get('gap') or '—'
        if rec.get('no_originals'):
            detail = '本组无需原件 · ' + rec['no_originals']
        lines.append(f'| {u["id"]} {u["title"]} | {"；".join(x for x in (used, seen) if x) or "—"} | {detail} |')
    pr.write_text('\n'.join(lines) + '\n', 'out', 'views', '15-资料选用.md')


# ---------------- 写作和合册时取用 ----------------

def section_plan(pr: Project, cid: str) -> list[dict]:
    """一章的分节和每节采用的模块。"""
    picks = pr.read_json('out', 'picks.json', default={})
    out = []
    for s in pr.read_json('out', 'sections.json', default={}).get(cid, []):
        rec = picks.get(s['id'], {})
        out.append({**s, 'use': [i for i in rec.get('use', []) if i.startswith('M')], 'refs': rec.get('refs', []),
                    'gap': rec.get('gap', ''), 'blank': decision(rec).get('mode') == '留空'})
    return out


def subject_warnings(scope, records, bodies):
    """只核对已采用的模块和展开稿。每节每个名称报一次，保留实际命中位置。"""
    warnings = scope.module_warnings(records)
    if not scope.bidder or len(scope.owners) < 2:
        return warnings
    names = {name: key for key, owner in scope.owners.items()
             for name in (owner['name'], *owner['aliases']) if name}
    # 同时匹配本主体，防止在完整名称里误报较短的其他主体名称。
    pattern = re.compile('|'.join(map(re.escape, sorted(names, key=len, reverse=True))))
    hits = {}

    def scan(cid, section, text, source):
        for name in pattern.findall(library.IMAGE_LINK.sub('', text)):
            if names[name] != scope.bidder:
                hits.setdefault((cid, section, name), set()).add(source)

    sections = scope.pr.read_json('out', 'sections.json', default={})
    titles = {}
    for cid, rows in sections.items():
        for row in rows:
            sid = row['id']
            titles[sid] = row['title']
            for mid in records.get(sid, {}).get('use', []):
                item = scope.catalog.get(mid)
                if item and item['kind'] == '模块':
                    body = library.split_metadata(item['path'].read_text('utf-8'))[1]
                    scan(cid, sid, body, mid)
    for cid, body in bodies.items():
        rows = sections.get(cid, [])
        by_title = {s['title']: s['id'] for s in rows}
        # 展开稿的二级标题对应选用节。无法定位具体节时仅指向章节。
        for part in re.split(r'(?m)(?=^##[ \t]+)', body):
            heading = re.match(r'^##[ \t]+(.+)', part)
            sid = by_title.get(heading[1].strip()) if heading else None
            if len(rows) == 1:
                sid = rows[0]['id']
            scan(cid, sid, part, '展开稿')
    return warnings + [dict(stage='pick' if sid else 'document', chapter=sid or cid, subjectName=True,
                 focus=None if sid else name,
                 location=' · '.join(filter(None, (cid, titles.get(sid)))), title='、'.join(sorted(sources)),
                 message=f'模块含其他主体名称：{name}，请核对')
            for (cid, sid, name), sources in hits.items()]


def _project_proofs(pr):
    led = {e['no']: e for e in pr.read_json('out', 'ledger.json', default=[])}
    return _proofs(pr, pr.read_json('out', 'outline.json', default={'volumes': []}), led)


def _picked_evidence(scope, rec):
    for row in placements(scope, rec):
        if row['paused']:
            continue
        mid = row['material']
        pages = [n for _, n in library.material_images(mid)] if row['other'] else row['pages']
        if pages:
            item = scope.catalog[mid]['info'] if row['other'] else scope.materials[mid]
            yield (f'{mid} {row["title"]} · 第{"、".join(map(str, pages))}页 · {row["label"]}'
                   + (' · ' + row['expiryWarning'] if row.get('expired') else '')
                   + ' · ' + originals.description(item['recognition'], pages))


def review_originals(pr, outline, led, scoped):
    """只列合册可用的③选用和④绑定，按保存位置列页次，不用候选或缺口推断覆盖。"""
    records = pr.read_json('out', 'picks.json', default={})
    scope = binding.Scope(pr)
    for cid, units in _proofs(pr, outline, led).items():
        for unit in units:
            if unit['chapter'] != cid:
                continue
            nos = {e['no'] for e in unit['entries']}
            for line in _picked_evidence(scope, records.get(unit['id'], {})):
                yield cid, nos, f'③ {unit["id"]} · {line}'
    for c in (c for v in outline['volumes'] for c in v['chapters']):
        chapter = scoped.get(c['id'])
        if not chapter or c['form'] == '原件':
            continue
        for pos in chapter.originals:
            if pos['usable']:
                for choice, label in zip(pos['selected'], pos['labels'], strict=True):
                    item = chapter.materials[choice['id']]
                    yield c['id'], None, (f'④ {pos["id"]} · {choice["id"]} {label} · 本主体'
                                          + (' · ' + item['expiryWarning'] if item.get('expired') else '')
                                          + ' · ' + originals.description(item['recognition'], choice['pages']))


def proof_summary(pr, cid, items=None):
    """把各组的要求和实选分开列出，同一条目的多组证据交给模型一并审查。"""
    records = pr.read_json('out', 'picks.json', default={})
    scope = binding.Scope(pr)
    for unit in _project_proofs(pr)[cid]:
        nos = [e['no'] for e in unit['entries'] if items is None or e['no'] in items]
        if items is not None and not nos:
            continue
        chosen = list(_picked_evidence(scope, records.get(unit['id'], {})))
        # ③理由可能涉及别的条目，不能带进定向复审。
        if chosen or unit['purpose']:
            where = f'③ {unit["id"]} ' if chosen else ''
            yield f'{"、".join(nos)} {where}要求组「{unit["section_title"]}」 实际附入：{"、".join(chosen) or "无"}'


def _proof_gap(unit, selected, provided, results):
    if unit['blank']:
        return '③ 已决定留空'
    pending = [e['no'] for e in unit['entries'] if e['no'] not in provided]
    if reason := unit['no_originals']:
        if any(results.get(no, {}).get('result') == '待投标人提供' for no in pending):
            return f'⑤ 判待投标人提供；③ 判无需原件：{reason}'
        return ''
    # 明确分组的证明可同时选用多件和报告缺口，已选部分不能抵消其余缺件。
    partial = unit['purpose'] and unit['gap']
    empty = not selected and (unit['purpose'] or unit['gap'])
    if pending and (partial or empty):
        return unit['gap'] or '待提供原件'
    return ''


def proof_requirements(pr, scope, records, cid=None):
    """缺件提醒取全书各组的主位置，合册取本章各组（含跨章引用）。"""
    from . import review
    chapters = _project_proofs(pr)
    owners = [u for chapter, units in chapters.items() for u in units if u['chapter'] == chapter]
    shared = shared_proof_entries(owners)
    results = pr.read_json('out', 'review.json', default={})
    # 补件按台账提交，不能据此认定该条的每个证明组都已补齐。
    provided = {n for g in review.groups(pr) if (g['action'] or {}).get('provided') for n in g['items']
                if n not in shared or results.get(n, {}).get('result') == '满足'}
    for proof in owners if cid is None else chapters[cid]:
        rec = records.get(proof['id'], {})
        unit = dict(proof, blank=decision(rec).get('mode') == '留空', gap=rec.get('gap', ''),
                    no_originals=rec.get('no_originals', ''))
        rows = placements(scope, rec)
        gaps = []
        if label := _proof_gap(unit, rec.get('use'), provided, results):
            gaps.append((label, None))
        financial = []
        for row in rows:
            ref = row['source']
            row['missing_invoice'] = not row['paused'] and ref.get('need_invoice', False) and not ref['invoices']
            if ref['kind'] == '财务' and not row['paused'] and not row['other'] and row.get('pages'):
                financial.append(dict(id=row['material'], pages=row['pages']))
        if financial:
            text = ' '.join(dict.fromkeys([unit['section_title'], *group_summaries(unit, shared)]))
            if issue := originals.finance_warning(text, financial, scope.materials):
                gaps.append((issue, financial[0]['id']))
        yield dict(unit, gaps=gaps, placements=rows)


def proof_sections(pr, cid):
    """按用途成组，同一人的多份证件同节，发票随本组合同。"""
    records = pr.read_json('out', 'picks.json', default={})
    scope = binding.Scope(pr)
    for unit in proof_requirements(pr, scope, records, cid):
        sections = {}
        for placed in unit['placements']:
            if placed['paused']:
                continue
            ref = placed['source']
            mid = placed['material']
            item = scope.materials.get(mid)
            if placed['other']:
                title, images = placed['title'], library.material_images(mid)
            else:
                title = item.get('person') or (item.get('year') + '年度 ' + item['title']
                         if item['kind'] == '财务' and item.get('year') and item['year'] not in item['title'] else item['title'])
                images = originals.images(pr, item, item['pages'], ref.get('need_invoice'))
            key = (ref['kind'], ref['id'])
            section = sections.setdefault(key, dict(title=title, images=[], missing=False))
            section['images'].extend(images)
            if placed['missing_invoice']:
                section['missing'] = True
        yield unit, list(sections.values())


def materials(pr: Project, cid: str) -> list[tuple[str, list]]:
    with library.library_lock(read_only=True):
        return [(row['title'], row['images']) for unit, rows in proof_sections(pr, cid) for row in rows]
