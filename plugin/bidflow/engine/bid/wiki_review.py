"""知识库浏览、待审提交与合入。"""
import hashlib
import json
import re
from contextlib import contextmanager
from datetime import date
from difflib import SequenceMatcher
from pathlib import Path
from uuid import uuid4

from . import locks, wiki
from .flow import STEPS
from .library import atomic_file, json_file, write_json
from .project import PACKAGE_ROOT

STEP_INFO = {
    'parse': ('source', 1),
    'map': ('source', 1), 'label': ('source', 1), 'facts': ('interpret', 1),
    'ledger': ('interpret', 1), 'focus': ('interpret', 1),
    'outline': ('outline', 2), 'assign': ('outline', 2), 'sections': (None, 3),
    'pick': ('pick', 3), 'write-template': (None, 4), 'write-body': (None, 4),
    'check': ('annotate', 4), 'holes': (None, 4), 'review': ('review', 5), 'group': ('review', 5),
    'assemble': ('volumes', 6), 'library': ('library', None),
}
TITLES = {step['name']: step['title'] for step in STEPS}
TITLES.update({'library': '资料识别', 'write-template': '模板填写', 'write-body': '正文写作'})
LOG_HEADER = '# 操作日志\n\n格式：`YYYY-MM-DD | 动作 | 页面 | 说明`\n'


@contextmanager
def locked(*, read_only=False):
    with locks.locked(wiki.WIKI / '.lock', read_only):
        wiki.pages.cache_clear()
        try:
            yield
        finally:
            wiki.pages.cache_clear()


def component(value):
    if (not isinstance(value, str) or not value.strip() or value.startswith('.')
            or re.search(r'[\\/<>:"|?*\x00-\x1f\x7f]', value)):
        raise ValueError('知识页或待审文件名无效。')
    return value


def page_path(target):
    if not isinstance(target, str):
        raise ValueError('请选择知识页。')
    parts = target.split('/')
    if len(parts) != 2 or parts[0] not in wiki.CATEGORIES:
        raise ValueError('知识页分类或路径无效。')
    name = component(parts[1])
    path = wiki.WIKI / parts[0] / (name if name.endswith('.md') else name + '.md')
    if path.parent.is_symlink() or path.is_symlink():
        raise ValueError('知识库路径不能是符号链接。')
    return path


def pending_path(name):
    directory = wiki.pending_dir()
    if directory.is_symlink():
        raise ValueError('待审目录不能是符号链接。')
    path = directory / (component(name) + '.md')
    if path.is_symlink() or not path.is_file():
        raise ValueError('待审条目已处理或不存在。')
    return path


def _write_pending(name, text):
    directory = wiki.pending_dir()
    if directory.is_symlink():
        raise ValueError('待审目录不能是符号链接。')
    path = directory / (component(name) + '.md')
    if path.exists() or path.is_symlink():
        raise ValueError('待审条目已存在。')
    atomic_file(path, text=text)


def save_pending(name, text):
    with locked():
        _write_pending(name, text)


