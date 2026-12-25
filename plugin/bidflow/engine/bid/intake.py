"""原件、分页全文、识别结果与人工采纳。调用方持有资料库锁。"""
from datetime import date, datetime
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from uuid import uuid4

from . import credentials, library, library_manage as manage, recognition as rec, statements
from .library import atomic_file, component, confirmed, json_file, library_path, write_json


def _new_recognition(files):
    return {'status': '识别中', 'version': uuid4().hex, 'files': files}


def pending(files):
    return _new_recognition([
        {'file': file, 'name': src.name, **rec.file_info(src)} for file, src in files])


def job(kind, result, name=''):
    return {'kind': kind, 'name': name, 'file': result['files'][0]['file'], 'version': result['version'],
            **({'representative': result['representative']} if result.get('representative') else {})}


def document_index(kind):
    path = library_path(kind, '_信息.json')
    entries = json_file(path, {})
    for item in library.catalog(include_pending=True).values():
        if item['kind'] == kind:
            file = item['path'].name
            entries.setdefault(file, {'id': item['info']['id'], 'title': item['title'], 'sample': item['info']['sample']})
    return path, entries


def document(form, uploads, *, create=False):
    kind = form.get('kind')
    if kind not in ('资质', '财务'):
        raise ValueError('请指定资质或财务。')
    owner = None if create else library.require_owner(form.get('owner'))
    src = manage._attachment(form.get('upload'), uploads)
    folder = library_path(kind)
    folder.mkdir(exist_ok=True)
    index, stored = document_index(kind)
    old = form.get('file')
    if old and (old not in stored or not library_path(kind, old).is_file()):
        raise ValueError('找不到原件。')
    if old and form.get('binding') != stored[old].get('binding'):
        raise ValueError('原件或所属主体已更新，请刷新后替换。')
    draft = '建档' if create else None
    replaces = None
    if kind == '资质' and not create:
        current = credentials.source(stored, owner, credentials.LICENSE)
        if form.get('license') or (old and stored[old].get('recognition', {}).get('type') == credentials.LICENSE):
            if old and (not current or current[0] != old):
                raise ValueError('请在当前主体下换照。')
            if any(r.get('draft') and r.get('owner') == owner for r in stored.values()):
                raise ValueError('请先完成或取消已有的换照。')
            draft = '换照' if current else '上传执照'
            replaces = current[1]['binding'] if current else None
            old = None
    title = component(form.get('title') or src.stem)
    file = component(title + src.suffix.lower())
    path = library_path(kind, file)
    if file != old and path.exists():
        if not draft and stored.get(file, {}).get('owner') == owner and (
                stored[file].get('recognition', {}).get('type') != credentials.LICENSE):
            raise ValueError('已有同名材料，请选择替换。')
        file = component(f'{title}-{uuid4().hex[:12]}{src.suffix.lower()}')
        path = library_path(kind, file)
    prefix = 'Q' if kind == '资质' else 'F'
    mid = stored[old]['id'] if old else prefix + f'{max((int(r["id"][1:]) for r in stored.values()), default=0)+1:02d}'
    result = pending([(file, src)])
    previous = stored.pop(old, {})
    stored[file] = dict(id=mid, title=title, sample=False, owner=owner, binding=uuid4().hex, recognition=result)
    if create:
        stored[file]['manual'] = form['fields']
    if draft:
        stored[file]['draft'] = draft
        if replaces:
            stored[file]['replaces'] = replaces
    with TemporaryDirectory(dir=folder, prefix='.上传-') as temp:
        backup = Path(temp) / '原件'
        if old and old == file:
            backup.hardlink_to(path)
        atomic_file(path, source=src)
        try:
            write_json(index, stored)
        except OSError:
            if backup.exists():
                backup.replace(path)
            else:
                path.unlink()
            raise
        if old:
            if old != file:
                library_path(kind, old).unlink()
            sidecar(library_path(kind, old)).unlink(missing_ok=True)
            if kind == '财务':
                for item in previous.get('recognition', {}).get('files', [])[1:]:
                    _remove_supplement(item)
    return {'file': file, 'jobs': [job(kind, result)]}


def _case(name):
    row = manage._record('业绩', name)
    if not row:
        raise ValueError('找不到这条业绩。')
    return row


