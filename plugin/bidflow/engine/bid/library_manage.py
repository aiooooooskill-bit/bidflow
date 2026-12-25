"""企业资料库页面的查询、编辑和导入；不推进任何项目。"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4
from zipfile import BadZipFile

from . import build, credentials, docx_parse, library, recognition
from .library import IMAGE_LINK, atomic_file, component, json_file, library_path, split_metadata, write_json
from .written import BID_PRICE

PEOPLE_FIELDS = ('姓名', '性别', '出生年月', '从业年限', '学历', '毕业学校', '毕业年份', '专业', '职称', '职务')
PERSON_SCANS = tuple(slot for slot in credentials.UPLOAD_TYPES if slot != '证书行')
DOC_TYPES = (credentials.LICENSE, credentials.BANK, '资质 / 体系证书', '信用查询截图')
QUERY_CARD_ORDER = ('信用中国', '中国政府采购网', '执行信息公开网')
DOC_EXT = library.IMG_EXT | {'.pdf'}
MODULE_IMAGE_EXT = library.IMG_EXT | {'.emf', '.wmf'}
PROFILE_SECTIONS = ('经营范围', '组织机构')
PROFILE_FIELDS = ('通讯地址', '邮编', '联系电话', '传真', '企业邮箱', '网址', '法定代表人职务')


def _text(value, *, limit=1000, multiline=False):
    if not isinstance(value, str) or len(value) > limit or '\x00' in value:
        raise ValueError('文字字段无效或超出长度限制。')
    if not multiline and re.search(r'[\r\n]', value):
        raise ValueError('该字段只能填一行。')
    return value.strip()


def _mapping(value):
    if not isinstance(value, dict):
        raise ValueError('操作参数必须是对象。')
    return value


def _date(value):
    value = _text(value, limit=10)
    if value and not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
        raise ValueError('日期格式应为 YYYY-MM-DD。')
    if value:
        date.fromisoformat(value)
    return value


def _blocked(key):
    return bool(BID_PRICE.search(''.join(key.split())))


def _external(key):
    return build.BIDDER_ALIASES.get(key, key) in credentials.EXTERNAL | {'日期'}


def _subject(name):
    try:
        return library.subjects()[_text(name)]
    except KeyError:
        raise ValueError('找不到投标主体。') from None


def _reserved_fields():
    fixed = set(credentials.license_fields()) | credentials.BANK_FIELDS.keys()
    return fixed | {k for k, v in build.BIDDER_ALIASES.items() if v in fixed or v == '通讯地址'}


def _profile_row(name, path, fields, docs, people):
    meta = library._meta(path)
    owner = library.subject_id(path)
    excluded = _reserved_fields() - set(credentials.license_fields())
    fields = {k: v for k, v in fields.items() if not _blocked(k) and not _external(k) and k not in excluded}
    license_data = credentials.confirmed_source(docs, owner, credentials.LICENSE)
    bank = credentials.source(docs, owner, credentials.BANK, confirmed=True)
    legal = credentials.legal_for(owner, people)
    return {'name': name, 'id': owner, 'legal': credentials.representative_view(legal, license_data) if legal else None,
            'bank': bank[0] if bank else None,
            'aliases': json.loads(meta.get('曾用名', '[]')),
            'default': path == library.PROFILE, 'fields': fields,
            'details': library.profile_details(path), 'source': meta.get('来源', ''), 'updated': meta.get('更新', '')}


def _profile_values(form, *, old=None, delete=False):
    old = old or {}
    selected = {_text(form.get('field')): ''} if delete else _mapping(form.get('fields'))
    reserved = _reserved_fields()
    editable = set(credentials.license_fields()) if not delete and not form.get('adding') else set()
    expected = _mapping(form.get('expected', {}))
    values = {}
    for key, value in selected.items():
        if not _text(key, limit=80) or re.search(r'[:：#]', key) or key != key.strip():
            raise ValueError('字段名无效。')
        if key in ('地址', '联系地址'):
            raise ValueError('请在通讯地址中修改标书地址。')
        if key in reserved and key not in editable:
            raise ValueError('该字段来自营业执照或开户证明，请在上面修改。')
        if form.get('adding') and key in old:
            raise ValueError('该字段已存在，请直接编辑。')
        if delete and key not in old:
            raise ValueError('该字段已删除。')
        if _blocked(key):
            raise ValueError('档案不能保存本次投标价格或税率。')
        if _external(key):
            raise ValueError(f'请在对应证件、代表资料或本项目中维护“{key}”。')
        if key in expected and expected[key] != old.get(key, ''):
            raise ValueError(f'“{key}”已修改，请刷新档案后再保存。')
        values[key] = _text(value, limit=12000 if key in PROFILE_SECTIONS else 2000,
                            multiline=key in PROFILE_SECTIONS)
    return values


def _save_profile(form, *, delete=False):
    subject = form.get('subject')
    path, old = _subject(subject)
    values = _profile_values(form, old={**old, **library.profile_details(path)}, delete=delete)
    if '投标人名称' in values:
        name = component(values['投标人名称'])
        existing = library.subject_for(name)
        if name != subject and existing and existing[0] != path:
            raise ValueError('资料库已有同名主体。')
    else:
        name = subject
    text = path.read_text('utf-8')
    for key, value in values.items():
        if key in PROFILE_SECTIONS:
            pat = r'^## ' + re.escape(key) + r'[^\S\n]*\n.*?(?=^## |\Z)'
            # 避免子节标题被当成同级节边界。
            if re.search(r'^## ', value, re.M):
                raise ValueError('档案内容请使用普通文字或三级标题。')
            chunk = '' if delete else f'## {key}\n\n{value}\n\n'
            text = re.sub(pat, lambda _: chunk, text, flags=re.M | re.S) if re.search(pat, text, re.M | re.S) else text.rstrip() + '\n\n' + chunk
            continue
        section = re.search(r'(^## 基本信息[^\S\n]*\n)(.*?)(?=^## |\Z)', text, re.M | re.S)
        if not section:
            raise ValueError('档案缺少“基本信息”一节。')
        body = section[2]
        row = re.compile(r'^(-[^\S\n]*' + re.escape(key) + r'[^\S\n]*[：:][^\S\n]*).*$', re.M)
        if delete:
            body = re.sub(row.pattern + r'\n?', '', body, flags=re.M)
        elif row.search(body):
            body = row.sub(lambda match: match[1] + value, body)
        else:
            rows = list(re.finditer(r'^- .*$', body, re.M))
            offset = rows[-1].end() if rows else 0
            body = body[:offset] + f'\n- {key}：{value}' + ('\n' if not rows else '') + body[offset:]
        text = text[:section.start(2)] + body + text[section.end(2):]
    if values:
        today = date.today().isoformat()
        aliases = json.loads(library._meta(path).get('曾用名') or '[]')
        if name != subject:
            aliases = list(dict.fromkeys([*aliases, subject]))
            aliases = [alias for alias in aliases if alias != name]
        changed = {'更新': today}
        if aliases or name != subject:
            changed['曾用名'] = json.dumps(aliases, ensure_ascii=False)
        header = re.match(r'^---\n(.*?)\n---\n', text, re.S)
        if header:
            content = header[1]
            for key, value in changed.items():
                pattern = rf'^{key}:.*$'
                if re.search(pattern, content, re.M):
                    content = re.sub(pattern, lambda _: f'{key}: {value}', content, flags=re.M)
                else:
                    content += f'\n{key}: {value}'
            text = f'---\n{content}\n---\n' + text[header.end():]
        else:
            text = _frontmatter(changed, text, record=False)
        atomic_file(path, text=text)
    return {'subject': name}


def _int(value):
    return int(value) if str(value).isdigit() else 0


def _module_row(mid, path):
    meta = library._meta(path)
    return {'id': mid, 'title': meta.get('title', path.stem), 'group': path.parent.name,
            'source': meta.get('来源', ''), 'words': _int(meta.get('字数')), 'images': _int(meta.get('图片')),
            'usage': meta.get('适用', ''), 'edited': meta.get('手改') == '是'}


def _module(mid):
    record = library.catalog().get(_text(mid))
    if not record or record['kind'] != '模块':
        raise ValueError('找不到方案模块。')
    return record['path']


def _image_path(group, link):
    if not re.match(r'^图片/[^/]+$', link):
        raise ValueError('只能读取本分组“图片”目录里的图片。')
    file = library_path('模块', group, *link.split('/'))
    if file.suffix.lower() not in MODULE_IMAGE_EXT:
        raise ValueError('只能读取支持的图片格式。')
    return file


def _module_body(mid):
    path = _module(mid)
    raw = path.read_text('utf-8')
    _, body = split_metadata(raw)
    data = _module_row(mid, path)
    data.update(body=body.removeprefix('\n'), revision=hashlib.sha256(raw.encode()).hexdigest())
    return data


def _attachment(value, uploads, extensions=DOC_EXT):
    if not isinstance(value, str) or value not in uploads:
        raise ValueError('请重新选择上传文件。')
    file = Path(uploads[value])
    if file.is_symlink() or not file.is_file() or file.suffix.lower() not in extensions:
        raise ValueError('文件不存在或格式不支持。')
    return file


def _save_module(form, uploads):
    mid = form.get('id')
    old = _module(mid) if mid else None
    if old and form.get('revision') and _module_body(mid)['revision'] != form['revision']:
        raise ValueError('模块已更新，请重新打开后再保存。')
    title = component(_text(form.get('title'), limit=120))
    group = component(_text(form.get('group'), limit=100))
    gdir = library_path('模块', group)
    usage = _text(form.get('usage', ''), limit=2000)
    body = form.get('body')
    _text(body, limit=8_000_000, multiline=True)
    copy = form.get('copy') is True
    old_meta = library._meta(old) if old else {}
    ids = library.module_ids()
    library.write_module_ids(ids)
    if old and old.parent == gdir and not copy:
        path = old
    else:
        used = [int(m[1]) for f in gdir.glob('*.md') if (m := re.match(r'^(\d+)-', f.name))]
        path = library_path('模块', group, f'{max(used, default=0) + 1:02d}-{library._slug(title)}.md')
    key = path.relative_to(library.MODULES).as_posix()
    if old and not copy:
        ids.pop(old.relative_to(library.MODULES).as_posix())
    else:
        mid = library.next_module_id(ids)
    ids[key] = mid
    staged = {}
    def image(match):
        link = match[2] or match[3]
        if link.startswith('上传/'):
            src = _attachment(link[3:], uploads, library.IMG_EXT)
        elif old and old.parent != gdir and link.startswith('图片/'):
            src = _image_path(old.parent.name, link)
            if not src.is_file():
                return match[0]
        else:
            if link.startswith('图片/'):
                _image_path(group, link)
            elif not re.match(r'^https?://', link, re.I):
                raise ValueError('本地图片请通过“插入图片”上传。')
            return match[0]
        if src not in staged:
            staged[src] = library_path('模块', group, '图片', uuid4().hex + src.suffix.lower())
        return f'![{match[1]}](图片/{staged[src].name})'

    body = IMAGE_LINK.sub(image, body)
    if re.search(r'!\[[^\]]*\]\(上传/', body):
        raise ValueError('有图片没有完成上传。')
    words = len(re.sub(r'\s+|[|#*]', '', IMAGE_LINK.sub('', body)))
    info = {**old_meta, 'title': title, '分组': group, '来源': old_meta.get('来源', ''),
            '字数': words, '图片': len(IMAGE_LINK.findall(body)), '适用': usage, '手改': '是'}
    for src, dest in staged.items():
        atomic_file(dest, source=src)
    atomic_file(path, text=_frontmatter(info, body, record=False))
    if old != path or copy:
        try:
            library.write_module_ids(ids)
        except OSError:
            path.unlink(missing_ok=True)
            raise
        if old and not copy:
            old.unlink()
    return {'id': mid}


def _delete_files(paths, updates):
    """先在同一卷暂存全部原件及旧索引，发布失败按相反顺序还原。"""
    with TemporaryDirectory(prefix='.删除-', dir=library.LIBRARY) as temp:
        moved = {}
        written = []
        try:
            for path in dict.fromkeys([*paths, *updates]):
                if path.exists():
                    backup = Path(temp) / str(len(moved))
                    path.rename(backup)
                    moved[path] = backup
            for path, value in updates.items():
                if isinstance(value, str):
                    atomic_file(path, text=value)
                else:
                    write_json(path, value)
                written.append(path)
        except Exception:
            for path in written:
                if path not in moved:
                    path.unlink(missing_ok=True)
            for path, backup in reversed(moved.items()):
                backup.replace(path)
            raise
    return {}


def _originals(base, files):
    from .intake import sidecar
    paths = []
    for item in files:
        path = library_path(*base, item['file'])
        if path.suffix.lower() not in DOC_EXT:
            raise ValueError('原件格式无效。')
        paths.extend([path, sidecar(path)])
    return paths


def _delete_document(form):
    from .intake import document_index
    kind, file = form.get('kind'), component(form.get('file'))
    if kind not in ('资质', '财务'):
        raise ValueError('请指定资质或财务。')
    path, entries = document_index(kind)
    row = entries.pop(file, None)
    if not row or row.get('binding') != form.get('binding'):
        raise ValueError('原件或所属主体已更新，请刷新后删除。')
    if row.get('binding') and any(r.get('replaces') == row['binding'] for r in entries.values()):
        raise ValueError('请先完成或取消已有的换照。')
    files = row['recognition']['files'] if row.get('recognition') else [{'file': file}]
    return _delete_files(_originals((kind,), files), {path: entries})


def _delete_legal(form):
    folder = credentials.REPRESENTATIVE_FOLDERS[credentials.LEGAL]
    rows = credentials.representatives(credentials.LEGAL)
    row = rows.pop(component(form.get('id')), None)
    if not row or row['recognition']['version'] != form.get('version'):
        raise ValueError('法定代表人已变更，请刷新后再删除。')
    return _delete_files(_originals((folder,), row['recognition']['files']),
                         {library_path(folder, '_信息.json'): rows})


def _store_card(scans, docs, card):
    for side in credentials.ID_SIDES:
        scans.pop(side, None)
    if card['files']:
        key = card['files'][0]['file']
        docs[key] = card
        for item in card['files']:
            scans[item['side']] = key


def _delete_scan(form):
    name, file = component(form.get('name')), component(form.get('file'))
    row = _record('人员', name)
    doc = row and row['documents'].pop(file, None)
    if not doc or doc['version'] != form.get('version'):
        raise ValueError('证件已变更，请刷新后再删除。')
    if doc['slot'] == '身份证':
        side = form.get('side')
        if side not in credentials.ID_SIDES:
            raise ValueError('请选择要删除的身份证面。')
        remaining = credentials.id_card(doc, {}, {}, {}, same_image=doc['sameImage'], remove=side)
        _store_card(row['scans'], row['documents'], remaining)
        doc['files'] = [item for item in doc['files'] if item['side'] == side]
    else:
        row['scans'] = {k: v for k, v in row['scans'].items() if v != file}
    for cert in row['certificates']:
        if cert.get('扫描件') == file:
            del cert['扫描件']
    return _delete_files(_originals(('人员', name), doc['files']),
                         {_record_path('人员', name): _record_markdown('人员', row)})


def _delete_subject(form):
    from . import people_intake
    owner = library.require_owner(form.get('owner'))
    path = library_path(*Path(owner).parts)
    if path == library.PROFILE or path.parent != library_path('投标主体'):
        raise ValueError('默认主体不能删除。')
    paths, updates, counts = [path], {}, {}
    for kind in ('资质', '财务', credentials.LEGAL, people_intake.FOLDER):
        folder = credentials.REPRESENTATIVE_FOLDERS.get(kind, kind)
        index = library_path(folder, '_信息.json')
        rows = json_file(index, {})
        ids = [key for key, row in rows.items() if row.get('owner') == owner]
        counts[kind] = len(ids)
        for key in ids:
            row = rows.pop(key)
            files = row['recognition']['files'] if row.get('recognition') else [{'file': key}]
            paths.extend(_originals((folder,), files))
        if ids:
            updates[index] = rows
    people, cases = _records('人员'), _records('业绩')
    removed = {}
    for kind, rows in (('人员', people), ('业绩', cases)):
        removed[kind] = {r['name'] for r in rows if r['owner'] == owner}
        counts[kind] = len(removed[kind])
        paths.extend(library_path(kind, name) for name in removed[kind])
    if 'counts' in form and counts != form['counts']:
        raise ValueError('名下资料已变更，请刷新后再删除。')
    # 改归主体后，另一侧可能还保存着原来的关联。
    for row in people:
        if row['owner'] != owner and removed['业绩'].intersection(row['cases']):
            row['cases'] = [n for n in row['cases'] if n not in removed['业绩']]
            updates[_record_path('人员', row['name'])] = _record_markdown('人员', row)
    for row in cases:
        if row['owner'] != owner and removed['人员'].intersection([*row['people'], row['manager']]):
            row['people'] = [n for n in row['people'] if n not in removed['人员']]
            if row['manager'] in removed['人员']:
                row['manager'] = ''
            updates[_record_path('业绩', row['name'])] = _record_markdown('业绩', row)
    return _delete_files(paths, updates)


def _delete_module(form):
    path = _module(form.get('id'))
    if form.get('revision') and _module_body(form['id'])['revision'] != form['revision']:
        raise ValueError('模块已更新，请重新打开后再删除。')
    ids = library.module_ids()
    library.retire_module_id(ids, path.relative_to(library.MODULES).as_posix())
    def images(file):
        return {m[2] or m[3] for m in IMAGE_LINK.finditer(file.read_text('utf-8'))}
    unused = images(path)
    for other in library.module_paths():
        if other.parent == path.parent and other != path:
            unused -= images(other)
    paths = [path, *(_image_path(path.parent.name, link) for link in unused if link.startswith('图片/'))]
    return _delete_files(paths, {library_path('模块', '_编号.json'): ids})


def _delete_module_group(form):
    gdir = library_path('模块', component(_text(form.get('group'), limit=100)))
    paths = [f for f in library.module_paths() if f.parent == gdir]
    if not paths:
        raise ValueError('找不到这个方案分组。')
    ids = library.module_ids()
    for f in paths:
        library.retire_module_id(ids, f.relative_to(library.MODULES).as_posix())
    return _delete_files([gdir], {library_path('模块', '_编号.json'): ids})


def _document_row(path, kind, info):
    expires = info.get('expires', '')
    if kind == '财务' and 'statements' in info.get('recognition', {}):
        from .statements import indicators
        schema = recognition.rules(kind)
        info.update(main=schema['main'], metrics=indicators(schema, info['recognition']))
    if info.get('type') == credentials.LICENSE:
        term = credentials.values(info['recognition']).get('营业期限', '')
        end = re.split(r'至|到|[~～—]', term)[-1].strip()
        dates = list(recognition.dates(recognition.norm(end)))
        expires = dates[-1] if dates and '长期' not in end else ''
        info['termEnd'] = expires or end
    days = (date.fromisoformat(expires) - date.today()).days if expires else None
    stat = path.stat()
    return {'kind': kind, 'file': path.name, 'bytes': stat.st_size, 'version': str(stat.st_mtime_ns), **info,
            'due': days is not None and days <= 30}


def _qualification_order(row):
    category, title = row['type'], row['title']
    if not category and title.startswith(credentials.LICENSE):
        return 0, 0
    order = DOC_TYPES.index(category) if category in DOC_TYPES else len(DOC_TYPES)
    if category == '资质 / 体系证书':
        iso = re.search(r'ISO\s*(?:/\s*IEC\s*)?[- ]*(\d+)', title, re.I)
        return order, int(iso[1]) if iso else float('inf')
    if category == '信用查询截图':
        site = next((i for i, name in enumerate(QUERY_CARD_ORDER) if title.startswith(name)), len(QUERY_CARD_ORDER))
        return order, site
    return order, 0


def _documents(kind, catalog=None):
    if catalog is None:
        catalog = library.catalog()
    rows = [_document_row(row['path'], kind, row['info']) for row in catalog.values() if row['kind'] == kind]
    return sorted(rows, key=_qualification_order) if kind == '资质' else rows


def _frontmatter(values, body, *, record=True):
    lines = [f'{key}: ' + (json.dumps(value, ensure_ascii=False) if record else str(value))
             for key, value in values.items()]
    return '---\n' + '\n'.join(lines) + '\n---\n\n' + body


def _record_path(kind, name):
    return library_path(kind, name, kind + '.md')


def _record(kind, name):
    path = _record_path(kind, name)
    if not path.is_file():
        return None
    header, body = split_metadata(path.read_text('utf-8'))
    values = {}
    for key, value in header.items():
        try:
            values[key] = json.loads(value)
        except ValueError:
            values[key] = value
    ownership = {'owner': values.get('所属主体'), 'binding': values.get('归属版本')}
    if kind == '业绩':
        return {**ownership, 'name': name, 'recognition': values['识别'], 'invoices': values['发票'],
                'people': values['参与人员'], 'manager': values['项目经理'],
                'contact': values['甲方联系人'], 'phone': values['甲方电话']}
    return {**ownership, 'name': name, 'fields': {key: str(values.get(key, '')) for key in PEOPLE_FIELDS},
            'roles': values.get('常任岗位', []), 'certificates': values.get('证书列表', []),
            'scans': values.get('扫描件', {}), 'cases': values.get('关联业绩', []),
            'documents': values.get('证件识别', {}), 'bio': body.removeprefix('\n')}


def _records(kind):
    folder = library_path(kind)
    return [row for child in sorted(folder.iterdir())
            if not child.name.startswith('.') and not child.is_symlink() and child.is_dir()
            and (row := _record(kind, child.name))] if folder.is_dir() else []


def _record_markdown(kind, row):
    if kind == '人员':
        header = {**row['fields'], '常任岗位': row['roles'], '证书列表': row['certificates'],
                  '关联业绩': row['cases'], '扫描件': row['scans'], '证件识别': row['documents']}
    else:
        header = {'识别': row['recognition'], '发票': row['invoices'], '参与人员': row['people'],
                  '项目经理': row['manager'], '甲方联系人': row['contact'], '甲方电话': row['phone']}
    return _frontmatter({'所属主体': row['owner'], '归属版本': row['binding'], **header}, row.get('bio', ''))


def _strings(values):
    if not isinstance(values, list):
        raise ValueError('请选择列表中的项目。')
    return list(dict.fromkeys(_text(value, limit=200) for value in values if value))


def _publish_record(kind, row, old_name, sources, after=None, *, cleanup=False):
    name = row['name']
    path = _record_path(kind, name)
    folder = library_path(kind)
    old = _record_path(kind, old_name).parent if old_name else None
    if path.parent.exists() and path.parent != old:
        raise ValueError('已有同名记录。')
    folder.mkdir(exist_ok=True)
    if old == path.parent and not sources and not after and not cleanup:
        atomic_file(path, text=_record_markdown(kind, row))
        return
    with TemporaryDirectory(prefix='.保存-', dir=folder) as temp:
        staging = Path(temp) / '新'
        backup = Path(temp) / '旧'
        if old:
            shutil.copytree(old, staging, ignore=shutil.ignore_patterns('.*'), symlinks=True)
        else:
            staging.mkdir()
        if old:
            if kind == '业绩':
                keep = {f['file'] for f in row['recognition']['files'] + row['invoices']}
            else:
                keep = {f['file'] for doc in row['documents'].values() for f in doc['files']}
            for f in staging.iterdir():
                if re.fullmatch(r'[a-f0-9]{32}\.\w+', f.name) and f.name not in keep:
                    f.unlink()
                    f.with_name(f.name + '.全文.md').unlink(missing_ok=True)
        for filename, src in sources.items():
            atomic_file(staging / filename, source=src)
        atomic_file(staging / path.name, text=_record_markdown(kind, row))
        if old:
            old.rename(backup)
        try:
            staging.rename(path.parent)
            if after:
                after()
        except (OSError, ValueError):
            if path.parent.exists():
                path.parent.rename(staging)
            if old:
                backup.rename(old)
            raise


def _rewrite_related(kind, rows):
    updated = []
    try:
        for row in rows:
            path = _record_path(kind, row['name'])
            old = path.read_text('utf-8')
            atomic_file(path, text=_record_markdown(kind, row))
            updated.append((path, old))
    except (OSError, ValueError):
        for path, old in reversed(updated):
            atomic_file(path, text=old)
        raise


def _sync_people(cases):
    reverse = {}
    for item in cases:
        for person in set([*item['people'], item['manager']]):
            reverse.setdefault(person, []).append(item['name'])
    changed = []
    for person in _records('人员'):
        names = reverse.get(person['name'], [])
        if person['cases'] != names:
            person['cases'] = names
            changed.append(person)
    _rewrite_related('人员', changed)


def _save_record(kind, form, uploads):
    old_name = form.get('original')
    previous = _record(kind, old_name) if old_name else None
    if old_name and not previous:
        raise ValueError('该记录已经删除。')
    owner = library.require_owner(form.get('owner'))
    if previous and owner != previous['owner']:
        raise ValueError('所属主体已变化，请刷新后使用改归主体。')
    fields = _mapping(form.get('fields'))
    values = {key: _text(fields.get(key, ''), limit=800) for key in PEOPLE_FIELDS}
    name = component(values['姓名'])
    sources = {}
    docs = {}
    def scan(token, slot):
        from .intake import pending
        src = _attachment(token, uploads)
        key = uuid4().hex + src.suffix.lower()
        sources[key] = src
        result = pending([(key, src)])
        result.update(slot=slot, expected=credentials.expected_types(slot))
        docs[key] = result
        return key

    scans = dict((previous or {}).get('scans', {}))
    incoming = _mapping(form.get('scans', {}))
    if not incoming.keys() <= set(PERSON_SCANS):
        raise ValueError('扫描件类型无效。')
    sides = {k: incoming[k] for k in credentials.ID_SIDES if k in incoming}
    card_key = next((scans[k] for k in credentials.ID_SIDES if k in scans), None)
    original = previous['documents'][card_key] if card_key else None
    same_image = form.get('sameImage', original and original['sameImage']) is True
    if sides or original and same_image != original['sameImage']:
        if original and form.get('idVersion') != original['version']:
            raise ValueError('身份证已更新，请刷新后重传。')
        remove = form.get('removeSide') if same_image else None
        if remove and remove != credentials.ID_SIDES[1]:
            raise ValueError('切换合图只能移除单独的反面。')
        card = credentials.id_card(original, sides, uploads, sources, same_image=same_image, remove=remove)
        _store_card(scans, docs, card)
    for key, token in incoming.items():
        if key not in credentials.ID_SIDES:
            scans[key] = scan(token, key)
    certs = []
    stored = {cert.get('扫描件') for cert in (previous or {}).get('certificates', [])}
    for cert in form.get('certificates', []):
        cert = _mapping(cert)
        attrs = {key: _text(cert.get(key, '')) for key in ('名称', '等级', '编号', '有效期至')}
        attrs['有效期至'] = _date(attrs['有效期至'])
        if cert.get('upload'):
            attrs['扫描件'] = scan(cert['upload'], '证书行')
        elif cert.get('扫描件') and cert['扫描件'] in stored:
            attrs['扫描件'] = cert.get('扫描件')
        if any(attrs.values()):
            certs.append(attrs)
    active = set(scans.values()) | {c.get('扫描件') for c in certs}
    for file, rec in (previous or {}).get('documents', {}).items():
        if file in active and file not in docs:
            if old_name != name:
                from .intake import reverify
                reverify('人员证件', rec, ('人员', old_name), owner, name)
            docs[file] = rec
    row = dict(name=name, fields=values, owner=owner, binding=previous['binding'] if previous else uuid4().hex, scans=scans, roles=_strings(form.get('roles', [])), certificates=certs,
               documents=docs, cases=(previous or {}).get('cases', []), bio=_text(form.get('bio', ''), limit=30000, multiline=True))
    after = None
    if old_name and old_name != name:
        after = lambda: _change_person_in_cases(old_name, name)
    _publish_record(kind, row, old_name, sources, after, cleanup=set(docs) != set((previous or {}).get('documents', {})))
    from .intake import job
    return {'name': name, 'jobs': [job('人员证件', rec, name) for rec in docs.values() if rec['status'] == '识别中']}


def _change_person_in_cases(old, name=None):
    changed = []
    for case in _records('业绩'):
        if old in case['people'] or old == case['manager']:
            if old == case['manager']:
                case['manager'] = name or ''
            case['people'] = [name if value == old else value for value in case['people'] if value != old or name]
            changed.append(case)
    _rewrite_related('业绩', changed)


def _delete_record(kind, form):
    name = form.get('name')
    path = _record_path(kind, name)
    if not path.is_file():
        raise ValueError('该记录已经删除。')
    folder = library_path(kind)
    with TemporaryDirectory(prefix='.删除-', dir=folder) as temp:
        backup = Path(temp) / '记录'
        path.parent.rename(backup)
        try:
            if kind == '人员':
                _change_person_in_cases(name)
            else:
                _sync_people(_records('业绩'))
        except (OSError, ValueError):
            backup.rename(path.parent)
            raise
    return {}


def _snapshot():
    from . import people_intake
    from .intake import case_view
    catalog = library.catalog(include_pending=True)
    docs, representatives = credentials.documents(), credentials.representatives(credentials.LEGAL)
    finance = json_file(library_path('财务', '_信息.json'), {})
    agents = [credentials.representative_view(row) for row in credentials.representatives(credentials.AGENT).values()]
    subjects = library.subjects()
    paths = {library.subject_id(path): path for path, _ in subjects.values()}
    profiles = [_profile_row(name, path, fields, docs, representatives) for name, (path, fields) in subjects.items()]
    drafts = []
    for file, row in docs.items():
        if row.get('comparison'):
            if row['owner'] not in paths or not recognition.matches_schema('资质', row['recognition']):
                continue
            row['comparison'] = credentials.differences(paths[row['owner']], row['recognition'], replacing=bool(row.get('replaces')))
            if not row.get('draft') and row['id'] in catalog:
                catalog[row['id']]['info']['comparison'] = row['comparison']
        if row.get('draft'):
            drafts.append({**row, 'kind': '资质', 'file': file, 'status': row['recognition']['status']})
    modules = [_module_row(mid, row['path']) for mid, row in catalog.items() if row['kind'] == '模块']
    people = _records('人员')
    pending = people_intake.records()
    owners = {p['name']: p['owner'] for p in people}
    cases = []
    related = {}
    for row in _records('业绩'):
        row['people'] = [p for p in row['people'] if owners.get(p) == row['owner']]
        if owners.get(row['manager']) != row['owner']:
            row['manager'] = ''
        cases.append(case_view(row))
        for person in set([*row['people'], row['manager']]):
            related.setdefault(person, []).append(row['name'])
    for person in people:
        person['cases'] = related.get(person['name'], [])
    for profile in profiles:
        owner = profile['id']
        profile['counts'] = {'资质': sum(r.get('owner') == owner for r in docs.values()),
                             '财务': sum(r.get('owner') == owner for r in finance.values()),
                             '人员': sum(r['owner'] == owner for r in people),
                             '业绩': sum(r['owner'] == owner for r in cases),
                             '法定代表人': int(bool(profile['legal'])),
                             people_intake.FOLDER: sum(r['owner'] == owner for r in pending.values())}
    return {'profileFields': PROFILE_FIELDS, 'reservedFields': sorted(_reserved_fields()),
            'profiles': profiles, 'modules': modules, 'qualifications': _documents('资质', catalog),
            'finance': sorted(_documents('财务', catalog), key=lambda row: row['year'], reverse=True),
            'people': people, 'peopleIntake': people_intake.view(people), 'agents': agents, 'cases': cases, 'licenseDrafts': drafts, 'licenseFields': credentials.license_fields()}


def _asset(form):
    from . import people_intake
    kind = form.get('kind')
    if kind in ('资质', '财务'):
        path = library_path(kind, form.get('file'))
        if path.suffix.lower() not in DOC_EXT:
            raise ValueError('材料格式无效。')
    elif kind in (*credentials.REPRESENTATIVE_FOLDERS.values(), people_intake.FOLDER):
        file = component(form.get('file'))
        row = json_file(library_path(kind, '_信息.json'), {}).get(form.get('name'))
        if not row or not any(f['file'] == file for f in row['recognition']['files']):
            raise ValueError('找不到代表证件。')
        path = library_path(kind, file)
    elif kind in ('人员', '业绩'):
        name = form.get('name')
        row = _record(kind, name)
        file = form.get('file')
        if not row:
            raise ValueError('该记录已经删除。')
        files = ([f for doc in row['documents'].values() for f in doc['files']] if kind == '人员'
                 else row['recognition']['files'] + row['invoices'])
        if not any(f['file'] == file for f in files):
            raise ValueError('该文件不在记录的扫描件中。')
        path = library_path(kind, name, file)
    elif kind == '模块':
        path = _image_path(form.get('group'), _text(form.get('file')))
        if path.suffix.lower() not in library.IMG_EXT:
            raise ValueError('这种图片格式无法页内预览。')
    else:
        raise ValueError('未知的资料类型。')
    if not path.is_file():
        raise ValueError('找不到要预览的资料库文件。')
    return list(path.relative_to(library.LIBRARY).parts)


def _word_text(src):
    try:
        units = docx_parse.parse(str(src))
    except (BadZipFile, KeyError) as error:
        raise ValueError('请选择有效的 Word 文档。') from error
    text = '\n'.join(unit['text'] for unit in units if unit['kind'] != 'img').strip()
    if not text:
        raise ValueError('Word 中没有可抽取的文字。')
    return text


def _resume_facts(form):
    people = _mapping(form.get('fields'))
    values = {key: _text(people.get(key, '')) for key in PEOPLE_FIELDS}
    if not values['姓名']:
        raise ValueError('请先填写姓名。')
    facts = []
    for label in ('学历', '毕业学校', '毕业年份', '专业', '职称', '职务', '从业年限'):
        if value := values[label]:
            facts.append(f'{label}：{value}')
    if roles := _strings(form.get('roles', [])):
        facts.append('常任岗位：' + '、'.join(roles))
    for certificate in form.get('certificates', []):
        if name := _text(_mapping(certificate).get('名称', '')):
            level = _text(certificate.get('等级', ''))
            facts.append('持有证书：' + name + ('（' + level + '）' if level else ''))
    from .intake import cases
    for case in cases(library.require_owner(form.get('owner'))):
        if (form.get('original') or values['姓名']) in [*case['people'], case['manager']]:
            period = ' 至 '.join(filter(None, [case['fields'][k] for k in ('服务期开始', '服务期结束')]))
            facts.append('参与项目：' + case['fields']['项目名称'] + ('（' + period + '）' if period else ''))
    return values['姓名'], facts


def _ai_task(operation, form, uploads):
    if operation == 'profileExtract':
        path, old = _subject(form.get('subject'))
        source = _word_text(_attachment(form.get('upload'), uploads, {'.docx'}))
        fields = list(dict.fromkeys((*PROFILE_FIELDS, *credentials.license_fields(), *old, *PROFILE_SECTIONS,
                                    '所属集团', '企业资质等级', '员工总人数',
                                    '纳税人识别号', '注册地址', '联系人', '电子邮箱')))
        excluded = _reserved_fields() - set(credentials.license_fields())
        fields = [key for key in fields if key not in excluded and not _blocked(key) and not _external(key)]
        prompt = ('从下方 Word 原文抽取当前投标主体的档案。只抽原文明确写出的字段，对不上主体或没有值则省略。'
                  '只返回 JSON 对象，键为字段名，值为直接摘录的字符串。不得写报价、税率或投标专用内容。\n'
                  f'主体：{form["subject"]}\n字段：{"、".join(fields)}\n\n# Word 原文\n{source}')
        return {'prompt': prompt, 'context': {'fields': fields, 'source': source, 'current': {**old, **library.profile_details(path)}}}
    name, facts = _resume_facts(form)
    prompt = ('根据下列编号事实为此人组织履历和业绩概述。按履历、岗位及证书、参与业绩的顺序选择有用事实。'
              '只返回 JSON，例如 {"order":[1,2]}；仅使用实际提供的编号。没有事实时返回空数组。'
              '不要生成新事实、项目名、证书号、报价或税率，缺项由程序标为待补。\n'
              f'姓名：{name}\n' + '\n'.join(f'{i}. {fact}' for i, fact in enumerate(facts, 1)))
    if requirements := _strings(form.get('requirements', [])):
        prompt += ('\n\n# 本项目评分和岗位要求（仅用于选择相关事实）\n'
                   + '\n'.join(requirements))
    return {'prompt': prompt, 'context': {'name': name, 'facts': facts}}


def _ai_check(operation, form):
    context = _mapping(form.get('context'))
    answer = _text(form.get('answer'), limit=100000, multiline=True)
    answer = re.sub(r'^\s*```(?:json)?\s*|\s*```\s*$', '', answer, flags=re.I)
    try:
        parsed = _mapping(json.loads(answer))
    except ValueError:
        raise ValueError('模型答案不是有效的 JSON 对象。') from None
    if operation == 'resumeDraft':
        facts = context['facts']
        order = parsed.get('order')
        if not isinstance(order, list) or any(type(i) is not int or not 1 <= i <= len(facts) for i in order):
            raise ValueError('模型答案引用了未提供的履历事实。')
        selected = [facts[i - 1] for i in dict.fromkeys(order)]
        selected.extend(fact for fact in facts if fact not in selected)
        credentials = [fact for fact in selected if not fact.startswith('参与项目：')]
        projects = [fact.removeprefix('参与项目：') for fact in selected if fact.startswith('参与项目：')]
        history = '；'.join(credentials) + '。' if credentials else '【待补：学历、工作经历或资质证书】。'
        experience = ('参与项目包括' + '、'.join(projects) + '。【待补：承担工作】。'
                      if projects else '【待补：参与项目及承担工作】。')
        return {'draft': f'{context["name"]}，{history}\n\n{experience}'}
    normalize = lambda value: re.sub(r'\s+', '', value)
    source = normalize(context['source'])
    rows = []
    for key, value in parsed.items():
        if key not in context['fields'] or _blocked(key):
            continue
        value = _text(value, limit=12000 if key in PROFILE_SECTIONS else 2000, multiline=key in PROFILE_SECTIONS)
        if value and normalize(value) not in source:
            raise ValueError(f'模型给出的“{key}”无法在 Word 原文中核对。')
        current = context['current'].get(key, '')
        if value and value != current:
            rows.append({'field': key, 'current': current, 'value': value})
    return rows


def _roster(form, uploads):
    from .library_roster import first_sheet
    rows = first_sheet(_attachment(form.get('upload'), uploads, {'.xlsx'}))
    aliases = {'员工姓名': '姓名', '人员姓名': '姓名', '姓名（必填）': '姓名', '最高学历': '学历', '毕业院校': '毕业学校',
               '工作年限': '从业年限', '从业年数': '从业年限', '出生日期': '出生年月', '岗位': '常任岗位'}
    headers = []
    candidates = []
    for index, values in enumerate(rows):
        if not headers:
            names = [aliases.get(value.strip(), value.strip()) for value in values]
            if '姓名' in names:
                headers = names
            continue
        fields = {key: value.strip() for key, value in zip(headers, values) if key in (*PEOPLE_FIELDS, '常任岗位')}
        if name := fields.get('姓名'):
            component(name)
            roles = [x.strip() for x in re.split(r'[,，、；;]', fields.pop('常任岗位', '')) if x.strip()]
            candidates.append({'row': index + 1, 'fields': fields, 'roles': roles,
                               'exists': _record('人员', name) is not None})
    if not headers:
        raise ValueError('首张工作表缺少“姓名”表头。')
    return candidates


def _import_roster(form, uploads):
    owner = library.require_owner(form.get('owner'))
    candidates = _roster(form, uploads)
    selections = _mapping(form.get('selections'))
    if any(value not in ('导入', '覆盖', '跳过') for value in selections.values()):
        raise ValueError('请为同名人员选择覆盖或跳过。')
    saved = []
    if any(selections.get(str(row['row'])) == '覆盖' and
           (person := _record('人员', row['fields']['姓名'])) and person.get('owner') != owner for row in candidates):
        raise ValueError('不能覆盖其他主体或尚未指定主体的同名人员。')
    for row in candidates:
        choice = selections.get(str(row['row']))
        if choice not in ('导入', '覆盖'):
            continue
        name = row['fields']['姓名']
        old = _record('人员', name)
        if old and choice != '覆盖':
            continue
        if old:
            old['fields'].update({key: value for key, value in row['fields'].items() if value})
            if row['roles']:
                old['roles'] = row['roles']
            _publish_record('人员', old, name, {})
        else:
            _save_record('人员', {**row, 'owner': owner}, {})
        saved.append(name)
    return saved


def command(operation, form, uploads=None, output=None):
    form = _mapping(form)
    uploads = _mapping(uploads or {})
    if operation == 'moduleImport':
        file = _attachment(form.get('upload'), uploads, {'.docx'})
        try:
            return library.import_docx(str(file), group=form.get('group'), confirmed=form.get('confirmation'), report=True)
        except (BadZipFile, KeyError) as error:
            raise ValueError('请选择有效的 Word 方案。') from error
    from . import binding, intake, people_intake
    if operation == 'download':
        from .watermark import download
        with library.library_lock(read_only=True):
            path = library_path(*_asset(form))
            if not output or output.resolve().is_relative_to(library.LIBRARY):
                raise ValueError('请指定库外输出文件。')
            return download(path, output, thumbnail=form.get('library') == 'thumbnail')
    reads = {
        'subjectChoices': lambda: binding.choices(form),
        'recognizeTask': lambda: intake.task(form),
        'reviewRead': lambda: intake.review_read(form),
        'snapshot': _snapshot, 'module': lambda: _module_body(form.get('id')), 'asset': lambda: _asset(form),
        'profileExtractTask': lambda: _ai_task('profileExtract', form, uploads),
        'profileExtractCheck': lambda: _ai_check('profileExtract', form),
        'resumeDraftTask': lambda: _ai_task('resumeDraft', form, uploads),
        'resumeDraftCheck': lambda: _ai_check('resumeDraft', form),
        'rosterPreview': lambda: _roster(form, uploads),
    }
    writes = {
        'subjectDelete': lambda: _delete_subject(form),
        'profileFieldDelete': lambda: _save_profile(form, delete=True),
        'documentDelete': lambda: _delete_document(form),
        'personScanDelete': lambda: _delete_scan(form),
        'legalDelete': lambda: _delete_legal(form),
        'profileSave': lambda: _save_profile(form),
        'subjectCreate': lambda: credentials.create_subject(_profile_values(form)),
        'subjectAdd': lambda: intake.document({'kind': '资质', 'upload': form.get('upload'),
                                              'fields': _profile_values(form)}, uploads, create=True),
        'licenseDecide': lambda: credentials.decide(form),
        'representativeSave': lambda: credentials.representative(form, uploads),
        'agentDelete': lambda: credentials.delete_agent(form),
        'moduleSave': lambda: _save_module(form, uploads), 'moduleDelete': lambda: _delete_module(form),
        'moduleGroupDelete': lambda: _delete_module_group(form),
        'assignOwner': lambda: intake.assign_owner(form),
        'documentSave': lambda: intake.document(form, uploads),
        'recognizeCheck': lambda: intake.check(form),
        'recognizeStop': lambda: intake.stop(form),
        'recognizeRecover': lambda: intake.recover(form),
        'recognizeStart': lambda: intake.start(form),
        'reviewSave': lambda: intake.finance_save(form, uploads) if form.get('kind') == '财务' else intake.review_save(form),
        'caseOrder': lambda: intake.order(form),
        'invoiceSave': lambda: intake.invoice(form, uploads),
        'invoiceDelete': lambda: intake.invoice(form, {}, delete=True),
        'caseLinks': lambda: intake.links(form),
        'personIntakeAdd': lambda: people_intake.add(form, uploads),
        'personIntakeChoose': lambda: people_intake.choose(form),
        'personIntakeDelete': lambda: people_intake.delete(form),
        'personIntakeSave': lambda: people_intake.confirm(form),
        'personSave': lambda: _save_record('人员', form, uploads),
        'caseSave': lambda: intake.contract(form, uploads),
        'personDelete': lambda: _delete_record('人员', form),
        'caseDelete': lambda: _delete_record('业绩', form),
        'rosterImport': lambda: _import_roster(form, uploads),
    }
    if operation in reads:
        with library.library_lock(read_only=True):
            return reads[operation]()
    if operation in writes:
        with library.library_lock():
            return writes[operation]()
    raise ValueError('未知的资料库操作。')
