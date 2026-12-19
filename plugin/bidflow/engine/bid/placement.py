"""模板原件位置。只认固定标记，模型给出建议，实际引用由当前主体的清单核定。"""
from collections import Counter
import re

from . import binding, credentials, intake, originals, recognition
from .fill_tables import REJECTED_CELLS, ChapterFill, table_blocks, _table_heading
from .steps import answer_line, task_doc
from .written import LEDGER_TAG, chapter_digest

FILE = ('out', 'original-positions.json')
TASK = 'originals'
MISSING, TEAM, SKIP = '资料库没有', '随表人员', '不需要原件'
CASES = '随表业绩'
INVALID, UNANSWERED = '答卷格式无效', '未作答'
BAD_PAGES = '资料或页码无效，请重新选择'


def positions(chapter, self_signed=False):
    lines = chapter.lines
    tables = [(i, start, _table_heading(lines, start)) for i, (start, _, _) in enumerate(table_blocks(lines), 1)]
    number = 0
    heading = ''
    section = 0
    for index, line in enumerate(lines):
        if line.startswith('#'):
            heading = line.strip('# ')
            section = index
        for slot in chapter.slots.get(index, ()):
            if not line[slot.start:slot.end].startswith('【此处插入原件：'):
                continue
            number += 1
            tid, start, label = next((t for t in reversed(tables) if section <= t[1] <= index), (0, 0, ''))
            raw = line[slot.start:slot.end]
            if self_signed and credentials.agent_id_only(raw):
                slot.original = {'skip': True}
                continue
            # 使用表号而非“最近一个人员表”，不能把上一张表的人员附给另一张表。
            table = f'{chapter.chapter}:{tid}' if tid else ''
            context = '\n'.join(lines[max(0, index-1):index+2])
            key = f'{chapter.chapter}:O{number}'
            yield slot, dict(id=key, chapter=chapter.chapter, line=index+1, start=slot.start,
                             end=slot.end, raw=raw, context=context, table=table,
                             heading=heading, tableName=label or (lines[start][:120] if tid else ''))


def _signature(chapter, rows):
    # 行号以本次填写稿为准。人员表有增删、换序时，不再套用旧的行号。
    if any(t['kind'] == 'person' for t in chapter.tables):
        return chapter.revision
    return chapter_digest(str([(p['raw'], p['table'], p['tableName'], p['heading']) for _, p in rows]))


def _options(pr, scope):
    items = dict(scope.materials)
    for row in originals.representatives(pr, scope.bidder):
        item = originals.representative_item(row, scope)
        items[item['id']] = item
    return items


def _citations(chapter, rows, ledger):
    cited = {}
    for _, pos in rows:
        tags = LEDGER_TAG.findall(chapter.lines[pos['line'] - 1])
        nos = (no for tag in tags for no in re.findall(r'R\d+', tag) if no in ledger)
        cited[pos['id']] = list(dict.fromkeys(nos))
    return cited


