"""补填、成品和逐章批注的项目接口。"""
from __future__ import annotations

import re
from collections import Counter
from decimal import Decimal
from difflib import SequenceMatcher
from uuid import uuid4

from . import assemble, binding, build, credentials, engine, finance_fill, interpret, library, library_manage, paragraph_check, wiki
from .binding import ROLE_PEOPLE
from . import originals as original_docs, placement as original_positions
from .fill_tables import CASE_AMOUNT, TABLE_FILLS, chapter_fills, table_blocks
from .project import Project
from .steps import task_doc
from .written import (LEDGER_TAG, STRICT_TAG, tag_errors, placeholders, chapter_digest, known_brackets,
                      paragraphs, word_category, word_only)

QUERIES = ('fill', 'document')
MUTATIONS = ('save-fill', 'propose-fill', 'start-check', 'edit-document', 'check-action',
             'chapter-rewrite', 'undo-chapter-rewrite', 'locate-chapter')
BODIES = ('out', 'chapters.json')
CHECKS = ('out', 'check.json')
FILLS = ('out', 'fill.json')
BLANKS = ('out', 'blanks.json')
EDITS = ('out', 'document-edits.json')
PROPOSED = ('out', 'fill-proposed.json')
COMPANY = re.compile(r'^(?:单位|供应商|投标人|法定代表人|开户银行|注册地址|办公地址|营业执照|统一社会信用代码|注册资本|组织结构|电传|增值税专用发票开票信息|管理体系认证名称|其他荣誉)')
PEOPLE = {'项目负责人姓名': '姓名', '学历': '学历', '职称': '职称', '从业年限': '从业年限',
          '履历和业绩概述': '履历和业绩概述'}
SENTENCE_END = re.compile(r'[。！？!?]+[”’」』）)]*')


def _outline(pr):
    return pr.read_json('out', 'outline.json', default={}).get('volumes', [])


def _chapter(pr, cid):
    for volume in _outline(pr):
        for chapter in volume['chapters']:
            if chapter['id'] == cid:
                return chapter
    raise ValueError('找不到这一章。')


def _body(pr, cid):
    body = pr.read_json(*BODIES, default={}).get(cid)
    if not isinstance(body, str):
        raise ValueError('本章还没有正文。')
    return body


def _stage_busy(st):
    return (any(st['steps'][name]['status'] == 'active' for name in ('write', 'check'))
            or _downstream_leased(st))


def _downstream_leased(st):
    return any(task['status'] == 'leased' for name in ('holes', *engine.REVIEW_STEPS)
               for task in st['steps'][name]['tasks'].values())


def _editable(pr, st):
    return (st['steps']['write']['status'] == 'done' and not pr.meta()['archived']
            and not _stage_busy(st) and st.get(engine.EDIT_STEP, {}).get('status') != 'running')


def _touch(st):
    st['document_revision'] = st.get('document_revision', 0) + 1


def _safe_unit_field(key):
    return (not word_only(key) and not library_manage._blocked(key)
            and (key in (*build.BIDDER_FIELDS, *library_manage.PROFILE_FIELDS)
                 or COMPANY.search(key) is not None))


def _rows(line):
    return [cell.strip().replace(r'\|', '|') for cell in re.split(r'(?<!\\)\|', line.strip().strip('|'))]


def _team(chapters):
    roles = []
    for body in chapters.values():
        if not isinstance(body, str) or not re.search(r'人员组成表|项目团队表|团队人员配置表|项目管理团队', body):
            continue
        headers = []
        for line in body.splitlines():
            if not line.lstrip().startswith('|'):
                headers = []
                continue
            row = _rows(line)
            if '姓名' in row and any(re.search(r'岗位|角色|职责|任务', cell) for cell in row):
                headers = row
                continue
            if len(row) != len(headers) or not headers:
                continue
            name = row[headers.index('姓名')]
            placeholder = re.fullmatch(r'【([^【】]+)姓名】', name)
            column = next((i for i, cell in enumerate(headers) if re.search(r'岗位|角色|职责|任务', cell)), None)
            role = placeholder[1] if placeholder else re.split(r'[，,；;。]', row[column], maxsplit=1)[0]
            if name and role and '【' not in role and not role.startswith('-') and role not in roles:
                roles.append(role)
    return roles


def _group(key, roles, row_people):
    if word_only(key):
        return 'Word 中填写'
    if build.BIDDER_ALIASES.get(key, key) == '日期':
        return '投标日期'
    if build.from_library(key):
        return '单位信息'
    if key in PEOPLE and roles and not row_people:
        return '项目负责人'
    if not row_people and any(key in {role + suffix for suffix in PEOPLE.values()} for role in roles if role != '项目负责人'):
        return '实施团队'
    if _safe_unit_field(key):
        return '单位信息'
    return 'chapter'


def _profile(pr):
    selected = library.subject_for(pr.meta()['bidder']) or (None, {})
    return selected[1].get('投标人名称'), {**library.profile_details(selected[0]), **selected[1]}