def contract(form, uploads):
    owner = library.require_owner(form.get('owner'))
    sources = {}
    for token in form.get('uploads', []):
        src = manage._attachment(token, uploads, {'.pdf'})
        sources[uuid4().hex + '.pdf'] = src
    if not sources:
        raise ValueError('请上传至少一份合同 PDF。')
    old = form.get('name')
    row = _case(old) if old else dict(name='C' + uuid4().hex[:12], invoices=[], people=[], manager='', contact='', phone='')
    if old and row['owner'] != owner:
        raise ValueError('所属主体已变化，请刷新后使用改归主体。')
    row.update(owner=owner, binding=uuid4().hex, recognition=pending(sources.items()))
    manage._publish_record('业绩', row, old, sources)
    return {'name': row['name'], 'jobs': [job('业绩', row['recognition'], row['name'])]}


def invoice(form, uploads, delete=False):
    row = _case(form.get('name'))
    if delete:
        file = component(form.get('file'))
        if not any(item['file'] == file for item in row['invoices']):
            raise ValueError('发票不属于该业绩。')
        row['invoices'] = [item for item in row['invoices'] if item['file'] != file]
    sources = {}
    if delete and form.get('uploads') or not delete and not form.get('uploads'):
        raise ValueError('请指定发票附件。')
    for token in form.get('uploads', []):
        src = manage._attachment(token, uploads)
        file = uuid4().hex + src.suffix.lower()
        sources[file] = src
        row['invoices'].append({'name': src.name, 'file': file, 'time': datetime.now().strftime('%Y-%m-%d %H:%M')})
    manage._publish_record('业绩', row, row['name'], sources, cleanup=delete)
    return {}


def invoice_files(name):
    row = _case(name)
    if not confirmed(row):
        raise ValueError('请先确认业绩。')
    return [library_path('业绩', name, item['file']) for item in row['invoices']]


def links(form):
    row = _case(form.get('name'))
    row.update(people=manage._strings(form.get('people', [])), manager=manage._text(form.get('manager', '')),
               contact=manage._text(form.get('contact', '')), phone=manage._text(form.get('phone', '')))
    for name in [*row['people'], row['manager']]:
        if name and (manage._record('人员', name) or {}).get('owner') != library.require_owner(row['owner']):
            raise ValueError('请选择同一主体的人员。')
    manage._publish_record('业绩', row, row['name'], {}, lambda: manage._sync_people(manage._records('业绩')))
    return {}


def case_view(row):
    fields = credentials.values(row['recognition']) if library.recognized(row['recognition']) else {}
    buyer = fields.get('甲方全称', '')
    start, end = fields.get('服务期开始'), fields.get('服务期结束')
    today = date.today().isoformat()
    bank = '银行' in buyer
    facts = {'甲方类别': '农村商业银行' if '农村商业银行' in buyer else '银行' if bank else '待核对',
             '是否总行': '否' if re.search('分行|支行', buyer) else '是' if bank else '待核对',
             '履约状态': '待核对' if not start or not end or end < start else
             '未开始' if today < start else '已履约' if today > end else '履约中'}
    fields.update(项目经理=row['manager'], 参与人员='、'.join(row['people']), 甲方联系人=row['contact'], 甲方电话=row['phone'])
    return {**row, 'fields': fields, 'facts': facts, 'status': row['recognition']['status']}


def cases(owner):
    if not owner:
        return []
    names = {r['name'] for r in manage._records('人员') if r['owner'] == owner}
    rows = []
    for row in manage._records('业绩'):
        if row['owner'] != owner or not confirmed(row):
            continue
        row['people'] = [p for p in row['people'] if p in names]
        if row['manager'] not in names:
            row['manager'] = ''
        result = row['recognition']
        warning = next((a['reason'] for a in result['anchors'] if a['name'] == result['identity']), '')
        rows.append({**case_view(row), 'warning': warning})
    return rows