def task(pr, bodies, rules):
    from .build import bidder_info, section_units
    from .review import chapters
    blocks, ids, row_numbers, case_rows = [], [], {}, {}
    types = recognition.rules('人员证件')['types']
    schema = recognition.rules('业绩')
    anchors = ['首页', *schema['proofs'], *schema['fields']]
    ledger = {e['no']: e for e in pr.read_json('out', 'ledger.json', default=[])}
    source = pr.unit_map() if ledger else {}
    rejected = pr.read_json(*REJECTED_CELLS, default={})
    self_signed = credentials.self_signed(pr)
    for cid, c in chapters(pr).items():
        chapter = ChapterFill(cid, bodies.get(cid, ''), rejected=rejected.get(cid, ()))
        rows = list(positions(chapter, self_signed))
        if not rows:
            continue
        units = section_units(pr, c['template'], c.get('template_end')) if c.get('template') else []
        tpl = '\n'.join(f'{u["id"]} {u["text"].split("（表头：")[0].split("（承接：")[0]}' for u in units)
        blocks.append(f'{cid} {c["title"]}\n模板原文：\n{tpl}')
        template_ids = {u['id'] for u in units}
        # 同一章可能有多张表。给出归章的随表依据和各位置所在行的引注，不按文意分配条目。
        cited = _citations(chapter, rows, ledger)
        attached = dict.fromkeys(c.get('attached', []))
        for nos in cited.values():
            attached.update(dict.fromkeys(nos))
        refs = {}
        for no in attached:
            if no in ledger:
                for ref in ledger[no]['refs']:
                    if ref in source:
                        refs.setdefault(ref, []).append(no)
        if refs:
            blocks.append('本章随表及位置引注原文：\n' + '\n'.join(
                f'{"、".join(nos)} {ref} {source[ref]["text"]}' for ref, nos in refs.items()))
        evidence = [f'{no} {ledger[no]["summary"]}' for no in c.get('entries', [])
                    if no in ledger and no not in attached and not set(ledger[no]['refs']).issubset(template_ids)]
        if evidence:
            blocks.append('本章模板以外的条目依据：\n' + '\n'.join(evidence))
        counts = Counter(p['table'] for _, p in rows)
        tables = {t['id']: t for t in chapter.tables if t['kind'] in ('person', 'case')
                  and not t['vertical'] and counts[t['id']]}
        for table in tables.values():
            name = '人员' if table['kind'] == 'person' else '业绩'
            lines = [table['id'] + f' {name}表行号 · ' + ' | '.join(table['headers'])]
            for row in table['rows']:
                number = row['number']
                label = f'行{number}' if number is not None else '分组'
                lines.append(label + ' · ' + ' | '.join(cell['text'] for cell in row['cells']))
            blocks.append('\n'.join(lines))
        for _, p in rows:
            if table := tables.get(p['table']):
                available = [r['number'] for r in table['rows'] if r['number'] is not None]
                if table['kind'] == 'person':
                    row_numbers[p['id']] = available
                    blocks.append(f"对应人员表 {p['table']}，可用行号 " + ','.join(map(str, available)))
                elif available:
                    required = len(available) > 1 and counts[p['table']] > 1
                    case_rows[p['id']] = dict(numbers=available, required=required)
                    blocks.append(f"{p['id']} 对应业绩表 {p['table']}，业绩行号 " + ','.join(map(str, available))
                                  + ('，随表业绩必填第六栏' if required else '，整表共用可写五栏'))
            ids.append(p['id'])
            tags = ' · 本行引注 ' + '、'.join(cited[p['id']]) if cited[p['id']] else ''
            blocks.append(f'{p["id"]} {p["raw"]} · {p["heading"]} {p["tableName"]}{tags}\n上下文：{p["context"][:900]}')
    if not ids:
        return None
    scope = binding.Scope(pr)
    items = _options(pr, scope)
    chosen = [f'{purpose} {ref["id"]} 第{"、".join(map(str, ref["pages"]))}页'
              for purpose, ref in _picked(pr) if purpose and ref['id'] in items and not scope.describe(ref)['paused']]
    doc = task_doc(rules, [('投标人单位性质（核对适用条件）', bidder_info(pr).get('类型') or '未确认'),
                           ('人员证件类型闭集（名称照抄）', '、'.join(types)),
                           ('随表业绩页次锚点闭集（名称照抄）', '、'.join(anchors)),
                           ('需要匹配的原件位置', '\n'.join(blocks)),
                           ('③ 已选资质（仅同名、同用途、页次一致时沿用）', '\n'.join(chosen) or '无'),
                           ('本项目可用原件', originals.prompt(items))],
                   '仅判断原件位置，每处一行：位置编号 | 资格或评分或其他 | 模板依据单元编号（无则写无） | 结论\n'
                   '结论写“资料编号:页号”（多页用逗号，业绩附票才加“+发票”），或按清单建议页整份选用写“L:资料编号”。多份用分号分隔。每份恰好一个冒号。\n'
                   '例如编号 L 的第2页写 L:2，编号 A 的第1页写 A:1。整份选用的冒号左侧固定为大写 L，右侧才是资料编号。两份整选写 L:L;L:A，不可写成 L:L;A:A。\n'
                   '或“资料库没有”“不需要原件”。以上只写四栏。\n'
                   '随表业绩禁止列资料编号和页码。附票时第四栏改成“随表业绩+发票”。\n'
                   '位置编号 | 用途 | 依据单元编号 | 随表业绩 | 页次锚点（闭集原名，多个用顿号）\n'
                   '标明业绩行号的，指定行时追加第六栏，写行号或逗号分隔的多个行号。标明必填时整表共用也须写“全部”。'
                   '未给业绩行号的只写五栏。\n'
                   '“随表人员”必须写六栏，后两栏为证件类型（闭集原名，多个用顿号）和人员行（全部或逗号分隔的行号）。'
                   '仅使用该位置对应人员表的行号。没有人员表行号时不能答随表人员。不要附解释。\n'
                   '例：V1C02:O1 | 评分 | U0203 | 随表人员 | '
                   + types[0] + ' | 1,2\nV1C03:O1 | 其他 | 无 | 资料库没有')
    return dict(id=TASK, chapter=TASK, items=ids, doc=doc, team=dict(types=types, rows=row_numbers),
                caseAnchors=anchors, caseRows=case_rows,
                tokens={k: (x['token'], x.get('invoiceToken'), x['pages']) for k, x in items.items()})