def fill_page(pr, st):
    bodies = pr.read_json(*BODIES, default={})
    chapters = {c['id']: c for v in _outline(pr) for c in v['chapters']}
    blanks = set(pr.read_json(*BLANKS, default=[]))
    values = build.bidder_info(pr)
    saved = pr.read_json(*TABLE_FILLS, default={})
    scoped = chapter_fills(pr, bodies, values, blanks, known_brackets(pr), saved)
    counts = {cid: chapter.pending() for cid, chapter in scoped.items()}
    tables = [table for chapter in scoped.values() for table in chapter.tables]
    originals = [{**pos, 'title': chapters.get(cid, {}).get('title', cid)}
                 for cid, chapter in scoped.items() for pos in chapter.originals]
    options = next(([original_docs.public_item(x) for x in ch.materials.values()]
                    for ch in scoped.values() if ch.originals), [])
    for table in tables:
        for row in table['rows']:
            for cell in row['cells']:
                cell['slots'] = [s for s in cell['slots'] if not scoped[table['chapter']].cells[s['id']].original]
    stored = pr.read_json(*FILLS, default={})
    roles = _team(bodies)
    row_people = any(table['kind'] == 'person' for table in tables)
    subject, profile = _profile(pr)
    fields = {}
    titles = {cid: row['title'] for cid, row in chapters.items()}
    for cid, chapter in scoped.items():
        prose = [slot for slots in chapter.slots.values() for slot in slots
                 if not slot.auto and not slot.original and slot.key not in chapter.cells]
        by_name = {slot.field: slot for slot in prose}
        for key, amount in Counter(slot.field for slot in prose).items():
            slot = by_name[key]
            group = _group(key, roles, row_people)
            row = fields.setdefault(key, {'field': key, 'group': group, 'chapters': {}, 'count': 0,
                                          'blank': key in blanks, 'word_only': bool(slot.word), 'word': slot.word,
                                          'value': slot.value,
                                          **({'category': 'finance', 'finance': slot.finance} if slot.finance else {}),
                                          'bound': build.from_library(key),
                                          'from_library': bool(build.from_library(key) and values.get(key)) or (
                                              group == '单位信息' and key not in stored and key in profile and profile[key] == values.get(key)),
                                          'can_store': bool(subject and group == '单位信息' and not build.from_library(key))})
            row['chapters'][cid] = amount
            row['count'] += counts.get(cid, {}).get(key, 0)
    for row in fields.values():
        if row['group'] == 'chapter':
            row['home'] = max(row['chapters'], key=row['chapters'].get)
    proposals = {key: value for key, value in pr.read_json(*PROPOSED, default={}).items()
                 if key in fields and not fields[key]['value'] and not fields[key]['word_only'] and not fields[key]['bound']}
    with library.library_lock(read_only=True):
        from . import intake
        scope = binding.Scope(pr)
        cases = intake.cases(scope.bidder)
        people = intake.people(scope.bidder, cases, credentials.bid_day(pr))
        role_people = pr.read_json(*ROLE_PEOPLE, default={})
        for role, entry in role_people.items():
            if entry.get('source'):
                placement = scope.describe(entry['source'])
                role_people[role] = {'placement': placement, **({} if placement['paused'] else entry)}
    personnel_entries = {no for chapter in chapters.values() if re.search(r'团队|人员|项目管理', chapter['title'])
                         for no in chapter.get('entries', [])}
    requirements = [row['summary'] for row in pr.read_json('out', 'ledger.json', default=[])
                    if row['no'] in personnel_entries and ('评分' in row['types'] or '资格' in row['types']
                                                          or re.search(r'团队|人员|岗位|证书|从业', row['summary']))]
    stale = {cid: chapter.stale for cid, chapter in scoped.items() if chapter.stale}
    stale.update(Counter(key.split(':', 1)[0] for key in saved if key.split(':', 1)[0] not in scoped))
    return {'ready': bool(bodies), 'editable': st['steps']['write']['status'] == 'done' and not pr.meta()['archived'],
            'revision': st['revision'], 'fields': list(fields.values()), 'roles': roles,
            'count': sum(sum(row.values()) for row in counts.values()),
            'field_count': len(set(key for row in counts.values() for key in row)),
            'chapters': sorted(({'id': cid, 'title': titles.get(cid, cid), 'count': sum(counts[cid].values())}
                                for cid, chapter in scoped.items() if chapter.slots), key=lambda c: -c['count']),
            'tables': [{**table, 'title': titles.get(table['chapter'], table['chapter'])} for table in tables],
            'invalidated': [{'id': cid, 'title': titles.get(cid, cid), 'count': count} for cid, count in stale.items()],
            'people': people, 'cases': cases, 'stored': list(stored), 'resume_requirements': requirements, 'proposed': proposals,
            'role_people': role_people, 'originals': originals, 'originalOptions': options, **scope.page()}


def _fill_value(key, value, *, table_cell=False):
    limit = 12000 if re.search(r'履历|主要经历|工作经历', key) else 2000
    return library_manage._text(value, limit=limit, multiline=table_cell or limit == 12000)


def _prepare_people(people):
    prepared = []
    seen = set()
    for row in people:
        fields = library_manage._mapping(row.get('fields'))
        values = {key: library_manage._text(fields.get(key, ''), limit=800) for key in library_manage.PEOPLE_FIELDS}
        name = library_manage.component(values['姓名'])
        if name in seen or library_manage._record('人员', name):
            raise ValueError(f'资料库已有人名“{name}”，请在人员页更新现有档案。')
        seen.add(name)
        prepared.append({'fields': values, 'roles': library_manage._strings(row.get('roles', [])),
                         'bio': library_manage._text(row.get('bio', ''), limit=12000, multiline=True),
                         'certificates': []})
    return prepared


def _save_cells(data, saved, edits, all_blank, scope):
    cells = {slot['id']: (table['revision'], table['kind'], slot)
             for table in data['tables'] for row in table['rows'] for cell in row['cells'] for slot in cell['slots']}
    amounts = {slot['id']: label for table in data['tables'] if table['kind'] == 'case'
               for row in table['rows'] for cell in row['cells']
               if CASE_AMOUNT.fullmatch(label := re.sub(r'[\s*]', '', cell['label']))
               for slot in cell['slots']}
    updates = {}
    for key, edit in library_manage._mapping(edits).items():
        edit = library_manage._mapping(edit)
        revision, kind, slot = cells.get(key, (None, None, None))
        if slot is None or edit.get('revision') != revision:
            raise ValueError('表格正文已变化，请刷新后重新核对行列。')
        if edit.get('expected') != {'value': slot['value'], 'blank': slot['blank']}:
            raise ValueError('表格单元格已修改，请刷新后再保存。')
        if slot['bound'] and ('value' in edit or edit.get('source')):
            raise ValueError('主体资料请回档案或项目设置核对。')
        if 'value' in edit and slot['word']:
            raise ValueError('此单元格不可补填，请在 Word 中核对。')
        value = _fill_value(slot['field'], edit['value'], table_cell=True) if 'value' in edit else slot['value']
        if slot.get('finance') and 'value' not in edit and edit.get('blank'):
            value = ''
        blank = edit.get('blank', slot['blank'] and not value)
        if not isinstance(blank, bool) or value and blank:
            raise ValueError('表格填写或留空参数无效。')
        ref = None
        if edit.get('source'):
            if kind not in ('case', 'person') or not value:
                raise ValueError('请选择可补填的资料位置。')
            ref = scope.select(edit['source'], ('业绩',) if kind == 'case' else ('人员',))
            if key in amounts:
                rec = scope.lookup('业绩', ref['id'])['recognition']
                yuan = credentials.values(rec).get('合同金额')
                scale = 4 if '万元' in amounts[key] else 0
                if (not yuan or not re.fullmatch(rf'\d+(?:\.\d{{1,{2 + scale}}})?', value)
                        or Decimal(value) != Decimal(yuan).scaleb(-scale)):
                    raise ValueError('合同金额与所选业绩的原值或表头单位不符，请按原件精确到分。')
        updates[key] = (value, blank, ref)
    next_saved = dict(saved)
    changes = []
    for key, (revision, kind, slot) in cells.items():
        old_ref = (slot['placement'] or {}).get('source')
        value, blank, ref = updates.get(key, (slot['value'], slot['blank'], old_ref))
        blank = blank or (all_blank and not value and not old_ref)
        # 显式手填即使恰好等于当前报表值，也应保留。未编辑的计算值永不写入项目。
        override = slot.get('finance') and value and not slot['finance'].get('manual') and 'value' in edits.get(key, {})
        if not override and (value, blank, ref) == (slot['value'], slot['blank'], old_ref):
            continue
        if value or blank:
            next_saved[key] = {'revision': revision, 'value': value, 'blank': blank}
            if ref:
                next_saved[key]['source'] = ref
        else:
            next_saved.pop(key, None)
        chapter, table, row, column, *occurrence = key.split(':')
        changes.append({'chapter': chapter, 'table': int(table), 'row': int(row), 'column': int(column),
                        **({'slot': int(occurrence[0])} if occurrence else {}), 'field': slot['field'],
                        '已填写': bool(value), '留空': blank})
    return next_saved, changes