def fill_person(row, file, result):
    if not library.recognized(result):
        return
    values = credentials.values(result)
    kind = result['type']
    fields = row['fields']
    updates = {}
    if kind == '身份证件':
        updates = {'性别': values.get('性别'), '出生年月': values.get('出生', '')[:7]}
    elif kind == '学历 / 学位证书':
        updates = {key: values.get(key) for key in ('学历', '毕业学校', '专业')}
        updates['毕业年份'] = values.get('毕业日期', '')[:4]
    elif kind == '专业技术资格证书':
        name, level = values.get('资格名称'), values.get('级别')
        if name:
            updates['职称'] = level + name if level and level not in name else name
    for key, value in updates.items():
        if value and not fields[key]:
            fields[key] = value
    fill_certificate(row, file, kind, values)


def fill_certificate(row, file, kind, values):
    if kind in ('职业资格证书', '专业技术资格证书'):
        attrs = {'名称': values.get('证书名称') or values.get('资格名称'),
                 '等级': values.get('等级') or values.get('级别'),
                 '编号': values.get('证书编号'), '有效期至': values.get('有效期至')}
        for cert in row['certificates']:
            if cert.get('扫描件') == file:
                for key, value in attrs.items():
                    cert[key] = cert[key] or value or ''


def people(owner, available, day):
    if owner not in library.owners():
        return []
    ids = {c['name'] for c in available if c['owner'] == owner}
    rows = [row for row in manage._records('人员') if row['owner'] == owner and row['binding'] and
            all(library.recognized(doc) for doc in row['documents'].values())]
    for row in rows:
        for file, doc in row['documents'].items():
            fill_certificate(row, file, doc['type'], credentials.values(doc))
        # 项目补填只用人员与证书值，加上算好的年龄和民族。证件原文和其他身份证字段留在资料库。
        row['details'] = credentials.person_details(row, day)
        del row['documents'], row['scans']
        row['cases'] = [c for c in row['cases'] if c in ids]
    return rows


def sidecar(path):
    file = path.with_name(path.name + '.全文.md')
    if file.is_symlink():
        raise ValueError('全文路径不能是符号链接。')
    return file


def save_pages(files, base, pages, *, first=1):
    offset = 0
    for item in files:
        text = []
        for i in range(item['count']):
            page = pages[offset]
            offset += 1
            text.append(f'## 第 {first + offset - 1} 页\n')
            for key in ('B', 'A'):
                if key in page:
                    text.append(f'### {key}\n')
                    text.extend('    ' + line for line in page[key].split('\n'))
            if 'boxes' in page:
                text.append('行框 ' + json.dumps(page['boxes'], separators=(',', ':')))
        atomic_file(sidecar(library_path(*base, item['file'])), text='\n'.join(text) + '\n')


def read_pages(files, base):
    pages = []
    for item in files:
        path = sidecar(library_path(*base, item['file']))
        for block in re.split(r'^## 第 \d+ 页\n', path.read_text('utf-8'), flags=re.M)[1:]:
            page = {}
            for line in block.split('\n'):
                if line.startswith('### '):
                    key = line[4:]
                    page[key] = []
                elif line.startswith('    '):
                    page[key].append(line[4:])
                elif line.startswith('行框 '):
                    page['boxes'] = json.loads(line[3:])
            for key in ('A', 'B'):
                if key in page:
                    page[key] = '\n'.join(page[key])
            pages.append(page)
    if len(pages) != sum(f['count'] for f in files):
        raise ValueError('全文页数与原件不一致，请重新识别。')
    return pages


def locate(files, number):
    if type(number) is int and number >= 1:
        for item in files:
            if number <= item['count']:
                return item, number
            number -= item['count']
    raise ValueError('页码超出原件范围。')


def proof_pages(row):
    if not confirmed(row):
        raise ValueError('请先确认业绩。')
    result = []
    for key in row['recognition']['keys']:
        item, number = locate(row['recognition']['files'], key['page'])
        path = library_path('业绩', row['name'], item['file'])
        result.append((key['name'], path, number))
    return result


def identity(owner, person=None):
    subject = library.owners().get(owner)
    if not subject:
        raise ValueError(library.MISSING_OWNER)
    return [person] if person else [subject['name'], *subject['aliases']]


def reverify(kind, result, base, owner, person=None):
    result['version'] = uuid4().hex
    if kind == '财务' and 'statements' not in result:
        return
    if result.get('anchors'):
        result['status'] = rec.PENDING
        rec.verify(kind, result, read_pages(result['files'], base), identity=identity(owner, person), manual=True)
        if kind == '财务':
            statements.refresh(rec.rules(kind), result)