def _rows(available, rows):
    if not available:
        return None
    if rows == '全部':
        numbers = available
    elif re.fullmatch(r'\d{1,5}(?:\s*[,，、]\s*\d{1,5})*', rows):
        numbers = [int(s) for s in re.split('[,，、]', rows)]
        if len(set(numbers)) != len(numbers) or not set(numbers) <= set(available):
            return None
    else:
        return None
    return numbers


def _team_answer(team, key, kinds, rows):
    types = [s.strip() for s in re.split('[、,，]', kinds)]
    numbers = _rows(team['rows'].get(key), rows)
    if not numbers or len(set(types)) != len(types) or not set(types) <= set(team['types']):
        return None
    return dict(documentTypes=types, personRows=numbers)


def _decision(task, parts):
    if len(parts) not in (4, 5, 6) or parts[1] not in ('资格', '评分', '其他'):
        return None
    key, purpose, unit, answer = parts[:4]
    result = dict(purpose=purpose, unit=unit, selected=[])
    if answer in (CASES, CASES + '+发票'):
        anchors = [s.strip() for s in re.split('[、,，]', parts[4])] if len(parts) >= 5 else []
        if not anchors or len(set(anchors)) != len(anchors) or not set(anchors) <= set(task['caseAnchors']):
            return None
        table = task['caseRows'].get(key)
        numbers = None
        if len(parts) == 6 or table and table['required']:
            if not table or len(parts) != 6 or not (numbers := _rows(table['numbers'], parts[5])):
                return None
        return dict(result, verdict=CASES, caseAnchors=anchors, caseRows=numbers, invoice=answer.endswith('+发票'))
    if answer == TEAM:
        detail = _team_answer(task['team'], key, *parts[4:]) if len(parts) == 6 else None
        return dict(result, verdict=TEAM, **detail) if detail else None
    if len(parts) != 4:
        return None
    # 说明里也可能有分号。只去掉完整的尾注，页次、资料编号仍逐项校验。
    answer = re.sub(r'(?:（[^（）\n]*）|\([^()\n]*\))(?=\s*(?:[;；]|$))', '', answer).strip()
    if answer in (MISSING, SKIP):
        return dict(result, verdict=answer)
    for part in re.split('[;；]', answer):
        whole = re.fullmatch(r'\s*L\s*[:：]\s*([a-zA-Z][a-zA-Z0-9]*)\s*', part)
        if whole and whole[1] in task['tokens']:
            token, _, pages = task['tokens'][whole[1]]
            result['selected'].append(dict(id=whole[1], token=token, pages=list(pages), invoice=False))
            continue
        m = re.fullmatch(r'\s*([a-zA-Z0-9]+)\s*[:：]\s*(\d{1,5}(?:\s*[,，、]\s*\d{1,5})*)\s*(\+发票)?\s*', part)
        if not m or m[1] not in task['tokens']:
            return None
        token, bills, _ = task['tokens'][m[1]]
        if m[3] and bills is None:
            return None
        result['selected'].append(dict(id=m[1], token=token, **({'invoiceToken': bills} if m[3] else {}),
                                       pages=list(map(int, re.split('[,，、]', m[2]))), invoice=bool(m[3])))
    return dict(result, verdict='匹配')