def save_fill(pr, st, form):
    data = fill_page(pr, st)
    if not data['editable']:
        raise ValueError('分章写作完成后才能保存补填。')
    fields = {row['field']: row for row in data['fields']}
    incoming = library_manage._mapping(form.get('values', {}))
    expected = library_manage._mapping(form.get('expected', {}))
    saved_cells = pr.read_json(*TABLE_FILLS, default={})
    switches = library_manage._mapping(form.get('financeOff', {}))
    off = pr.read_json(*finance_fill.OFF, default={})
    tables = {t['id']: t for t in data['tables'] if 'financeOff' in t}
    for key, edit in switches.items():
        table = tables.get(key)
        edit = library_manage._mapping(edit)
        if (not table or table['revision'] != edit.get('revision') or type(edit.get('off')) is not bool
                or table['financeOff'] == edit['off']):
            raise ValueError('财务表格已修改，请刷新后再保存。')
        if edit['off']:
            off[key] = table['revision']
        else:
            off.pop(key, None)
    scope = binding.Scope(pr)
    next_cells, cell_changes = _save_cells(data, saved_cells, form.get('tableEdits', {}), form.get('allBlank') is True, scope)
    original_edits = dict(library_manage._mapping(form.get('originalEdits', {})))
    if form.get('allBlank') is True:
        for pos in data['originals']:
            if not (pos['usable'] or pos['skip'] or pos['manual'] or pos['paused'] or
                    pos['selected'] or pos['verdict'] == original_positions.TEAM and cell_changes):
                original_edits.setdefault(pos['id'], dict(signature=pos['signature'], selected=[]))
    positions = original_positions.prepare_edits(pr, data, original_edits, next_cells)
    set_blanks, undo = form.get('blanks', []), form.get('undo', [])
    if not all(isinstance(rows, list) and all(isinstance(key, str) and key in fields for key in rows)
               for rows in (set_blanks, undo)):
        raise ValueError('待补字段已经变化，请刷新。')
    values = pr.read_json(*FILLS, default={})
    blanks = set(pr.read_json(*BLANKS, default=[]))
    old_blanks = set(blanks)
    subject_values, changes = {}, {}
    for key, value in incoming.items():
        if build.from_library(key):
            raise ValueError('主体资料请回档案或项目设置核对。')
        if key not in fields or fields[key]['word_only']:
            raise ValueError('此字段不可补填，请在 Word 中核对。')
        if key in expected and expected[key] != fields[key]['value']:
            raise ValueError(f'“{key}”已修改，请刷新后再保存。')
        value = _fill_value(key, value)
        old = fields[key]['value']
        if value and form.get('store') is True and fields[key]['can_store']:
            subject_values[key] = value
        if value:
            values[key] = value
            blanks.discard(key)
        elif key in values:
            values.pop(key)
        if value != old or key in subject_values:
            changes[key] = {'已填写': bool(value), '已存资料库': key in subject_values}
    blanks.update(set_blanks)
    blanks.difference_update(undo)
    if form.get('allBlank') is True:
        next_values = {key: val for key, val in build.bidder_info(pr).items()
                       if key not in data['stored'] or key in values}
        next_values.update(values)
        for alias, key in build.BIDDER_ALIASES.items():
            if key in values and alias not in values:
                next_values[alias] = values[key]
        blanks.update(key for key, row in fields.items() if row['word_only'] or not next_values.get(key)
                      and not (row.get('finance') and row['value'] and key not in incoming))
    role_people = pr.read_json(*ROLE_PEOPLE, default={})
    next_roles = dict(role_people)
    for role, entry in library_manage._mapping(form.get('rolePeople', {})).items():
        if role not in data['roles'] and not (role == '项目负责人' and any(r['group'] == role for r in fields.values())):
            raise ValueError('项目团队岗位已变化，请刷新后再保存。')
        entry = library_manage._mapping(entry)
        person = library_manage._mapping(entry.get('fields', {}))
        fields_for_role = {key: library_manage._text(person.get(key, ''), limit=800) for key in library_manage.PEOPLE_FIELDS}
        bio = library_manage._text(entry.get('bio', ''), limit=12000, multiline=True)
        if entry.get('remove'):
            next_roles.pop(role, None)
            for key in role_people.get(role, {}).get('keys', []):
                values.pop(key, None)
            continue
        next_roles[role] = {'fields': fields_for_role, 'bio': bio}
        if entry.get('source'):
            ref = scope.select(entry['source'], ('人员',))
            next_roles[role]['source'] = ref
    for role, entry in next_roles.items():
        if entry.get('source'):
            allowed = set(PEOPLE) if role == '项目负责人' else {role + suffix for suffix in PEOPLE.values()}
            next_roles[role] = {**entry, 'keys': sorted(allowed.intersection(values))}
    people = form.get('people', [])
    if not isinstance(people, list) or any(not isinstance(row, dict) for row in people):
        raise ValueError('人员参数无效。')
    if subject_values or people:
        with library.library_lock():
            additions = _prepare_people(people)
            if subject_values:
                library_manage._save_profile({'subject': _profile(pr)[0], 'fields': subject_values})
            for entry in additions:
                library_manage._save_record('人员', {**entry, 'owner': scope.bidder}, {})
    previous = pr.read_json(*FILLS, default={})
    if values != previous:
        pr.write_json(values, *FILLS)
        from .lots import shared_answers
        private = {k for entry in next_roles.values() for k in entry.get('keys', [])}
        shared_answers(pr, {build.BIDDER_ALIASES.get(k, k): v for k, v in values.items() if k not in private})
    if blanks != old_blanks:
        pr.write_json(sorted(blanks), *BLANKS)
    if positions is not None and positions != pr.read_json(*original_positions.FILE, default={}):
        pr.write_json(positions, *original_positions.FILE)
    if next_cells != saved_cells:
        pr.write_json(next_cells, *TABLE_FILLS)
    if switches:
        pr.write_json(off, *finance_fill.OFF)
    proposed = pr.read_json(*PROPOSED, default={})
    remaining = {key: val for key, val in proposed.items() if key not in incoming and key not in blanks}
    if proposed != remaining:
        pr.write_json(remaining, *PROPOSED)
    if next_roles != role_people:
        pr.write_json(next_roles, *ROLE_PEOPLE)
    if switches or original_edits or changes or cell_changes or old_blanks != blanks or people or previous != values or proposed != remaining or next_roles != role_people:
        interpret.record(pr, 'fill', '待补信息', {'留空': sorted(old_blanks)},
                         {'action': '保存补填', 'fields': changes, '留空': sorted(blanks),
                          'cells': cell_changes, '财务表停填': {k: e['off'] for k, e in switches.items()},
                          '原件位置': list(original_edits), '人员入库数': len(people), '更新的岗位': sorted(form.get('rolePeople', {}))})
        _touch(st)
    return {'saved': True}