def assign_owner(form):
    owner = library.require_owner(form.get('owner'))
    kind = form.get('kind')
    if kind in ('资质', '财务'):
        index, entries = document_index(kind)
        file = component(form.get('file'))
        path = library_path(kind, file)
        row = entries.get(file) if path.is_file() else None
    elif kind in ('业绩', '人员'):
        name = component(form.get('name'))
        row = manage._record(kind, name)
    else:
        raise ValueError('资料类别无效。')
    if not row or row.get('binding') != form.get('binding') or row.get('owner') == owner:
        raise ValueError('请刷新后选择新的所属主体。')
    if kind == '资质' and (row.get('draft') or (row.get('recognition', {}).get('type') == credentials.LICENSE
            and credentials.source(entries, owner, credentials.LICENSE))):
        raise ValueError('请在目标主体下核对并换照。')
    row.update(owner=owner, binding=uuid4().hex)
    row.pop('comparison', None)
    jobs = []
    if kind == '人员':
        for result in row['documents'].values():
            reverify('人员证件', result, (kind, name), owner, name)
            if result['status'] == '识别中':
                jobs.append(job('人员证件', result, name))
    else:
        if row.get('recognition'):
            reverify(kind, row['recognition'], (kind, name) if kind == '业绩' else (kind,), owner)
        else:
            row['recognition'] = pending([(file, path)])
        if row['recognition']['status'] == '识别中':
            jobs.append(job(kind, row['recognition'], row.get('name', '')))
    if kind == '资质':
        credentials.save_qualification(entries, file)
    elif kind == '财务':
        write_json(index, entries)
    else:
        manage._publish_record(kind, row, name, {})
    return {'jobs': jobs}


def target(form):
    from . import people_intake
    kind, name, file = form.get('kind'), form.get('name'), form.get('file')
    if kind in ('资质', '财务'):
        base = (kind,)
        path = library_path(kind, '_信息.json')
        entries = json_file(path, {})
        if file not in entries or not library_path(kind, file).is_file():
            raise ValueError('找不到资料。')
        row = entries[file]
        result = row.get('recognition')
        original = credentials.values(result) if result and library.recognized(result) else None
        def save():
            if row.get('draft') == '建档' and form.get('useLicenseName') is True and result['status'] == rec.HUMAN:
                row['manual'].pop('投标人名称', None)
            if kind == '资质' and result.get('anchors') and credentials.values(result) != original:
                credentials.save_qualification(entries, file)
            else:
                write_json(path, entries)
        expected = None if row.get('draft') == '建档' else identity(row.get('owner'))
    elif kind == '人员证件' and form.get('representative') == people_intake.FOLDER:
        records = people_intake.records()
        row = records.get(name)
        if not row:
            raise ValueError('找不到待归证件。')
        library.require_owner(row['owner'])
        result = row['recognition']
        base = (people_intake.FOLDER,)
        expected = rec.ANYONE
        def save():
            write_json(people_intake.index(), records)
    elif kind == '人员证件' and form.get('representative'):
        folder = form['representative']
        if folder not in credentials.REPRESENTATIVE_FOLDERS.values():
            raise ValueError('代表证件类别无效。')
        path = library_path(folder, '_信息.json')
        records = json_file(path, {})
        row = records.get(name)
        if not row or credentials.REPRESENTATIVE_FOLDERS[row['role']] != folder:
            raise ValueError('找不到代表证件。')
        if row['role'] == credentials.LEGAL:
            library.require_owner(row['owner'])
        result = row['recognition']
        base = (folder,)
        expected = None
        def save():
            if result.get('anchors') and result['type'] != '身份证件':
                raise ValueError('请上传身份证正反面。')
            write_json(path, records)
    elif kind in ('业绩', '人员证件'):
        group = '业绩' if kind == '业绩' else '人员'
        row = manage._record(group, name)
        if not row:
            raise ValueError('找不到资料。')
        result = row['recognition'] if group == '业绩' else row['documents'].get(file)
        base = (group, name)
        expected = identity(row.get('owner'), name if kind == '人员证件' else None)
        def save():
            if kind == '人员证件':
                fill_person(row, file, result)
            manage._publish_record(group, row, name, {})
    else:
        raise ValueError('资料类别无效。')
    if not result or result['version'] != form.get('version'):
        raise ValueError('原件或识别结果已更新，请刷新。')
    return result, base, save, expected