def check(task, text):
    # 整包只问一次。仅按明确的位置编号归属原行，重复行全部保留供人工核对。
    rows = {}
    for line in text.splitlines():
        parts = [part.strip() for part in re.split('[|｜]', answer_line(line))]
        if parts[0] in task['items']:
            rows.setdefault(parts[0], []).append((line, parts))
    result = {}
    for key, entries in rows.items():
        decision = _decision(task, entries[0][1]) if len(entries) == 1 else None
        result[key] = dict(decision or dict(verdict=INVALID, selected=[]),
                           answerLine='\n'.join(line for line, _ in entries))
    return {TASK: result}, []


def _people(chapter, table_id, numbers):
    table = next((t for t in chapter.tables if t['id'] == table_id and t['kind'] == 'person'), None)
    refs, people = [], []
    if not table:
        return refs, people
    for row in table['rows']:
        if row['number'] is None or numbers is not None and row['number'] not in numbers:
            continue
        for cell in row['cells']:
            for slot in cell['slots']:
                saved = slot.get('placement')
                if not saved or saved['source']['kind'] != '人员':
                    continue
                ref = saved['source']
                if ref not in refs:
                    refs.append(ref)
                if not saved['paused'] and not saved['other'] and ref['id'] not in people:
                    people.append(ref['id'])
    return refs, people


def _team(chapter, position, items):
    refs, people = _people(chapter, position['table'], position['personRows'])
    position['documents'] = [key for key, item in items.items()
                             if item.get('person') and item['type'] in position['documentTypes']]
    selected = [choice(items[key]) for name in people for key in position['documents']
                if items[key]['person'] == name]
    missing = not refs or len(people) != len(refs) or any(
        not any(items[x['id']]['person'] == name for x in selected) for name in people)
    return refs, selected, missing


def choice(item):
    return dict(id=item['id'], token=item['token'], pages=item['pages'], invoice=False)


def _case_pages(item, anchors):
    """每份合同独立核对，任一要求没有出处就不自动插入这份合同。"""
    pages, missing = set(), []
    for name in anchors:
        page = 1 if name == '首页' else item['evidence'].get(name)
        if type(page) is int and 1 <= page <= item['count']:
            pages.add(page)
        else:
            missing.append(name)
    return ([] if missing else sorted(pages)), missing


def _case_previews(position, items):
    previews = {}
    for key, item in items.items():
        if item['kind'] != '业绩':
            continue
        pages, missing = _case_pages(item, position['caseAnchors'])
        if missing:
            previews[key] = dict(issue=f'{item["title"]}（{key}）缺少页次依据：{"、".join(missing)}')
        else:
            entry = dict(choice(item), pages=pages)
            if position['invoice']:
                entry.update(invoice=True, invoiceToken=item['invoiceToken'])
            previews[key] = dict(choice=entry)
    return previews