def propose_fill(pr, st, form):
    data = fill_page(pr, st)
    if not data['editable']:
        raise ValueError('分章写作完成后才能提出补填草稿。')
    fields = {row['field'] for row in data['fields'] if row['count'] and not row['word_only'] and not row['bound']}
    incoming = library_manage._mapping(form.get('values'))
    if not incoming or set(incoming) - fields:
        raise ValueError('请使用项目当前待补字段的准确名称。')
    proposals = pr.read_json(*PROPOSED, default={})
    proposals.update({key: _fill_value(key, value) for key, value in incoming.items()})
    pr.write_json(proposals, *PROPOSED)
    _touch(st)
    return {'fields': list(incoming), 'status': '待用户在补填页确认'}


def _sentences(line):
    """保留句尾台账标记。表格、标题和图片行作为一个编辑单元。"""
    if line.lstrip().startswith(('|', '#', '![')):
        return [line]
    rows, start = [], 0
    for match in SENTENCE_END.finditer(line):
        if line.rfind('【', start, match.end()) > line.rfind('】', start, match.end()):
            continue
        end = match.end()
        while tag := LEDGER_TAG.match(line, end):
            end = tag.end()
        rows.append(line[start:end])
        start = end
    if line[start:]:
        rows.append(line[start:])
    return rows or [line]


def _review(pr):
    current = pr.read_json('out', 'review.json')
    if isinstance(current, dict):
        return current
    # 旧项目的已发布审查视图可能没有对应的 out/review.json。
    path = pr.p('out', 'views', '12-审查结果.md')
    if path.is_file():
        rows = {}
        for line in path.read_text('utf-8').splitlines():
            cells = [value.strip() for value in line.strip('|').split('|')]
            if len(cells) == 6 and re.fullmatch(r'R\d{3,}', cells[0]):
                rows[cells[0]] = {'result': cells[3], 'reason': cells[4], 'where': cells[5]}
        if rows:
            return rows
    runs = sorted(pr.p('out').glob('run*/review.json'), key=lambda path: (path.stat().st_mtime_ns, path.parent.name), reverse=True)
    return pr.read_json('out', runs[0].parent.name, 'review.json', default={}) if runs else {}


def _check_rows(checks, cid):
    return [{**row, 'index': index} for index, row in enumerate(checks.get(cid, []))
            if row['status'] == 'open']


def _review_by_chapter(pr, chapter_by_id, ledger):
    result = {}
    for no, row in _review(pr).items():
        if row.get('result') != '不满足' or no not in ledger:
            continue
        where = row.get('where', '')
        cid = where if where in chapter_by_id else next(
            (key for key, chapter in chapter_by_id.items() if no in chapter.get('entries', [])), None)
        if cid in chapter_by_id:
            result.setdefault(cid, []).append((no, row))
    return result


def _blank_groups(body, chapter, totals):
    groups = []
    for number, (index, _) in enumerate(paragraphs(body), 1):
        for slot in chapter.slots.get(index, ()):
            if not slot.pending:
                continue
            table = slot.key.split(':')[1] if slot.key in chapter.cells else ''
            field = slot.key
            if (not groups or number > groups[-1]['paras'][1] + 1
                    or len(groups[-1]['fields']) == 4 and field not in groups[-1]['fields']
                    or groups[-1]['bound'] != build.from_library(slot.field)
                    or groups[-1]['word'] != slot.word or groups[-1]['table'] != table):
                groups.append({'paras': [number, number], 'kind': '空白', 'source': 'fill',
                               'fields': {}, 'word_only': bool(slot.word), 'word': slot.word,
                               'bound': build.from_library(slot.field), 'cells': {}, 'table': table, 'count': 0})
            group = groups[-1]
            group['paras'][1] = number
            group['fields'][field] = totals[field]
            if table:
                _, _, row, column, *_ = field.split(':')
                group['cells'][field] = {'field': slot.field, 'row': int(row), 'column': int(column)}
            group['count'] += 1
    return groups