def start(form):
    if form.get('kind') in ('资质', '财务') and not form.get('version'):
        kind, file = form['kind'], component(form.get('file'))
        path = library_path(kind, file)
        if path.suffix.lower() not in manage.DOC_EXT:
            raise ValueError('资料格式无效。')
        index, entries = document_index(kind)
        if file not in entries or entries[file].get('recognition'):
            raise ValueError('请刷新资料列表。')
        library.require_owner(entries[file].get('owner'))
        result = pending([(file, path)])
        entries[file]['recognition'] = result
        write_json(index, entries)
    else:
        result, base, save, expected = target(form)
        if result['status'].startswith('待上传'):
            raise ValueError(result['status'])
        if 'anchors' in result and (form['kind'] != '财务' or 'statements' in result):
            raise ValueError('已识别的资料请使用重新核对。')
        fresh = _new_recognition(result['files'])
        for key in ('slot', 'expected', 'representative', 'sameImage'):
            if key in result:
                fresh[key] = result[key]
        result.clear()
        result.update(fresh)
        save()
    return {'jobs': [job(form['kind'], result, form.get('name', ''))]}


def stop(form):
    result, _, save, _ = target(form)
    if reading := result.pop('reading', None):
        result.update(status=reading['status'], error=form.get('error', ''))
        added = result['files'].pop() if reading.get('upload') else None
        save()
        if added:
            _remove_supplement(added)
    elif result['status'] == '识别中':
        result.update(status='识别失败' if form.get('error') else '已取消', error=form.get('error', ''))
        if form.get('error') and form.get('failed_answers'):
            result['failed_answers'] = form['failed_answers']
        save()
    return {}


def recover(form):
    """把没有任务在跑的“识别中”改为失败，供用户重试。active 是宿主仍在处理的版本。"""
    from . import people_intake
    refs = [job('人员证件', row['recognition'], key) for key, row in people_intake.records().items()
            if row['recognition']['status'] == '识别中']
    for kind in ('资质', '财务'):
        refs += [job(kind, row['recognition']) for row in json_file(library_path(kind, '_信息.json'), {}).values()
                 if row.get('recognition', {}).get('status') == '识别中']
    for role in credentials.REPRESENTATIVE_FOLDERS:
        refs += [job('人员证件', row['recognition'], key) for key, row in credentials.representatives(role).items()
                 if row['recognition']['status'] == '识别中']
    for row in manage._records('人员'):
        refs += [job('人员证件', result, row['name']) for result in row['documents'].values() if result['status'] == '识别中']
    refs += [job('业绩', row['recognition'], row['name']) for row in manage._records('业绩')
             if row['recognition']['status'] == '识别中']
    for ref in refs:
        if ref['version'] not in form.get('active', []):
            try:
                stop({**ref, 'error': '上次识别被中断，请重试。'})
            except ValueError:
                continue  # 原件已缺失，资料页另有提示。
    return {}


def _finance_task(result, pages):
    files = result['files']
    reading = result.get('reading')
    count = sum(f['count'] for f in files)
    # 指定页码时复用已保存的 B。补传时只转写新文件，页码接续原件。
    offset = reading['offset'] if reading else 0
    if len(pages) < count - offset:
        if not pages:
            rec.rules('财务')
        item, n = locate(files, offset + len(pages) + 1)
        return rec.page_task(library_path('财务', item['file']), n, transcribe=False)
    schema = rec.rules('财务')
    sources, parts = pages[:count-offset], pages[count-offset:]
    if reading and not reading.get('upload'):
        kinds = dict.fromkeys(reading['pages'], reading['kind'])
        sources = read_pages(files, ('财务',))
        offset = 0
    else:
        kinds = rec.statement_pages(schema, sources)
        if reading:
            if len(sources) == 1:
                kinds[1] = reading['kind']
            kinds = {n+offset: kind for n, kind in kinds.items() if kind == reading['kind']}
            if not kinds:
                raise ValueError('补传文件未找到指定报表，请单独上传该表。')
    plan = [(n, k) for n, k in kinds.items() if k in schema['titles']]
    if len(parts) == len(plan) and not reading:
        return rec.extract_task('财务', [f['name'] for f in files], sources)
    if len(parts) >= len(plan):
        raise ValueError('报表页与识别进度不一致。')
    page, kind = plan[len(parts)]
    item, n = locate(files, page)
    task = rec.statement_task(library_path('财务', item['file']), n, kind, page)
    task['context']['source'] = sources[page-1-offset]
    if reading and len(parts) + 1 == len(plan):
        task['context']['previous'] = parts
        if reading.get('upload'):
            task['context']['upload'] = sources
    return task