def digest(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def revision():
    # 与出题使用同一批生效页，以页面路径和正文内容绑定评测。
    return digest(repr([(p['path'], p['title'], p['steps'], p['when'], p['body']) for p in wiki.pages()]))


def read_pending(path):
    text = path.read_text('utf-8')
    _, meta, body = wiki.split_page(text)
    target = page_path(meta.get('target'))
    intro, _, sections = body.partition('\n## 拟写入内容\n')
    sections, _, impact = sections.rpartition('\n## 影响\n')
    proposed, _, source = sections.rpartition('\n## 依据\n')
    summary = re.search(r'^# 待审[：:][ \t]*(.+)$', intro, re.M)
    mode = meta.get('mode', 'create' if not target.exists() and 'steps' in meta else 'append')
    if (mode not in ('create', 'replace', 'append') or not proposed.strip()
            or re.search(r'^## 变更记录[ \t]*$', proposed, re.M)):
        raise ValueError('待审条目缺少有效的拟写入内容。')
    before = target.read_text('utf-8') if target.is_file() else None
    rel = target.relative_to(wiki.WIKI)
    page = wiki.read_page(rel, before) if before is not None else None
    title = page['title'] if page else meta.get('title', target.stem)
    steps = page['steps'] if page else [s.strip() for s in meta.get('steps', '').strip('[]').split(',') if s.strip()]
    when = page['when'] if page else meta.get('when', '全部')
    if when not in wiki.CONDITIONS:
        raise ValueError('知识页加载条件无效。')
    return {
        'id': path.stem, 'path': rel.with_suffix('').as_posix(), 'title': title, 'steps': steps, 'when': when,
        'mode': mode, 'created': meta.get('created', ''), 'reason': meta.get('reason', ''), 'source': source.strip(),
        'summary': summary[1] if summary else path.stem, 'impact': impact.strip(),
        'before': page['body'] if page else '', 'changes': page['changes'] if page else '',
        'proposed': proposed.strip(), 'base': meta.get('base'), 'hash': digest(text),
        'conflict': ((mode == 'create' and page is not None) or (mode != 'create' and page is None)
                     or (mode == 'replace' and meta.get('base') != digest(before or ''))),
    }


def pending_preview(item):
    before, proposed = item['before'], item['proposed']
    if item['mode'] == 'append':
        return [{'text': before}, {'text': proposed, 'added': True}]
    old, new = before.splitlines(), proposed.splitlines()
    return [{'text': '\n'.join(new[j:k]), 'added': tag != 'equal'}
            for tag, _, _, j, k in SequenceMatcher(None, old, new, autojunk=False).get_opcodes() if j != k]


def candidate(item, change=None):
    path = page_path(item['path'])
    if item['conflict']:
        raise ValueError('目标页已变化，请重新提交待审。')
    if item['mode'] == 'create':
        front = f'title: {item["title"]}\nsteps: [{", ".join(item["steps"])}]\nwhen: {item["when"]}\norder: 50'
    else:
        front, _, _ = wiki.split_page(path.read_text('utf-8'))
    body = item['proposed']
    if item['mode'] == 'append':
        body = (item['before'] + '\n\n' + body).strip()
    changes = '\n'.join(filter(None, (item['changes'], change)))
    return f'---\n{front}\n---\n\n{body}\n\n## 变更记录\n{changes}\n'


def token(item):
    return digest(revision() + item['hash'])


def logs():
    path = wiki.WIKI / 'log.md'
    if path.is_symlink():
        raise ValueError('变更日志不能是符号链接。')
    original = path.read_text('utf-8') if path.is_file() else ''
    rows = []
    for line in original.splitlines():
        if re.match(r'^\d{4}-\d\d-\d\d\s*\|', line):
            fields = [part.strip() for part in line.split('|', 3)]
            if len(fields) == 4:
                day, action, pages, description = fields
                rows.append(dict(date=day, action=action, pages=pages.split('、'), description=description))
    return path, original, rows


def pending_items():
    from .evaluation import comparison, latest_baselines, runs

    directory = wiki.pending_dir()
    if directory.is_symlink():
        raise ValueError('待审目录不能是符号链接。')
    items = []
    scores = None
    for path in sorted(directory.glob('*.md'), reverse=True):
        if not path.is_file() or path.is_symlink():
            continue
        try:
            item = read_pending(path)
        except ValueError as error:
            items.append({'id': path.stem, 'path': path.stem, 'summary': str(error), 'steps': [],
                          'conflict': True, 'invalid': True})
            continue
        item['preview'] = pending_preview(item)
        if 'label' in item['steps'] and not item['conflict']:
            if scores is None:
                scores = runs()
            item['evaluation'] = comparison(token(item), scores, latest_baselines(scores))
        items.append(item)
    return items


def counts():
    return {'pages': len(wiki.pages()), 'pending': sum(
        f.is_file() and not f.is_symlink() for f in wiki.pending_dir().glob('*.md'))}


def step_options():
    return [{'id': s, 'title': TITLES[s], 'route': STEP_INFO[s][0], 'gate': STEP_INFO[s][1]} for s in wiki.STEPS]


def _default_proposals():
    directory = wiki.pending_dir()
    if directory.is_symlink():
        raise ValueError('待审目录不能是符号链接。')
    proposals = {}
    for path in directory.glob('default-*.md'):
        if path.is_symlink() or not path.is_file():
            continue
        try:
            item = read_pending(path)
        except ValueError:
            continue
        if item['source'] == 'bidflow 出厂知识库':
            proposals.setdefault(item['path'], []).append(path)
    return proposals


def _update_default(target, text, key, old_version, version):
    log, original, _ = logs()
    description = f'出厂更新：{key}（{old_version} → {version}）'
    entry = f'{date.today().isoformat()} | 出厂更新 | {key} | {description}'
    # 摘要只覆盖正文，保留本地页首及新增的变更记录。
    before = target.read_text('utf-8')
    front, _, content = wiki.split_page(before)
    _, _, updated = wiki.split_page(text)
    changes = wiki.split_changes(updated)[1].splitlines()
    local = [line for line in wiki.split_changes(content)[1].splitlines() if line and line not in changes]
    if local:
        updated = updated.rstrip() + '\n' + '\n'.join(local) + '\n'
    atomic_file(target, text=f'---\n{front}\n---\n{updated}')
    try:
        atomic_file(log, text=(original or LOG_HEADER).rstrip() + '\n' + entry + '\n')
    except OSError:
        atomic_file(target, text=before)
        raise


def queue_defaults():
    defaults = PACKAGE_ROOT / 'defaults'
    history = json.loads((defaults / 'wiki-history.json').read_text('utf-8'))
    versions = json.loads((defaults / 'wiki-versions.json').read_text('utf-8'))
    version = json.loads((PACKAGE_ROOT / 'package.json').read_text('utf-8'))['version']
    record = wiki.WIKI.parent / '.bidflow' / 'wiki-defaults.json'
    fingerprints = {}
    with locked():
        previous = json_file(record, {})
        proposals = _default_proposals()
        current = {p['path']: p for p in wiki.pages()}
        for source in sorted((defaults / 'wiki').glob('*/*.md')):
            if source.parent.name not in wiki.CATEGORIES:
                continue
            text = source.read_text('utf-8')
            page = wiki.read_page(source.relative_to(defaults / 'wiki'), text)
            key, body = page['path'], page['body']
            fingerprints[key] = digest(body)
            active = current.get(key)
            target = page_path(key)
            # 记录只用于避免重复提议。旧版可能已经记下新摘要，但正文仍停在旧版。
            if active and (old := digest(active['body'])) in history[key]:
                if old != fingerprints[key]:
                    _update_default(target, text, key, versions[key][old], version)
                for pending in proposals.get(key, []):
                    pending.unlink()
                continue
            if previous.get(key) == fingerprints[key]:
                continue
            if active:
                fields = f'base: {digest(target.read_text("utf-8"))}\n'
            else:
                fields = f'title: {page["title"]}\nsteps: [{", ".join(page["steps"])}]\nwhen: {page["when"]}\n'
            name = 'default-' + digest(key + '\n' + body)[:24]
            if not (wiki.pending_dir() / (name + '.md')).exists():
                _propose(name, target, 'replace' if active else 'create', fields, page['steps'], body,
                         f'出厂知识页更新「{key}」', 'bidflow 出厂知识库')
        if previous != fingerprints:
            write_json(record, fingerprints)


def snapshot():
    queue_defaults()
    with locked(read_only=True):
        pages = wiki.pages()
        return {
            'categories': list(wiki.CATEGORIES), 'pages': [
                {**p, 'category': p['path'].split('/')[0], 'hash': digest(page_path(p['path']).read_text('utf-8'))}
                for p in pages if p['path'].split('/')[0] in wiki.CATEGORIES],
            'pending': pending_items(), 'logs': list(reversed(logs()[2])),
            'steps': step_options(),
        }


def required(form, key, label, *, single_line=False):
    value = form.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f'请填写{label}。')
    if single_line and len(value.strip().splitlines()) != 1:
        raise ValueError(f'{label}须写在一行。')
    return value.strip()