def document_page(pr, st, form):
    bodies = pr.read_json(*BODIES, default={})
    volumes = _outline(pr)
    chapters = {c['id']: c for vol in volumes for c in vol['chapters']}
    ledger = {row['no']: row for row in pr.read_json('out', 'ledger.json', default=[])}
    values, blanks, known = build.bidder_info(pr), pr.read_json(*BLANKS, default=[]), known_brackets(pr)
    scoped = chapter_fills(pr, bodies, values, blanks, known)
    counts = {cid: chapter.pending() for cid, chapter in scoped.items()}
    checks = pr.read_json(*CHECKS)
    edits = pr.read_json(*EDITS, default={})
    reviewed = edits.get('reviewed', [])
    review = _review_by_chapter(pr, chapters, ledger)
    check_step = st['steps']['check']
    check_status = engine._counts(check_step)
    check_progress = {'active': check_step['status'] == 'active', 'ready': checks is not None,
                      'total': sum(task.get('retry_from') is None for task in check_step['tasks'].values()),
                      'done': len({task.get('chapter') for task in check_step['tasks'].values()
                                   if task['status'] == 'gave_up' or (task['status'] == 'done' and not task.get('missing'))}),
                      'failed': check_status['gave_up']}
    totals = Counter()
    for row in counts.values():
        totals.update(row)
    blank_groups = {key: _blank_groups(body, scoped[key], totals) for key, body in bodies.items()}
    rows = {}
    for key, chapter in chapters.items():
        row = counts.get(key, {})
        rows[key] = {'id': key, 'title': chapter['title'], 'form': chapter['form'], 'written': key in bodies,
                     'count': sum(row.values()), 'checked': key in reviewed,
                     'issues':  (len(blank_groups.get(key, [])) + len(_check_rows(checks or {}, key)) + len(review.get(key, [])))}
    cid = form.get('chapter')
    if cid not in chapters or form.get('writtenOnly') and cid not in bodies and not review.get(cid):
        cid = next((key for key in chapters if key in bodies), next(iter(chapters), None))
    chapter = chapters.get(cid)
    detail = None
    if chapter is not None:
        raw = bodies.get(cid, '')
        active = scoped.get(cid)
        slots = paragraphs(raw)
        lines = []
        chapter_entries = dict.fromkeys([*chapter.get('refs', []), *chapter.get('entries', [])])
        found_refs = {}
        for number, (index, line) in enumerate(slots, 1):
            refs = [no for match in LEDGER_TAG.findall(line) for no in re.findall(r'R\d{3,}', match) if no in ledger]
            for no in refs:
                found_refs.setdefault(no, number)
                chapter_entries.setdefault(no, None)
            table_row = active and index in active.table_lines
            lines.append({'number': number, 'type': 'table' if table_row else
                          'heading' if line.lstrip().startswith('#') else 'text',
                          'sentences': [LEDGER_TAG.sub('', sentence) for sentence in _sentences(line)],
                          'refs': list(dict.fromkeys(refs)),
                          'blanks': [slot.field for slot in active.slots.get(index, ()) if slot.pending],
                          **({'cells': active.display_cells(index)} if table_row else {})})
        issues = _check_rows(checks or {}, cid)
        issues.extend(blank_groups.get(cid, []))
        for no, row in review.get(cid, []):
            para = found_refs.get(no)
            issues.append({'paras': [para, para] if para else [], 'source': 'review', 'kind': '不满足',
                           'ref': no, 'note': row.get('reason', '')})
        issues.sort(key=lambda row: row['paras'] or [len(lines) + 1])
        run = st.get(engine.EDIT_STEP, {})
        previous = edits.get('rewrites', {}).get(cid, {})
        occurrences = [slot for group in active.slots.values() for slot in group] if active else []
        chapter_values = {slot.field: slot.value for slot in occurrences if slot.value and slot.key == slot.field}
        facts = pr.read_json('out', 'facts.json', default={})
        known_values = {facts.get(key, {}).get('value', '') for key in ('项目名称', '项目编号')}
        known_values.update(values.get(key, '') for key in ('投标人名称', '法定代表人'))
        visible_values = {value for value in known_values if value and len(value) >= 2 and value != '未找到'}
        detail = {**rows[cid], 'revision': chapter_digest(raw), 'paragraphs': lines, 'issues_list': issues,
                  'editable': _editable(pr, st) and cid in bodies, 'values': chapter_values,
                  'known': list(known), 'known_values': sorted(visible_values, key=lambda value: (-len(value), value)),
                  'fields': list(dict.fromkeys(slot.field for slot in occurrences if slot.pending)),
                  'filled': sum(bool(slot.value) for slot in occurrences) + sum(raw.count(value) for value in visible_values),
                  'invalidated': active.stale if active else 0,
                  'entries': {no: ledger[no] for no in chapter_entries if no in ledger},
                  'template': [chapter['template'], chapter.get('template_end') or chapter['template']] if chapter.get('template') else [],
                  'rewriting': run.get('status') if run.get('chapter') == cid else None,
                  'can_undo': bool((run.get('chapter') != cid or run.get('status') != 'running')
                                   and previous.get('after') == chapter_digest(raw))}
        if form.get('withSource'):
            units = pr.units() if pr.p('parse', 'units.jsonl').is_file() else []
            refs = {ref for row in detail['entries'].values() for ref in row.get('refs', [])}
            template = detail['template']
            detail['source'] = {'units': [row for row in units if row['id'] in refs
                                          or template and int(template[0][1:]) <= int(row['id'][1:]) <= int(template[1][1:])],
                                'chapters': [{key: row[key] for key in ('no', 'title')} for row in pr.chapters() or []]}
    return {'revision': st['revision'], 'volumes': [{'name': vol['name'], 'chapters': [rows[c['id']] for c in vol['chapters']]}
                                                   for vol in volumes],
            'written': len(bodies), 'count': sum(sum(row.values()) for row in counts.values()),
            'chapter': detail, 'check': check_progress}