def _cases(chapter, position, previews):
    table = next((t for t in chapter.tables if t['id'] == position['table'] and t['kind'] == 'case'), None)
    refs, selected, issues = [], [], []
    if table:
        for row in table['rows']:
            if 'caseRows' in position and row['number'] not in position['caseRows']:
                continue
            for cell in row['cells']:
                for slot in cell['slots']:
                    saved = slot.get('placement')
                    if not saved or saved['source']['kind'] != '业绩':
                        continue
                    ref = saved['source']
                    if ref in refs:
                        continue
                    refs.append(ref)
                    preview = previews.get(ref['id'])
                    if saved['paused'] or saved['other'] or not preview:
                        continue
                    if 'issue' in preview:
                        issues.append(preview['issue'])
                    else:
                        selected.append(preview['choice'])
    return refs, selected, issues


def _picked(pr):
    from .pick import _units
    records = pr.read_json('out', 'picks.json', default={})
    if not records:
        return []
    selected = []
    for unit in _units(pr):
        if unit['kind'] != '材料':
            continue
        rec = records.get(unit['id'], {})
        for mid in rec.get('use', []):
            ref = rec.get('sources', {}).get(mid)
            if ref and ref['kind'] == '资质':
                purposes = {t for e in unit['entries'] for t in e['types'] if t in ('资格', '评分')}
                purpose = unit['purpose'] or (next(iter(purposes)) if len(purposes) == 1 else '')
                if (purpose, ref) not in selected:
                    selected.append((purpose, ref))
    return selected


def _same_name(raw, item):
    label = raw.removeprefix('【此处插入原件：').removesuffix('】')
    clean = lambda s: re.sub(r'加盖公章|复印件|扫描件|[，,。\s（）()]', '', s)
    return clean(label) == clean(item['title'])


def prefill(position, decision, picked, items, scope):
    if decision.get('purpose') not in ('资格', '评分') or decision.get('verdict') != '匹配':
        return None
    matches = [(purpose, ref) for purpose, ref in picked if ref['id'] in items
               and _same_name(position['raw'], items[ref['id']])]
    if len(matches) != 1:
        return None
    purpose, ref = matches[0]
    item = items[ref['id']]
    if (purpose != decision['purpose'] or ref['owner'] != scope.bidder or ref.get('other')
            or scope.describe(ref)['paused'] or ref.get('pages') != item['pages']):
        return None
    proposed = decision.get('selected', [])
    if proposed != [choice(item)]:
        return None
    info = scope.catalog[ref['id']]['info']
    holder = next((a['value'] for a in info['recognition']['anchors'] if a['name'] == '持有单位'), '')
    if not holder or recognition.norm(holder) not in map(recognition.norm, intake.identity(scope.bidder)):
        return None
    if item['expired']:
        return None
    return [choice(item)]


def _face(raw):
    raw = re.sub(r'正[、和及/与或\s]+反面', '正反面', raw)
    front = bool(re.search('正面|正反面', raw))
    back = bool(re.search('反面|背面|正反面', raw))
    if front and back:
        return '双面'
    return '正面' if front else '反面' if back else ''


def _check_pages(position, selected, items, manual):
    seen = set()
    raw = position['raw']
    for entry in selected:
        doc = items.get(entry['id'])
        if not doc or entry['token'] != doc['token']:
            return '原件已更换、改归或未确认，请重新选择', True
        if entry['invoice'] and (doc['kind'] != '业绩' or entry.get('invoiceToken') != doc['invoiceToken']):
            return '请重新核对合同和发票', True
        face = _face(raw) if doc.get('faces') is not None else ''
        if not manual and face in ('正面', '反面') and doc['count'] == 1:
            # 模型可能把反面写成第 2 页。整页只作待确认候选，不能直接插图。
            entry['pages'] = [1]
        pages = entry['pages']
        if (not pages or entry['id'] in seen or any(type(n) is not int or n < 1 or n > doc['count'] for n in pages)
                or len(set(pages)) != len(pages)):
            return BAD_PAGES, False
        seen.add(entry['id'])
        if '身份证' in raw or doc.get('faces') is not None:
            legal = '法定代表' in raw
            agent = bool(credentials.AGENT_ROLE.search(raw))
            if legal != agent and doc['id'] != ('L' if legal else 'A'):
                return '所选人员与占位角色不符，请重新选择', False
        if face:
            faces = doc['faces']
            if face == '双面':
                if not manual:
                    entry['pages'] = doc['pages']
                elif entry['pages'] != doc['pages']:
                    return '请指定正反面完整页次', False
            elif doc['count'] == 1 or not faces.get(face) or faces.get('正面') == faces.get('反面'):
                if not manual:
                    return '请人确认 · 同页双面或面别不明，不裁切', False
            elif not manual:
                entry['pages'] = [faces[face]]
            elif entry['pages'] != [faces[face]]:
                return '所选页与要求面别不一致', False
    return '', False


