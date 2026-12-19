"""按步骤回退状态，保留旧产出和上下游共用文件的上一个版本。"""
import shutil
import tempfile
from datetime import datetime
from pathlib import Path

from . import engine
from .flow import GATES, REVIEW_STEPS
from .project import Project
from .views import VIEWS

OUTPUTS = {
    'parse': ('parse',), 'map': ('out/roles.json',), 'label': ('out/labels.json',),
    'facts': ('out/facts.json',), 'ledger': ('out/ledger.json',),
    'focus': ('out/focus.json',),
    'views': tuple(f'out/views/{name}.md' for name, _ in VIEWS),
    'outline': ('out/outline.json', 'out/volumes.json'), 'assign': ('out/views/11-响应文件目录.md',),
    'sections': ('out/sections.json',), 'pick': ('out/picks.json', 'out/views/15-资料选用.md'),
    'write': ('out/document-edits.json', 'out/docx/章节', 'out/chapters_raw.json', 'out/chapters.json',
              'out/rejected-original-cells.json', 'out/docx/响应文件草稿.docx'),
    'check': ('out/check.json',),
    'holes': ('out/holes.json', 'out/original-positions.json', 'out/views/14-占位核对.md', 'out/docx/响应文件草稿.docx'),
    'review': ('out/review.json', 'out/views/12-审查结果.md'),
    'group': ('out/review-groups.json', 'out/review-actions.json'),
    'rewrite': ('out/rewritten.json', 'out/docx/响应文件草稿.docx'),
    'assemble': ('out/docx/响应文件.docx', 'out/docx/响应文件草稿.docx', 'out/docx/草稿', 'out/docx/终稿',
                 'out/docx/审查表.docx', 'out/docx/递交清单.md', 'out/docx/封套标签.docx',
                 'out/final-check.json', 'out/views/13-待补信息.md'),
}
SHARED_INPUTS = {
    'assign': ('out/outline.json',),
    'holes': ('out/chapters.json',),
    'rewrite': ('out/chapters_raw.json', 'out/chapters.json'),
    'rereview': ('out/review.json', 'out/views/12-审查结果.md'),
}


def snapshot_inputs(pr, name):
    for rel in SHARED_INPUTS.get(name, ()):
        src = pr.p(rel)
        if src.is_file():
            dest = pr.p('.step-inputs', name, rel)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dest)


def _results(st, name):
    rows = st['steps'][name]['results']
    return [rows[k] for k in sorted(rows)]


def _legacy_inputs(pr, st, name, paths, history):
    # 旧状态没有输入快照，优先由仍有效的上游结果重建。
    from . import build, compose
    if name == 'assign':
        results = _results(st, 'outline')
        if results:
            build.outline_finalize(pr, results)
        else:
            outline = history.joinpath('out/outline.json')
            import json
            value = json.loads(outline.read_text('utf-8'))
            value.pop('skipped', None)
            for vol in value['volumes']:
                vol['chapters'] = [ch for ch in vol['chapters'] if ch.get('refs') or not ch.get('entries')]
                for ch in vol['chapters']:
                    ch['entries'] = list(ch.get('refs', []))
            pr.write_json(value, 'out', 'outline.json')
    elif name in ('holes', 'rewrite'):
        raw = pr.read_json('out', 'chapters_raw.json', default={})
        for result in _results(st, 'write'):
            for cid, body in result.items():
                if len(body.strip()) >= 20 or cid not in raw:
                    raw[cid] = body
        if not raw and st['steps']['write']['status'] == 'done' and not _results(st, 'write'):
            raise ValueError('旧项目缺少写作原稿，请从分章写作这一步重跑。')
        if 'out/chapters_raw.json' in paths:
            pr.write_json(raw, 'out', 'chapters_raw.json')
        bodies = {cid: compose.expand(pr, cid, body)[0] for cid, body in raw.items()}
        if name == 'rewrite':
            from .fill_tables import replace_prose
            for cid, fields in pr.read_json('out', 'holes.json', default={}).items():
                if cid in bodies:
                    bodies[cid] = replace_prose(bodies[cid], fields)
        pr.write_json(bodies, 'out', 'chapters.json')
    else:
        results = _results(st, 'review')
        if not results:
            raise ValueError('旧项目缺少首轮审查结果，请从逐条审查这一步重跑。')
        build.review_finalize(pr, results)