def start_check(pr, st):
    current = st['steps']['check']
    if st['steps']['write']['status'] != 'done' or pr.meta()['archived']:
        raise ValueError('分章写作完成后才能检查。')
    if st.get(engine.EDIT_STEP, {}).get('status') == 'running' or _downstream_leased(st):
        raise ValueError('请等待当前步骤结束后再补查。')
    if current['status'] == 'active':
        return {'step': 'check'}
    if current['status'] == 'done' and pr.p(*CHECKS).is_file():
        if not any(task['status'] == 'gave_up' for task in current['tasks'].values()):
            raise ValueError('逐段检查已经完成。')
        # 保留已完成的模型结果，只重新排队失效的答案。
        for tid, task in current['tasks'].items():
            if task['status'] == 'gave_up':
                task.update(status='pending', attempt=1)
                current['results'].pop(tid, None)
        current['status'] = 'active'
        return {'step': 'check'}
    backfill = st['steps']['holes']['status'] != 'waiting'
    current = {'status': 'active', 'tasks': {}, 'results': {}, 'backfill': backfill}
    st['steps']['check'] = current
    run = uuid4().hex[:10]
    for task in paragraph_check.tasks(pr):
        engine._new_task(pr, 'check', current, f'{task["id"]}-{run}', task)
    pr.log('step_start', step='check', tasks=len(current['tasks']))
    engine._finish(pr, st, engine.STEP_BY_NAME['check'], current, [])
    return {'step': 'check'}


def _update_checks(pr, cid, old, new, resolved=None):
    checks = pr.read_json(*CHECKS)
    if checks is None:
        return
    old_lines = [row for _, row in paragraphs(old)]
    new_lines = [row for _, row in paragraphs(new)]
    mapping = {}
    for tag, a, b, c, d in SequenceMatcher(None, old_lines, new_lines, autojunk=False).get_opcodes():
        if tag == 'equal' or tag == 'replace' and b - a == d - c:
            mapping.update(zip(range(a + 1, b + 1), range(c + 1, d + 1)))
    mapped = []
    for index, row in enumerate(checks.get(cid, [])):
        a, b = row['paras']
        if all(i in mapping for i in range(a, b + 1)):
            mapped.append({**row, 'paras': [mapping[a], mapping[b]],
                           'status': 'done' if resolved == index else row['status']})
    fresh = paragraph_check.program(new)
    for row in fresh:
        for prev in mapped:
            if prev['source'] == 'program' and prev['kind'] == row['kind'] and prev['paras'] == row['paras']:
                row['status'] = prev['status']
                break
    fresh.extend(row for row in mapped if row['source'] == 'ai' or row['status'] == 'done'
                 and not any((row['source'], row['kind'], row['paras']) == (p['source'], p['kind'], p['paras']) for p in fresh))
    checks[cid] = sorted(fresh, key=lambda row: row['paras'])
    pr.write_json(checks, *CHECKS)


def _save_body(pr, st, cid, old, new, resolved=None, *, raw_body=None):
    bodies = pr.read_json(*BODIES)
    raw_path = ('out', 'chapters_raw.json')
    raw = pr.read_json(*raw_path, default={})
    raw_before = dict(raw)
    checks = pr.read_json(*CHECKS)
    edits = pr.read_json(*EDITS, default={})
    edits_before = dict(edits)
    bodies[cid] = new
    # 改过的正文已经展开了资料原文，不再是写作稿。保留写作稿会让回写时再放入一遍资料。
    if raw_body is None:
        raw.pop(cid, None)
    else:
        raw[cid] = raw_body
    try:
        pr.write_json(bodies, *BODIES)
        pr.write_json(raw, *raw_path)
        _update_checks(pr, cid, old, new, resolved)
        edits['reviewed'] = [key for key in edits.get('reviewed', []) if key != cid]
        pr.write_json(edits, *EDITS)
        assemble.run_assemble(pr, draft=True, chapter_draft=cid)
    except Exception:
        bodies[cid] = old
        pr.write_json(bodies, *BODIES)
        pr.write_json(raw_before, *raw_path)
        if checks is not None:
            pr.write_json(checks, *CHECKS)
        pr.write_json(edits_before, *EDITS)
        raise
    _touch(st)


def _guard_edit(pr, st, form):
    cid = form.get('chapter')
    chapter = _chapter(pr, cid)
    if chapter['form'] == '原件' or not _editable(pr, st):
        raise ValueError('本章当前不可编辑，请等待正在运行的步骤结束。')
    body = _body(pr, cid)
    if form.get('revision') != chapter_digest(body):
        raise ValueError('本章正文已变化，请刷新后再操作。')
    return cid, chapter, body


def _patch(body, patches):
    lines = body.splitlines(keepends=True)
    slots = paragraphs(body)
    for patch in patches:
        no, sentence = patch.get('para'), patch.get('sentence')
        if type(no) is not int or not 1 <= no <= len(slots):
            raise ValueError('段号无效。')
        line_index = slots[no - 1][0]
        line = lines[line_index].rstrip('\r\n')
        ending = lines[line_index][len(line):]
        parts = _sentences(line) if sentence is not None else [line]
        if sentence is None:
            sentence = 0
        if type(sentence) is not int or not 0 <= sentence < len(parts):
            raise ValueError('本句已变化，请刷新。')
        value = library_manage._text(patch.get('text'), limit=18000)
        if not value:
            raise ValueError('请输入修改后的正文。')
        existing = LEDGER_TAG.findall(parts[sentence])
        if existing:
            value = LEDGER_TAG.sub('', value) + ''.join(f' [{tag}]' for tag in dict.fromkeys(existing))
        leading = re.match(r'^\s*', parts[sentence])[0]
        parts[sentence] = leading + value
        lines[line_index] = ''.join(parts) + ending
    return ''.join(lines)


def _protected_fields(body):
    return sorted(field for _, _, field in placeholders(body) if word_category(field) == 'price')


def _original_price_tables(body):
    lines = body.splitlines()
    return [line.strip() for start, end, _ in table_blocks(lines) for line in lines[start:end]]