def finalize(pr, bodies, answers):
    from .build import section_units
    from .review import chapters
    from .fill_tables import chapter_fills
    scope = binding.Scope(pr)
    items = _options(pr, scope)
    picked = _picked(pr)
    old = pr.read_json(*FILE, default={})
    records = {}
    scoped = chapter_fills(pr, bodies, {}, (), (), bind_originals=False)
    self_signed = credentials.self_signed(pr)
    for cid, c in chapters(pr).items():
        if cid not in scoped:
            continue
        rows = list(positions(scoped[cid], self_signed))
        if not rows:
            continue
        signature = _signature(scoped[cid], rows)
        units = {u['id']:u['text'] for u in section_units(pr, c['template'], c.get('template_end'))} if c.get('template') else {}
        for _, pos in rows:
            key = pos['id']
            answer = answers.get(key, {})
            verdict = answer.get('verdict', UNANSWERED)
            selected = answer.get('selected', [])
            case_table = any(t['id'] == pos['table'] and t['kind'] == 'case' for t in scoped[cid].tables)
            person_table = any(t['id'] == pos['table'] and t['kind'] == 'person' for t in scoped[cid].tables)
            # 候选编号不能替代本表绑定和页次锚点。
            issue, _ = _check_pages(pos, selected, items, False)
            if (verdict == TEAM and not person_table or verdict == CASES and not case_table
                    or case_table and any(items.get(x['id'], {}).get('kind') == '业绩' for x in selected)
                    or issue == BAD_PAGES):
                verdict, selected = INVALID, []
            pre = prefill(pos, answer, picked, items, scope)
            same = any(ref['id'] in items and _same_name(pos['raw'], items[ref['id']]) for _, ref in picked)
            record = dict(**pos, signature=signature, verdict=verdict, template=units.get(answer.get('unit'), ''),
                          unit=answer.get('unit', ''), purpose=answer.get('purpose', ''), suggested=selected,
                          prefilled=bool(pre), confirm=bool(same and selected and not pre))
            if verdict == INVALID:
                record['answerLine'] = answer['answerLine']
            elif verdict == TEAM:
                record.update(documentTypes=answer['documentTypes'], personRows=answer['personRows'])
                record['people'], record['suggested'], _ = _team(scoped[cid], record, items)
            elif verdict == CASES:
                record.update(caseAnchors=answer['caseAnchors'], invoice=answer['invoice'])
                if answer['caseRows'] is not None:
                    record.update(caseRows=answer['caseRows'], rowRevision=scoped[cid].revision)
                record['cases'], record['suggested'], _ = _cases(scoped[cid], record, _case_previews(record, items))
            if (old.get(key, {}).get('signature') == signature and 'manual' in old[key]
                    and record.get('caseRows') == old[key].get('caseRows')
                    and record.get('rowRevision') == old[key].get('rowRevision')):
                record['manual'] = old[key]['manual']
            records[key] = record
    pr.write_json(records, *FILE)