def rerun(project, step, *, reselect=False):
    pr = Project(project)
    if step not in engine.STEP_BY_NAME:
        raise ValueError(f'未知步骤：{step}')
    with engine._transaction(pr) as (st, save):
        return reset_steps(pr, st, save, step, reselect=reselect)


def reset_steps(pr, st, save, step, *, reselect=False):
    """在调用方持有的项目事务内归档并回退。"""
    from .outline import active
    if reselect and (step != 'rewrite' or engine._gate(pr, st) != 6):
        raise ValueError('只能从⑥返回⑤重新选择补件。')
    if st.get(engine.EDIT_STEP, {}).get('status') == 'running':
        raise ValueError('请先完成正在进行的单章重写。')
    if active(st):
        raise ValueError('请先完成正在进行的目录调整。')
    reset = {step}
    for name in engine.STEP_BY_NAME:
        if reset.intersection(engine._dependencies(st, name)) or name == 'holes' and 'check' in reset:
            reset.add(name)
    if reset.intersection(REVIEW_STEPS):
        reset.add('assemble')
    if any(t['status'] == 'leased' for n in reset for t in st['steps'][n]['tasks'].values()):
        raise ValueError('请先停止运行并释放正在处理的子任务。')
    paths = set()
    for name in reset:
        for pattern in (*OUTPUTS.get(name, ()), f'tasks/{name}', f'answers/{name}'):
            paths.update(path.relative_to(pr.dir).as_posix() for path in pr.dir.glob(pattern))
    restore = {}
    for name, shared in SHARED_INPUTS.items():
        if name not in reset or st['steps'][name]['status'] != 'done':
            continue
        for rel in shared:
            if rel not in paths and pr.p(rel).is_file():
                restore.setdefault(name, []).append(rel)
                paths.add(rel)
    history_root = pr.p('out', '_history')
    history_root.mkdir(parents=True, exist_ok=True)
    history = Path(tempfile.mkdtemp(prefix=datetime.now().strftime('%Y%m%d-%H%M%S-'), dir=history_root))
    moved = []
    try:
        for rel in sorted(paths):
            dest = history / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            pr.p(rel).replace(dest)
            moved.append(rel)
            if rel == 'out/original-positions.json':
                # 人工指定与留空属于④补填数据，重跑时只撤销模型的建议。
                import json
                manual = {key: dict(signature=row['signature'], manual=row['manual'], verdict='资料库没有')
                          for key, row in json.loads(dest.read_text('utf-8')).items() if 'manual' in row}
                if manual:
                    pr.write_json(manual, rel)
        for name, shared in restore.items():
            if all(pr.p('.step-inputs', name, rel).is_file() for rel in shared):
                for rel in shared:
                    shutil.copy2(pr.p('.step-inputs', name, rel), pr.p(rel))
            else:
                _legacy_inputs(pr, st, name, shared, history)
        for name in reset:
            st['steps'][name] = engine._new_state()['steps'][name]
        if reset.intersection(('outline', 'assign')):
            st.pop('outline_adjustment', None)
        for number, name in GATES.items():
            if name in reset:
                st['gates'].pop(str(number), None)
        # 重选只影响本次回写，不修改项目的人工关口。
        if reset.intersection(REVIEW_STEPS):
            st.pop('review_reselect', None)
        if reselect:
            st['review_reselect'] = True
        if step == 'rewrite' and (reselect or 5 in pr.meta()['gates']):
            st['gates'].pop('5', None)
        if 'write' in reset:
            st.pop(engine.EDIT_STEP, None)
        if 'holes' in reset:
            st['review'] = False
        elif step in REVIEW_STEPS:
            st['review'] = True
        if 'review' in reset or step in REVIEW_STEPS:
            st.pop('review_bypass', None)
        st.pop('lease_cursor', None)
        save()
    except Exception:
        for rel in reversed(moved):
            (history / rel).replace(pr.p(rel))
        shutil.rmtree(history)
        raise
    pr.log('rerun', step=step, history=history.name)
    return {'steps': [name for name in engine.STEP_BY_NAME if name in reset],
            'history': history.relative_to(pr.dir).as_posix()}