def edit_document(pr, st, form):
    action = form.get('action')
    if action in ('bad', 'reviewed'):
        if pr.meta()['archived']:
            raise ValueError('归档项目不可修改。')
        cid = form.get('chapter')
        _chapter(pr, cid)
        body = _body(pr, cid)
        if form.get('revision') != chapter_digest(body):
            raise ValueError('本章正文已变化，请刷新后再操作。')
        edits = pr.read_json(*EDITS, default={})
        if action == 'bad':
            reason = library_manage._text(form.get('reason', ''), limit=2000)
            para, sentence = form.get('para'), form.get('sentence')
            slots = paragraphs(body)
            if para is not None and (type(para) is not int or not 1 <= para <= len(slots)):
                raise ValueError('段号无效。')
            excerpt = body if para is None else slots[para - 1][1]
            if sentence is not None:
                parts = _sentences(excerpt)
                if type(sentence) is not int or not 0 <= sentence < len(parts):
                    raise ValueError('本句已变化，请刷新。')
                excerpt = parts[sentence]
            interpret.record(pr, 'annotate', cid, excerpt, {'action': '标为差样本', '意见': reason})
        else:
            checked = set(edits.get('reviewed', []))
            old = cid in checked
            if old:
                checked.remove(cid)
            else:
                checked.add(cid)
            edits['reviewed'] = sorted(checked)
            pr.write_json(edits, *EDITS)
            interpret.record(pr, 'annotate', cid, old, {'action': '标为已核对', 'checked': not old})
        _touch(st)
        return {'saved': True}
    if action != 'edit':
        raise ValueError('未知的成稿操作。')
    cid, chapter, body = _guard_edit(pr, st, form)
    patches = form.get('patches')
    if not isinstance(patches, list) or not patches or not all(isinstance(patch, dict) for patch in patches):
        raise ValueError('请选择要修改的段落。')
    new = _patch(body, patches)
    if _protected_fields(new) != _protected_fields(body) or (chapter['form'] == '报价'
            and _original_price_tables(new) != _original_price_tables(body)):
        raise ValueError('报价表请在 Word 中核对填写。')
    if body != new:
        _save_body(pr, st, cid, body, new)
        interpret.record(pr, 'annotate', cid, body, {'action': '编辑本章' if len(patches) > 1 else '修改这句', 'body': new})
    return {'saved': True}


def _problem(pr, cid, form):
    index = form.get('index')
    rows = pr.read_json(*CHECKS, default={}).get(cid, [])
    if type(index) is not int or not 0 <= index < len(rows) or rows[index]['status'] != 'open':
        raise ValueError('这条问题已变化，请刷新。')
    row = rows[index]
    if form.get('problem') != {key: row[key] for key in ('paras', 'kind', 'note', 'source')}:
        raise ValueError('这条问题已变化，请刷新。')
    return rows, index


def check_action(pr, st, form):
    cid, _, old = _guard_edit(pr, st, form)
    rows, index = _problem(pr, cid, form)
    row = rows[index]
    method = form.get('action')
    if method not in row['actions'] or method == '改写':
        raise ValueError('该问题不支持这个动作。')
    before = dict(row)
    if method == '顺延编号':
        old_para = row['paras'][0]
        new = paragraph_check.renumber(old, old_para)
        _save_body(pr, st, cid, old, new, index)
        after = {'action': method, 'body': new}
    else:
        row['status'] = 'ignored'
        checks = pr.read_json(*CHECKS)
        checks[cid] = rows
        pr.write_json(checks, *CHECKS)
        _touch(st)
        after = {'action': method, 'status': row['status']}
    interpret.record(pr, 'annotate', cid, before, after)
    return {'saved': True}


def _backup(run):
    return ('out', '_history', f'单章重写-{run["id"]}', 'chapter.json')


def _rewrite_text(body, span):
    if not span:
        return body
    slots = paragraphs(body)
    return '\n'.join(body.splitlines()[slots[span[0] - 1][0]:slots[span[1] - 1][0] + 1])


def start_rewrite(pr, st, form):
    running = st.get(engine.EDIT_STEP, {})
    if running.get('status') == 'running':
        if running.get('chapter') != form.get('chapter'):
            raise ValueError('另一章正在重写，请等待完成。')
        return {'step': engine.EDIT_STEP}
    cid, chapter, body = _guard_edit(pr, st, form)
    opinion = interpret._text(form.get('opinion'), 4000)
    if not opinion:
        raise ValueError('请填写你的意见。')
    span, problem = form.get('paras'), None
    if form.get('index') is not None:
        rows, problem = _problem(pr, cid, form)
        if '改写' not in rows[problem]['actions'] or span != rows[problem]['paras']:
            raise ValueError('该问题不支持改写。')
    if span is not None and (not isinstance(span, list) or len(span) != 2 or any(type(n) is not int for n in span)
                             or not 1 <= span[0] <= span[1] <= len(paragraphs(body))):
        raise ValueError('改写段号无效。')
    target = _rewrite_text(body, span)
    tpl, refs = paragraph_check.evidence(pr, chapter)
    rules = wiki.rules('bid-template' if tpl else 'bid-write', 'write-template' if tpl else 'write-body', pr)
    req = ('只输出选中范围的改写 Markdown，保留原段数、表格结构、已有台账标记。'
           if span else '只输出本章改写后的 Markdown 全文。保留其他段落与已有台账标记。')
    req += '保留报价、税率和金额空白。凡无原文或已知资料依据的值保留占位。不输出解释或代码围栏。'
    parts = [('章节', chapter['title']), ('当前整章正文', body),
             ('招标格式和条款', '\n'.join(row['text'] for row in {r['id']: r for r in [*tpl, *refs]}.values()))]
    if span:
        parts.append(('本次只可改写的正文', target))
    parts.append(('投标人的本次修改意见', opinion))
    run = {'id': uuid4().hex[:12], 'chapter': cid, 'status': 'running', 'span': span, 'problem': problem,
           'before': chapter_digest(body), 'opinion': opinion}
    current = {'status': 'active', 'tasks': {}, 'results': {}}
    run['current'] = current
    engine._new_task(pr, engine.EDIT_STEP, current, run['id'],
                     {'chapter': cid, 'doc': task_doc(rules, parts, req), 'items': re.findall(r'R\d{3,}', ' '.join(LEDGER_TAG.findall(target)))})
    pr.write_json({'body': body, 'raw': pr.read_json('out', 'chapters_raw.json', default={}).get(cid),
                   'checks': pr.read_json(*CHECKS, default={}).get(cid),
                   'checked': cid in pr.read_json(*EDITS, default={}).get('reviewed', [])}, *_backup(run))
    interpret.write_pending(pr, f'单章重写-{run["id"]}', '写作/模板填写.md' if tpl else '写作/正文写作.md',
                            '用户要求按意见重写成稿', '单章重写意见', '人工核对成稿时提出的意见。', '对应章的写作任务。', opinion)
    st[engine.EDIT_STEP] = run
    interpret.record(pr, 'annotate', cid, {'paras': span}, {'action': 'AI 按意见重写', '意见': opinion})
    return {'step': engine.EDIT_STEP}


