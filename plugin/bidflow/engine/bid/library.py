"""企业资料库：把公司已有的 Word 资料拆成一条条可复用的模块（文字、表格、图片原样保留）。"""
from __future__ import annotations

import os
import json
import re
import shutil
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory

from . import docx_parse
from .locks import locked
from .project import DATA_ROOT

LIBRARY = Path(os.environ.get('BIDFLOW_LIBRARY') or DATA_ROOT / 'library').resolve()
MODULES = LIBRARY / '模块'
_LOCK_HELD = ContextVar('library_lock_held', default=False)


def _slug(text: str) -> str:
    text = re.sub(r'^[\d.．、\s]+', '', text).strip()
    return re.sub(r'[\\/:*?"<>|\s]+', '_', text)[:40] or '未命名'


def _markdown(units: list[dict], base_level: int, img_rel: str) -> str:
    out, i = [], 0
    while i < len(units):
        u = units[i]
        if u['kind'] == 'img':
            out.append(f'![]({img_rel}/{u["file"]})')
            i += 1
        elif u['kind'] == 'row':
            rows = []
            t = u.get('table')
            while i < len(units) and units[i]['kind'] == 'row' and units[i].get('table') == t:
                rows.append([c.strip() for c in units[i]['text'].split(' | ')])
                i += 1
            n = max(len(r) for r in rows)
            rows = [r + [''] * (n - len(r)) for r in rows]
            out.append('\n'.join(['| ' + ' | '.join(rows[0]) + ' |', '|' + '---|' * n] +
                                 ['| ' + ' | '.join(r) + ' |' for r in rows[1:]]))
        elif u.get('level') is not None:
            out.append('#' * min(6, u['level'] - base_level + 2) + ' ' + re.sub(r'^[\d.．、\s]+', '', u['text']))
            i += 1
        else:
            out.append(u['text'])
            i += 1
    return '\n\n'.join(out)


def _import_group(src, gdir, group):
    """一个资料文件 → 若干模块。按第二层标题拆分；只有一层标题的，整份文件是一个模块。"""
    img_dir = gdir / '图片'
    img_dir.mkdir(parents=True)
    units = docx_parse.parse(str(src), images_dir=img_dir)
    levels = sorted({u['level'] for u in units if u.get('level') is not None})
    top = levels[0] if levels else 0
    split = levels[1] if len(levels) > 1 else None
    parts: list[tuple[str, list[dict]]] = []
    cur_title, cur = src.stem, []
    for u in units:
        if split is not None and u.get('level') == split:
            if cur and any(x['kind'] != 'p' or x.get('level') is None for x in cur):
                parts.append((cur_title, cur))
            cur_title, cur = u['text'], []
            continue
        if u.get('level') == top and split is not None:
            continue
        cur.append(u)
    if cur:
        parts.append((cur_title, cur))
    written = []
    for no, (title, body) in enumerate(parts, 1):
        text = _markdown(body, split if split is not None else top, '图片')
        chars = sum(len(u['text']) for u in body)
        n_img = sum(1 for u in body if u['kind'] == 'img')
        name = f'{no:02d}-{_slug(title)}.md'
        meta = (f'---\ntitle: {re.sub(r"^[\d.．、\s]+", "", title)}\n分组: {group}\n来源: {src.name}\n'
                f'字数: {chars}\n图片: {n_img}\n适用: \n---\n\n')
        (gdir / name).write_text(meta + text + '\n', 'utf-8')
        written.append(f'{group}/{name}')
    if not any(img_dir.iterdir()):
        img_dir.rmdir()
    return written


def component(name):
    if (not isinstance(name, str) or not name.strip() or len(name.encode()) > 240
            or name.startswith('.') or '..' in name or name != name.strip()
            or re.search(r'[\\/:*?"<>|\x00-\x1f\x7f]', name)):
        raise ValueError('名称必须是有效的单个文件或目录名。')
    return name


def library_path(*parts):
    path = LIBRARY
    for part in parts:
        path /= component(part)
        if path.is_symlink():
            raise ValueError('资料库路径不能是符号链接。')
    return path