def _statement_check(form, result, save):
    context = form['context']
    part = statements.parse(form['answer'], context['statement'], context['page'])
    statements.compare(part, context['source'])
    if 'previous' not in context:
        return {'page': part}

    # 最后一个指定页通过后再整体替换该表，保留其他表及人工确认。
    schema = rec.rules('财务')
    reading = result.pop('reading')
    kind = reading['kind']
    table, = statements.combine(context['previous'] + [part])
    if reading.get('upload'):
        save_pages(result['files'][-1:], ('财务',), context['upload'], first=reading['offset']+1)
        for n, category in rec.statement_pages(schema, context['upload']).items():
            page = n + reading['offset']
            if page not in table['pages']:
                result['pageKinds'].setdefault(category if category not in schema['titles'] else '其他', []).append(page)
    old = next((t for t in result['statements'] if t['kind'] == kind), None)
    if old:
        result['pageKinds']['其他'].extend(n for n in old['pages'] if n not in table['pages'])
        result['statements'][result['statements'].index(old)] = table
    else:
        result['statements'].append(table)
    if kind not in schema['main'] and not old:
        result['optional'].append(kind)
    for nums in result['pageKinds'].values():
        nums[:] = [n for n in nums if n not in table['pages']]
    statements.refresh(schema, result)
    save()
    return {'status': result['status']}


def _remove_supplement(item):
    path = library_path('财务', item['file'])
    path.unlink(missing_ok=True)
    sidecar(path).unlink(missing_ok=True)


def _read_statement(form, uploads, result, save, kind):
    files = result['files']
    reading = dict(kind=kind, offset=sum(f['count'] for f in files), status=result['status'])
    if 'upload' in form:
        if kind not in result['missing']:
            raise ValueError('请选择缺少的主表。')
        src = manage._attachment(form['upload'], uploads)
        file = '补表-' + uuid4().hex + src.suffix.lower()
        item = dict(file=file, name=src.name, **rec.file_info(src))
        atomic_file(library_path('财务', file), source=src)
        files.append(item)
        reading['upload'] = True
    else:
        nums = form.get('pages')
        if not isinstance(nums, list) or not nums:
            raise ValueError('请指定原件页码。')
        for n in nums:
            locate(files, n)
        if any(set(nums).intersection(t['pages']) for t in result['statements'] if t['kind'] != kind):
            raise ValueError('所选页已用于另一张报表，请先调整该表。')
        reading['pages'] = sorted(set(nums))
    result.update(reading=reading, status='识别中', error='')
    try:
        save()
    except OSError:
        if reading.get('upload'):
            _remove_supplement(item)
        raise
    return {'jobs': [job('财务', result)]}


def amount_ok(cell):
    return cell['text'] is not None and statements.amount(cell['text']) is not None