def rewrite_check(pr, task, text):
    st = engine._read_state(pr)
    run = st[engine.EDIT_STEP]
    cid = task['chapter']
    target = _rewrite_text(_body(pr, cid), run['span'])
    body = re.sub(r'^\s*```(?:markdown|md)?\s*|\s*```\s*$', '', text.strip(), flags=re.I)
    missing = []
    if not body or not paragraphs(body):
        missing.append('正文为空。')
    if run['span'] and len(paragraphs(body)) != len(paragraphs(target)):
        missing.append('请保留选中范围的段数。')
    missing.extend(tag_errors(body))
    missing.extend(f'缺少台账条目 {no}' for no in sorted(set(task['items']) - set(STRICT_TAG.findall(body))))
    if _protected_fields(body) != _protected_fields(target) or (_chapter(pr, cid)['form'] == '报价'
            and _original_price_tables(body) != _original_price_tables(target)):
        missing.append('请保留原报价表。')
    return ({} if missing else {cid: body}), missing


def rewrite_retry(pr, task, missing):
    source = task['id'].split('-r', 1)[0]
    doc = pr.p('tasks', engine.EDIT_STEP, f'{source}.md').read_text('utf-8')
    return {**task, 'doc': doc + '\n\n# 请核对后重新提交\n\n' + '\n'.join(missing)}


def finish_rewrite(pr, st, current):
    run = st[engine.EDIT_STEP]
    cid = run['chapter']
    answer = next((row[cid] for row in current['results'].values() if cid in row), None)
    old = _body(pr, cid)
    if answer is None or chapter_digest(old) != run['before']:
        run['status'] = 'failed'
        return
    if span := run['span']:
        slots = paragraphs(old)
        lines = old.splitlines(keepends=True)
        a, b = slots[span[0] - 1][0], slots[span[1] - 1][0]
        ending = '\n' if lines[b].endswith('\n') else ''
        body = ''.join(lines[:a]) + answer + ending + ''.join(lines[b + 1:])
    else:
        body = answer + ('\n' if old.endswith('\n') else '')
    _save_body(pr, st, cid, old, body, run['problem'])
    run.update(status='done', after=chapter_digest(body))
    edits = pr.read_json(*EDITS, default={})
    edits.setdefault('rewrites', {})[cid] = {'id': run['id'], 'after': run['after']}
    pr.write_json(edits, *EDITS)
    interpret.record(pr, 'annotate', cid, old, {'action': '采用 AI 重写', 'body': body})


def undo_rewrite(pr, st, form):
    cid, _, old = _guard_edit(pr, st, form)
    edits = pr.read_json(*EDITS, default={})
    revision = edits.get('rewrites', {}).get(cid, {})
    if chapter_digest(old) != revision.get('after'):
        raise ValueError('这次重写已不可撤销，本章可能已重新编辑。')
    backup = pr.read_json(*_backup(revision))
    if not backup:
        raise ValueError('找不到重写前的章节版本。')
    _save_body(pr, st, cid, old, backup['body'], raw_body=backup.get('raw'))
    if backup['checks'] is not None:
        checks = pr.read_json(*CHECKS, default={})
        checks[cid] = backup['checks']
        pr.write_json(checks, *CHECKS)
    edits = pr.read_json(*EDITS, default={})
    edits['rewrites'].pop(cid)
    if backup.get('checked'):
        edits['reviewed'] = sorted({cid, *edits.get('reviewed', [])})
    pr.write_json(edits, *EDITS)
    run = st.get(engine.EDIT_STEP, {})
    if run.get('id') == revision['id']:
        run['status'] = 'undone'
    interpret.record(pr, 'annotate', cid, old, {'action': '撤销 AI 重写', 'body': backup['body']})
    return {'saved': True}


def locate(pr, st, form):
    chapter = _chapter(pr, form.get('chapter'))
    if st['steps']['write']['status'] != 'done':
        raise ValueError('分章写作完成后才能预览 Word。')
    file = assemble.run_assemble(pr, draft=True)
    title = chapter['title']
    heading = assemble._MANUAL_NO.sub('', title.strip()) or title.strip()
    following = []
    if chapter['form'] != '原件':
        bodies = pr.read_json(*BODIES, default={})
        cid = chapter['id']
        scoped = chapter_fills(pr, {cid: bodies.get(cid, '')}, build.bidder_info(pr),
                               pr.read_json(*BLANKS, default=[]), known_brackets(pr))
        for _, line in paragraphs(scoped[cid].render()):
            if line.lstrip().startswith(('|', '![')):
                break
            text = re.sub(r'^\s*(?:#{1,9}\s+|\d+[.、)]\s+|[-*•]\s+)', '', line).replace('**', '').strip()
            if text:
                following = [text[:70]]
                break
    return {'file': file.name, 'text': heading, 'label': title, 'following': following,
            'version': str(file.stat().st_mtime_ns)}


rewrite_definition = {'name': engine.EDIT_STEP, 'title': '单章重写', 'check': rewrite_check, 'retry': rewrite_retry}


def command(name, operation, form):
    pr = Project(name)
    form = library_manage._mapping(form or {})
    if operation in QUERIES:
        with engine._project_lock(pr, read_only=True):
            st = engine._read_state(pr)
            return fill_page(pr, st) if operation == 'fill' else document_page(pr, st, form)
    handlers = {
        'save-fill': lambda: save_fill(pr, st, form), 'propose-fill': lambda: propose_fill(pr, st, form), 'start-check': lambda: start_check(pr, st),
        'edit-document': lambda: edit_document(pr, st, form), 'check-action': lambda: check_action(pr, st, form),
        'chapter-rewrite': lambda: start_rewrite(pr, st, form), 'undo-chapter-rewrite': lambda: undo_rewrite(pr, st, form),
        'locate-chapter': lambda: locate(pr, st, form),
    }
    with engine._transaction(pr) as (st, _):
        return handlers[operation]()