@contextmanager
def library_lock(*, read_only=False):
    if _LOCK_HELD.get():
        yield
        return
    if not read_only:
        LIBRARY.mkdir(parents=True, exist_ok=True)
    with locked(library_path('_写入.lock'), read_only):
        token = _LOCK_HELD.set(True)
        try:
            yield
        finally:
            _LOCK_HELD.reset(token)


def atomic_file(path, *, text=None, source=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        temp = Path(stream.name)
        try:
            if source is None:
                stream.write(text.encode('utf-8'))
            else:
                with source.open('rb') as original:
                    shutil.copyfileobj(original, stream)
            stream.flush()
            os.replace(temp, path)
        finally:
            temp.unlink(missing_ok=True)


def json_file(path, default=None):
    return json.loads(path.read_text('utf-8')) if path.is_file() and not path.is_symlink() else default


def write_json(path, value):
    atomic_file(path, text=json.dumps(value, ensure_ascii=False, indent=2) + '\n')


def module_paths():
    if MODULES.is_symlink():
        return []
    return sorted(f for f in MODULES.glob('*/*.md')
                  if not f.is_symlink() and not f.parent.is_symlink() and not f.parent.name.startswith('.'))


def module_ids(paths=None):
    paths = module_paths() if paths is None else paths
    saved = json_file(library_path('模块', '_编号.json'))
    if saved is None:
        return {f.relative_to(MODULES).as_posix(): f'M{i:02d}' for i, f in enumerate(paths, 1)}
    for f in paths:
        key = f.relative_to(MODULES).as_posix()
        if key not in saved:
            saved[key] = next_module_id(saved)
    return saved


def next_module_id(ids):
    return f'M{max((int(mid[1:]) for mid in ids.values()), default=0) + 1:02d}'


def write_module_ids(ids):
    write_json(library_path('模块', '_编号.json'), ids)


def retire_module_id(ids, key):
    mid = ids.pop(key)
    ids[f'.已删除/{mid}'] = mid
    return mid


def import_docx(path: str, *, group=None, confirmed=None, report=False):
    """解析成功后发布整组。重新导入时同标题模块保留编号。"""
    import hashlib
    src = Path(path).expanduser()
    group = component(group if group is not None else _slug(src.stem))
    gdir = library_path('模块', group)
    with library_lock():
        old = [f for f in module_paths() if f.parent == gdir]
        edited = [f for f in old if _meta(f).get('手改') == '是']
        if edited:
            revision = hashlib.sha256(b'\0'.join(f.name.encode() + b'\0' + f.read_bytes() for f in edited)).hexdigest()
            if confirmed != revision:
                if report:
                    return {'group': group, 'edited': [_meta(f).get('title', f.stem) for f in edited],
                            'confirmation': revision}
                raise ValueError(f'“{group}”组含手改过的模块，请确认后覆盖导入。')
        ids = module_ids()
        write_module_ids(ids)
        with TemporaryDirectory(prefix='.导入-', dir=MODULES) as folder:
            stage, backup = Path(folder) / '新', Path(folder) / '旧'
            written = _import_group(src, stage, group)
            if not written:
                raise ValueError('Word 中没有可以导入的方案内容。')
            updated = dict(ids)
            previous = {}
            for f in old:
                key = f.relative_to(MODULES).as_posix()
                previous.setdefault(_meta(f).get('title', f.stem), []).append(retire_module_id(updated, key))
            for key in written:
                title = _meta(stage / Path(key).name)['title']
                matches = previous.get(title)
                if matches:
                    mid = matches.pop(0)
                    del updated[f'.已删除/{mid}']
                else:
                    mid = next_module_id(updated)
                updated[key] = mid
            if gdir.exists():
                gdir.rename(backup)
            try:
                stage.rename(gdir)
                write_module_ids(updated)
            except OSError:
                if gdir.exists():
                    gdir.rename(stage)
                if backup.exists():
                    backup.rename(gdir)
                raise
        return {'group': group, 'written': written} if report else written


# ---------------- 写作和合册时取用 ----------------

PROFILE = LIBRARY / '公司档案.md'
QUALS = LIBRARY / '资质'
FINANCE = LIBRARY / '财务'
IMG_EXT = {'.png', '.jpg', '.jpeg', '.gif', '.bmp'}
IMAGE_LINK = re.compile(r'!\[([^\]\n]*)\]\(\s*(?:<([^>\n]+)>|([^()\n]+?))\s*\)')


def profile(path=None) -> dict:
    """公司档案“基本信息”一节的字段。"""
    path = PROFILE if path is None else path
    if path.is_symlink() or not path.is_file():
        return {}
    text = path.read_text('utf-8')
    m = re.search(r'^## 基本信息\s*$(.*?)(?=^## |\Z)', text, re.M | re.S)
    out = {}
    for line in (m.group(1) if m else '').splitlines():
        mm = re.match(r'^-\s*([^：:]+)[：:]\s*(.+)$', line)
        if mm:
            out[mm.group(1).strip()] = mm.group(2).strip()
    return out


def profile_details(path):
    """档案中以单独小节保存的可填字段。"""
    if not path:
        return {}
    text = path.read_text('utf-8')
    return {name: match.group(1).strip() for name in ('经营范围', '组织机构')
            if (match := re.search(rf'^## {name}\s*$(.*?)(?=^## |\Z)', text, re.M | re.S))}


def subjects():
    """保留原公司档案作为默认主体，其余主体保存在独立目录。"""
    folder = LIBRARY / '投标主体'
    extra = sorted(folder.glob('*.md')) if not folder.is_symlink() else []
    out = {}
    for path in (PROFILE, *extra):
        fields = profile(path)
        if fields.get('投标人名称'):
            out.setdefault(fields['投标人名称'], (path, fields))
    return out


def subject_for(name, available=None):
    available = subjects() if available is None else available
    if name in available:
        return available[name]
    for path, fields in available.values():
        aliases = _meta(path).get('曾用名')
        if aliases and name in json.loads(aliases):
            return path, fields
    return None


MISSING_OWNER = '缺少所属主体，不能使用'


def subject_id(path):
    return path.relative_to(LIBRARY).as_posix()


def owners():
    return {subject_id(path): {'id': subject_id(path), 'name': name,
                               'aliases': json.loads(_meta(path).get('曾用名', '[]'))}
            for name, (path, _) in subjects().items()}


def require_owner(owner):
    if not isinstance(owner, str) or owner not in owners():
        raise ValueError(MISSING_OWNER)
    return owner


def project_owner(pr):
    selected = subject_for(pr.meta()['bidder'])
    return subject_id(selected[0]) if selected else None


def split_metadata(text):
    match = re.match(r'^---\n(.*?)\n---(?:\n|$)', text, re.S)
    if not match:
        return {}, text
    return dict(re.findall(r'^([^:\n]+):[^\S\n]*(.*)$', match[1], re.M)), text[match.end():]


def _meta(f: Path) -> dict:
    return split_metadata(f.read_text('utf-8'))[0]


def document_info(path, kind, stored=None, *, valid_owners=None):
    folder = library_path(kind)
    if stored is None:
        stored = json_file(folder / '_信息.json', {})
    readme = LIBRARY / 'README.md'
    defaults = readme.read_text('utf-8').splitlines() if readme.is_file() and not readme.is_symlink() else []
    title = path.stem
    sample = any(line.startswith(f'- `{kind}/`') and '测试' in line for line in defaults)
    info = {'title': title, 'type': '', 'sample': sample, 'expires': '', 'queried': '',
            'year': '', 'audit': False, **stored.get(path.name, {})}
    rec = info.get('recognition', {})
    if valid_owners is None:
        valid_owners = owners()
    info['status'] = rec.get('status', '未识别') if info.get('owner') in valid_owners else MISSING_OWNER
    if rec.get('anchors'):
        if kind == '财务' and 'statements' not in rec:
            from .statements import LEGACY
            info.update(status='请重新识别', message=LEGACY)
            return info
        from .recognition import matches_schema
        if not matches_schema(kind, rec):
            info.pop('recognition')
            info.pop('comparison', None)
            info.update(status='字段定义已变更，请替换原件', obsolete=True)
            return info
        if kind != '财务' and not recognized(rec):
            return info
        fields = {r['name']: r['value'] for r in rec['anchors']}
        info.update(type=rec['type'], expires=fields.get('有效期至', ''), queried=fields.get('查询日期', ''),
                    year=fields.get('年度', ''),
                    audit=fields.get('是否审计报告') == '是')
    return info


def recognized(result):
    return result.get('status') in ('已确认（自动）', '已确认（人工）')


def confirmed(record):
    return bool(record.get('binding')) and recognized(record.get('recognition', {})) and record.get('owner') in owners()


def catalog(*, include_pending=False) -> dict:
    """资料清单：M 为方案模块，Q 为资质材料，F 为财务材料。"""
    with library_lock(read_only=True):
        return _catalog(include_pending)


def _catalog(include_pending):
    out = {}
    paths = module_paths()
    ids = module_ids(paths)
    for f in paths:
        mt = _meta(f)
        body = f.read_text('utf-8').split('\n---\n', 1)[-1]
        lead = re.sub(r'\s+', ' ', re.sub(r'!\[\]\([^)]*\)|[#|]', ' ', body))[:60].strip()
        out[ids[f.relative_to(MODULES).as_posix()]] = {'kind': '模块', 'path': f, 'title': f'{mt.get("分组", f.parent.name)} / {mt.get("title", f.stem)}',
                            'category': mt.get('分组', f.parent.name),
                            'line': f'（{mt.get("字数", "?")}字，图{mt.get("图片", 0)}）{lead}',
                            'usage': mt.get('适用', '')}
    valid_owners = owners()
    for prefix, d in (('Q', QUALS), ('F', FINANCE)):
        files = sorted(p for p in d.glob('*') if p.is_file() and not p.is_symlink() and not p.name.startswith('.')
                       and p.suffix.lower() in IMG_EXT | {'.pdf'}) if d.is_dir() and not d.is_symlink() else []
        stored = json_file(d / '_信息.json', {}) if files else {}
        high = max((int(row['id'][1:]) for row in stored.values() if re.fullmatch(prefix + r'\d+', row.get('id', ''))),
                   default=0)
        supplements = {item['file'] for row in stored.values() if prefix == 'F'
                       for item in row.get('recognition', {}).get('files', [])[1:]}
        for f in files:
            if f.name in supplements:
                continue
            kind = '资质' if prefix == 'Q' else '财务'
            info = document_info(f, kind, stored, valid_owners=valid_owners)
            if info.get('draft'):
                continue
            if 'id' not in info:
                high += 1
                info['id'] = f'{prefix}{high:02d}'
            usable = recognized(info) and bool(info.get('binding'))
            if not include_pending and not usable:
                continue
            details = ' · '.join(x for x in (info['year'] + ' 年度' if info['year'] else '',
                                              '审计报告' if info['audit'] else '') if x)
            if usable:
                rec = info['recognition']
                searchable = rec['anchors'] if kind == '财务' else rec['anchors'] + rec['extra']
                details = ' · '.join(filter(None, [details, rec['type'], *(
                    r['name'] + '：' + r['value'] for r in searchable if r['value'])]))
            out[info['id']] = {'kind': kind, 'category': kind, 'path': f, 'title': info['title'],
                               'line': details, 'info': info}
    return out


def module_text(mid: str) -> str:
    """模块正文；图片路径改成绝对路径，合册时可以直接插图。"""
    f = catalog()[mid]['path']
    body = split_metadata(f.read_text('utf-8'))[1].strip()

    def expand(match):
        target = match[2] or match[3]
        if not re.fullmatch(r'图片/[^/]+', target):
            return match[0]
        path = library_path('模块', f.parent.name, *target.split('/'))
        return f'![{match[1]}]({path})'

    return IMAGE_LINK.sub(expand, body)


def material_images(mid: str):
    from .recognition import page_count
    path = catalog()[mid]['path']
    return [(path, number) for number in range(1, page_count(path) + 1)]