def finance_save(form, uploads):
    result, _, save, _ = target(form)
    if result['status'] == '识别中':
        raise ValueError('请等待识别完成。')
    if 'statements' not in result:
        raise ValueError(statements.LEGACY)
    schema = rec.rules('财务')
    action, kind = form.get('action'), form.get('statement')
    table = next((t for t in result['statements'] if t['kind'] == kind), None)
    result['version'] = uuid4().hex
    if action == 'read' and kind in schema['titles']:
        return _read_statement(form, uploads, result, save, kind)
    if action == 'fields':
        fields = manage._mapping(form.get('fields'))
        for a in result['anchors']:
            value = manage._text(fields.get(a['name']))
            if not value:
                raise ValueError('请填写' + a['name'] + '。')
            a.update(value=rec.normalized(value, schema['fields'][a['name']]), reason='')
        result['manualFields'] = True
    elif action == 'enable' and kind in result['optional']:
        result['optional'].remove(kind)
    elif action == 'cell' and table:
        i, j = form.get('row'), form.get('column')
        if (type(i) is not int or not 0 <= i < len(table['rows']) or type(j) is not int
                or not 0 <= j < len(table['rows'][i]['cells'])):
            raise ValueError('请选择有效金额格。')
        text = None if form.get('blank') is True else manage._text(form.get('value'), limit=80)
        statements.confirm(table['rows'][i]['cells'][j], text)
    elif action == 'confirm' and (table or kind is None):
        for t in result['statements']:
            if (table and t is not table) or t['kind'] in result['optional']:
                continue
            for row in t['rows']:
                for cell in row['cells']:
                    if cell['state'] == '一致' or form.get('all') and cell['state'] == '待核对' and amount_ok(cell):
                        statements.confirm(cell, cell['text'])
    else:
        raise ValueError('请指定报表及核对操作。')
    statements.refresh(schema, result)
    save()
    return result


def task(form):
    result, base, _, _ = target(form)
    if result['status'] != '识别中':
        raise ValueError('识别已停止。')
    pages = form.get('pages', [])
    if form['kind'] == '财务':
        return _finance_task(result, pages)
    if not pages:
        rec.rules(form['kind'])
    files = result['files']
    count = sum(f['count'] for f in files)
    if len(pages) == count:
        return rec.extract_task(form['kind'], [f['name'] for f in files], pages,
                                expected=result.get('expected'), slot=result.get('slot'))
    item, n = locate(files, len(pages) + 1)
    return rec.page_task(library_path(*base, item['file']), n)


def check(form):
    result, base, save, expected = target(form)
    if result['status'] != '识别中':
        raise ValueError('识别已停止。')
    if 'context' in form:
        if form['kind'] == '财务':
            return _statement_check(form, result, save)
        return {'page': rec.page_check(form['context'], form['answer'])}
    pages = form['pages']
    if form['kind'] == '财务':
        count = sum(f['count'] for f in result['files'])
        pages, parts = pages[:count], pages[count:]
        schema = rec.rules('财务')
        kinds = rec.statement_pages(schema, pages)
        if [(p['pages'][0], p['kind']) for p in parts] != [
                (n, k) for n, k in kinds.items() if k in schema['titles']]:
            raise ValueError('报表页与识别结果不一致。')
        result.update(statements=statements.combine(parts),
                      optional=[k for k in schema['titles'] if k not in schema['main'] and k in kinds.values()],
                      pageKinds={k: [n for n, v in kinds.items() if v == k] for k in ('目录', '正文', '附注', '其他')})
    if len(pages) != sum(f['count'] for f in result['files']):
        raise ValueError('原件页数已变化。')
    result.update(rec.extract_check(form['kind'], pages, form['answer'], identity=expected,
                                    expected=result.get('expected'), retry=form.get('retry', False)))
    if form['kind'] == '财务':
        statements.refresh(schema, result)
    result['retries'] = form.get('retries', [])
    save_pages(result['files'], base, pages)
    save()
    return {'status': result['status']}


def review_read(form):
    result, base, _, _ = target(form)
    if not result.get('anchors'):
        raise ValueError('请先完成识别。')
    if form['kind'] == '财务' and 'statements' not in result:
        return {'message': statements.LEGACY}
    schema = rec.rules(form['kind'])
    return {'types': schema['types'], 'fields': schema['fields'], 'only': schema['only'],
            'pages': read_pages(result['files'], base)}


def _review_quote(page, value, quote, *, anchor):
    compact = rec.norm(value)
    original = rec.norm(quote)
    is_date = anchor and rec.DATE.fullmatch(value)
    if compact in original or is_date and value in rec.dates(original):
        return quote
    for _, text in rec.transcripts(page):
        if compact in text:
            return value
        if is_date:
            for match in rec.DATE.finditer(text):
                if value in rec.dates(match[0]):
                    return match[0]
    return quote