def bind(pr, chapters):
    self_signed = credentials.self_signed(pr)
    rows = {cid: list(positions(ch, self_signed)) for cid, ch in chapters.items()}
    if not any(rows.values()):
        return
    scope = binding.Scope(pr)
    items = _options(pr, scope)
    saved = pr.read_json(*FILE, default={})
    picked = _picked(pr) if any(r.get('prefilled') for r in saved.values()) else []
    for cid, positions_in_chapter in rows.items():
        chapter = chapters[cid]
        signature = _signature(chapter, positions_in_chapter)
        for slot, pos in positions_in_chapter:
            record = saved.get(pos['id'], {})
            # 合同的引注可能在占位外，改变时只作废本位置的取页决定。
            if record.get('signature') != signature or (record.get('verdict') == CASES and (
                    'caseRows' in record and record['rowRevision'] != chapter.revision or
                    not record.get('caseAnchors') or record['context'] != pos['context'])):
                record = {}
            manual = 'manual' in record
            # 没有当前版本的匹配记录，与本轮已交卷但漏答的位置分开。
            verdict = record.get('verdict', '未匹配')
            skip = not manual and verdict == SKIP
            selected = [x.copy() for x in record.get('manual', record.get('suggested', []))]
            message, paused = _check_pages(pos, selected, items, manual)
            # 简历可能隔着工作、项目经历等子表。不得把模型点名的人员当作表内已选人员。
            if not manual and not message and pos['table'] and record.get('verdict') != TEAM:
                people = {x['id'] for x in selected if items[x['id']].get('person')}
                if people:
                    _, confirmed = _people(chapter, pos['table'], None)
                    if any(items[key]['person'] not in confirmed for key in people):
                        message = '请人确认 · 所选证件没有对应的表内人员'
                        selected = []
            if not manual and not message and record.get('confirm'):
                message = '请人确认 · 未满足③同名预填条件'
            if not manual and not message and record.get('prefilled'):
                if not prefill(pos, dict(record, selected=selected), picked, items, scope):
                    message, paused = '③ 选用或资质条件已变化，请重新核对', True
            warning = ''
            if record.get('verdict') == TEAM:
                pos.update(documentTypes=record['documentTypes'], personRows=record['personRows'])
                refs, current, missing = _team(chapter, pos, items)
                if manual:
                    if selected and any(x['id'] not in {d['id'] for d in current} for x in selected):
                        message, paused = '所选证件与表内人员不符，请重新核对', True
                elif refs != record['people']:
                    message, paused = '表内人员已变更，请重新核对', True
                elif current != selected:
                    message, paused = '人员证件已变更，请重新选择', True
                elif missing and not paused:
                    if selected:
                        warning = '部分表内人员缺少对应证件，请核对'
                    else:
                        message = '请核对表内人员和已确认证件'
            if record.get('verdict') == CASES:
                pos.update(caseAnchors=record['caseAnchors'], invoice=record['invoice'])
                if 'caseRows' in record:
                    pos['caseRows'] = record['caseRows']
                pos['casePreviews'] = _case_previews(pos, items)
                refs, current, issues = _cases(chapter, pos, pos['casePreviews'])
                issue = '；'.join(issues)
                allowed = {x['id'] for x in current}
                if manual:
                    if any(x['id'] not in allowed for x in selected):
                        message, paused = '所选证明与表内业绩不符，请重新核对', True
                elif refs != record['cases'] or current != selected:
                    message, paused = issue or '表内业绩或证明已变更，请重新核对', True
                elif not refs or len(current) + len(issues) != len(refs):
                    message = '请核对表内业绩和已确认的合同'
                elif not selected:
                    message = issue
                if selected and not message:
                    warning = issue
            usable = bool(selected) and not message
            if usable and not warning:
                warning = originals.finance_warning(pos['raw'], selected, items)
            labels = [items[x['id']]['title'] + ' 第' + '、'.join(map(str, x['pages'])) + '页'
                      + ((' · 附发票' if items[x['id']].get('invoices') else ' · 缺发票') if x['invoice'] else '')
                      for x in selected if x['id'] in items and items[x['id']]['token'] == x['token']]
            expired = [items[x['id']]['title'] for x in selected if usable and items[x['id']].get('expired')]
            lack_bill = usable and any(x['invoice'] and not items[x['id']]['invoices'] for x in selected)
            status = message or ('已留空' if manual and not selected else '本主体 · 已确认' if usable else
                                 INVALID + '，请人工选择' if verdict == INVALID else verdict)
            suggestion = '；'.join(items[x['id']]['title'] + ' 第' + '、'.join(map(str,x['pages'])) + '页'
                                  for x in record.get('suggested', []) if x['id'] in items and items[x['id']]['token'] == x['token'])
            pos.update(signature=signature, suggestion=suggestion, template=record.get('template', ''), verdict=verdict,
                       answerLine=record.get('answerLine', ''),
                       selected=selected, manual=manual, prefilled=usable and not manual and record.get('prefilled', False),
                       labels=labels, status=status, paused=paused, expired=expired, missingInvoice=lack_bill,
                       usable=usable, skip=skip, warning=warning)
            slot.original = pos
            slot.blank = manual and not selected
            slot.key = pos['id']
            if usable:
                slot.value = '（原位附：' + '；'.join(labels) + '）'
                if warning:
                    slot.value += '（' + warning + '）'
            chapter.originals.append(pos)
            chapter.materials = items