def submit(form):
    mode = form.get('mode')
    body = required(form, 'body', '正文')
    reason = required(form, 'reason', '原因', single_line=True)
    if re.search(r'^## 变更记录[ \t]*$', body, re.M):
        raise ValueError('正文中请省去“变更记录”。')
    with locked():
        if mode == 'create':
            title = component(required(form, 'title', '标题', single_line=True))
            if title.endswith('.md'):
                raise ValueError('标题请省去文件扩展名。')
            path = page_path(required(form, 'category', '分类') + '/' + title + '.md')
            steps = form.get('steps')
            if path.exists():
                raise ValueError('已有同名知识页。')
            if not isinstance(steps, list) or not steps or any(s not in wiki.STEPS for s in steps):
                raise ValueError('请至少选择一个有效步骤。')
            steps = list(dict.fromkeys(steps))
            when = form.get('when', '全部')
            if when not in wiki.CONDITIONS:
                raise ValueError('知识页加载条件无效。')
            fields = f'title: {title}\nsteps: [{", ".join(steps)}]\nwhen: {when}\n'
        elif mode == 'replace':
            path = page_path(form.get('path'))
            if not path.is_file():
                raise ValueError('知识页不存在。')
            original = path.read_text('utf-8')
            page = wiki.read_page(path.relative_to(wiki.WIKI), original)
            if form.get('hash') != digest(original):
                raise ValueError('目标页已变化，请重新打开后编辑。')
            if page['body'] == body:
                raise ValueError('正文还没有改动。')
            steps = page['steps']
            fields = f'base: {digest(original)}\n'
        else:
            raise ValueError('待审类型无效。')
        name = f'{date.today().isoformat()}-{uuid4().hex[:12]}'
        _propose(name, path, mode, fields, steps, body, reason, '人工提交')
        return {'id': name}