def review_save(form):
    result, base, save, expected = target(form)
    kind = form['kind']
    if not result.get('anchors'):
        raise ValueError('请先完成识别。')
    pages = read_pages(result['files'], base)
    changes = form.get('changes')
    if changes is not None:
        result['type'] = changes['type']
        for group in ('anchors', 'keys', 'extra'):
            if group not in result:
                if group in changes:
                    raise ValueError('字段分组与知识页不一致。')
                continue
            items = []
            for item in changes[group]:
                number = item.get('page')
                if number is not None:
                    locate(result['files'], number)
                value = manage._text(item['value'], limit=12000, multiline=True)
                name = manage._text(item['name'], limit=100)
                if not name or group == 'extra' and not value and not item.get('quote'):
                    raise ValueError('请填写字段名与字段值。')
                quote = manage._text(item.get('quote', ''), limit=12000, multiline=True)
                if group != 'keys' and number and value:
                    quote = _review_quote(pages[number-1], value, quote, anchor=group == 'anchors')
                items.append(dict(name=name, value=value, page=number, quote=quote))
            result[group] = items
    rec.verify(kind, result, pages, identity=expected, manual=True)
    if form.get('preview'):
        return result
    if changes is not None:
        if (kind == '业绩' or result['reason'] or any(r['reason'] for r in result['anchors'] + result.get('extra', []))) and form.get('adopt') is not True:
            raise ValueError('请先勾选采纳。')
        schema = rec.rules(kind)
        for row in result['anchors']:
            mode = rec.field_mode(schema, result['type'], row)
            if row['value']:
                row['value'] = rec.normalized(row['value'], mode)
        for key in result.get('keys', []):
            locate(result['files'], key['page'])
            key['value'] = str(key['page'])
        result['status'] = rec.HUMAN
        result['version'] = uuid4().hex
    save()
    return result


def order(form):
    row = _case(form['name'])
    result = row['recognition']
    if result['version'] != form.get('version'):
        raise ValueError('合同已更新。')
    files = result['files']
    index = {item['file']: item for item in files}
    order = form['order']
    if sorted(order) != sorted(index):
        raise ValueError('请按顺序提供全部合同文件。')
    new_files = [index[file] for file in order]
    result.update(files=new_files, version=uuid4().hex)
    if 'anchors' in result:
        base = ('业绩', row['name'])
        pages = read_pages(files, base)
        before = [locate(files, i + 1) for i in range(len(pages))]
        after = [locate(new_files, i + 1) for i in range(len(pages))]
        permutation = [before.index(pos) for pos in after]
        mapping = {i+1: j+1 for j, i in enumerate(permutation)}
        for group in ('anchors', 'keys'):
            for item in result[group]:
                item['page'] = mapping.get(item['page'])
                if group == 'keys' and item['page']:
                    item['value'] = str(item['page'])
        result['status'] = rec.PENDING
        save_pages(new_files, base, [pages[i] for i in permutation])
    manage._publish_record('业绩', row, row['name'], {})
    return {'version': result['version'], 'jobs': [job('业绩', result, row['name'])] if result['status'] == '识别中' else []}


def project_asset(pr, path):
    """正文图片也须核对原件归属和确认状态，不能绕过项目清单。"""
    owner = library.project_owner(pr)
    if not owner:
        return False
    parts = path.resolve().relative_to(library.LIBRARY).parts
    if len(parts) == 2 and parts[0] in ('资质', '财务'):
        return any(item['path'] == path.resolve() and item['info']['owner'] == owner for item in library.catalog().values())
    if len(parts) == 2 and parts[0] in credentials.REPRESENTATIVE_FOLDERS.values():
        from .originals import representatives
        return any(credentials.REPRESENTATIVE_FOLDERS[row['role']] == parts[0]
                   and any(f['file'] == parts[1] for f in row['recognition']['files'])
                   for row in representatives(pr, owner))
    if len(parts) != 3:
        return False
    kind, name, file = parts
    row = manage._record(kind, name)
    if not row or row['owner'] != owner or not row['binding']:
        return False
    if kind == '人员':
        return any(library.recognized(doc) and any(f['file'] == file for f in doc['files'])
                   for doc in row['documents'].values())
    return confirmed(row) and any(f['file'] == file for f in row['recognition']['files'] + row['invoices'])