def prepare_edits(pr, data, edits, next_cells):
    from .fill_tables import chapter_fills
    from .library_manage import _mapping
    edits = _mapping(edits)
    if not edits and not any(r['verdict'] in (TEAM, CASES) for r in data['originals']):
        return None
    records = pr.read_json(*FILE, default={})
    by_id = {p['id']:p for p in data['originals']}
    items = _options(pr, binding.Scope(pr))
    for key, edit in edits.items():
        edit = _mapping(edit)
        p = by_id.get(key)
        old = records.get(key, {})
        if p and (old.get('signature') != p['signature'] or old.get('verdict') != p['verdict']):
            old = {}
        if not p or edit.get('signature') != p['signature'] or edit.get('expected') != old.get('manual'):
            raise ValueError('原件位置或选用已变化，请刷新后核对。')
        if not old:
            keys = ('id', 'chapter', 'line', 'start', 'end', 'raw', 'heading', 'context', 'table', 'tableName', 'signature')
            records[key] = dict({k: p[k] for k in keys}, suggested=[], verdict=p['verdict'])
        r = records[key]
        if edit.get('restore'):
            r.pop('manual', None)
            continue
        selected = edit.get('selected')
        if not isinstance(selected, list) or any(not isinstance(x, dict) or not isinstance(x.get('id'), str)
                or not isinstance(x.get('pages'), list) or not isinstance(x.get('token'), str)
                or type(x.get('invoice')) is not bool for x in selected):
            raise ValueError('请选择原件和页码，或明确留空。')
        issue, _ = _check_pages(p, selected, items, True)
        if issue:
            raise ValueError(issue)
        r['manual'] = selected
    linked = [r for k, r in records.items()
              if k in by_id and r['signature'] == by_id[k]['signature'] and by_id[k]['verdict'] in (TEAM, CASES)]
    if linked:
        scoped = chapter_fills(pr, pr.read_json('out', 'chapters.json'), {}, (), (), next_cells, bind_originals=False)
        for r in linked:
            chapter = scoped[r['chapter']]
            if r['verdict'] == CASES:
                field = 'cases'
                refs, selected, _ = _cases(chapter, r, _case_previews(r, items))
                if r['id'] in edits and any(x['id'] not in {d['id'] for d in selected} for x in r.get('manual', [])):
                    raise ValueError('请先在对应表格中选择该业绩。')
            else:
                field = 'people'
                refs, selected, _ = _team(chapter, r, items)
                if r['id'] in edits and any(x['id'] not in {d['id'] for d in selected} for x in r.get('manual', [])):
                    raise ValueError('所选证件与表内人员、角色或证件种类不符。')
            if refs != r[field] or edits.get(r['id'], {}).get('restore'):
                r[field], r['suggested'] = refs, selected
    return records