def _propose(name, path, mode, fields, steps, body, reason, source):
    day = date.today().isoformat()
    target = path.relative_to(wiki.WIKI).as_posix()
    kind = '新增' if mode == 'create' else '修改'
    _write_pending(name, (
        f'---\ntarget: {target}\ncreated: {day}\nmode: {mode}\nreason: {reason}\n{fields}---\n\n'
        f'# 待审：{kind}：{reason}\n\n## 拟写入内容\n\n{body}\n\n## 依据\n\n{source}\n\n'
        f'## 影响\n\n{"、".join(TITLES[s] for s in steps)}\n'))


def resolve(operation, form):
    from .evaluation import comparison, latest_baselines, runs

    with locked():
        pending = pending_path(form.get('id'))
        path, original_log, _ = logs()
        page, original_page = None, None
        day = date.today().isoformat()
        if operation == 'accept':
            item = read_pending(pending)
            if item['conflict']:
                raise ValueError('目标页已变化，请重新提交待审。')
            if 'label' in item['steps']:
                scores = runs()
                result = comparison(token(item), scores, latest_baselines(scores))
                if not result['allowed']:
                    raise ValueError(result['reason'])
            page = page_path(item['path'])
            original_page = page.read_text('utf-8') if page.is_file() else None
            target, reason = item['path'], item['reason'] or item['summary']
            updated_page = candidate(item, f'- {day} {reason}')
            action = '合入'
        else:
            try:
                target = read_pending(pending)['path']
            except ValueError:
                target = '_pending/' + pending.stem
            reason = form.get('reason', '')
            if not isinstance(reason, str):
                raise ValueError('驳回理由必须是文本。')
            reason = ' '.join(reason.splitlines()).strip() or '驳回待审'
            action = '驳回'
        header = original_log or LOG_HEADER
        new_log = header.rstrip() + f'\n{day} | {action} | {target} | {reason}\n'
        page_written, log_written = False, False
        try:
            if page is not None:
                atomic_file(page, text=updated_page)
                page_written = True
                wiki.pages.cache_clear()
                wiki.pages()
            atomic_file(path, text=new_log)
            log_written = True
            pending.unlink()
        except (Exception, SystemExit):
            if log_written:
                if original_log:
                    atomic_file(path, text=original_log)
                else:
                    path.unlink()
            if page_written:
                if original_page is None:
                    page.unlink()
                else:
                    atomic_file(page, text=original_page)
            raise
        return {'path': target}


def command(operation, form):
    from .evaluation import plan

    if not isinstance(form, dict):
        raise ValueError('知识库参数必须是对象。')
    if operation == 'syncDefaults':
        queue_defaults()
        return {}
    if operation == 'snapshot':
        return snapshot()
    if operation == 'counts':
        # 缺库时仍允许总览用于新工作区。
        if not wiki.WIKI.is_dir():
            return {'pages': 0, 'pending': 0}
        with locked(read_only=True):
            return counts()
    if operation == 'submit':
        return submit(form)
    if operation in ('accept', 'reject'):
        return resolve(operation, form)
    if operation == 'evalPlan':
        return plan(form.get('id'))
    raise ValueError('未知的知识库操作。')
