"""逐段标注评测集、历史结果与待审采纳条件。"""
import json
import math
import os
import re
from datetime import date, datetime
from pathlib import Path

from . import project

EVAL = Path(os.environ.get('BIDFLOW_EVAL') or project.DATA_ROOT / 'eval').resolve()
SETS = {'tune': '调优集', 'validation': '验证集'}
METRICS = ('废标', '资格', '评分')
BATCH = re.compile(r'p37-([0-9a-f]{32})-([123])$')


def gold_sets():
    result = {}
    for path in sorted((EVAL / 'label').glob('*.json')):
        if path.is_symlink() or not path.is_file():
            continue
        try:
            saved = json.loads(path.read_text('utf-8'))
            dataset = next((key for key, label in SETS.items() if saved.get('set') == label), None)
            if dataset and saved.get('project', path.stem) == path.stem and isinstance(saved.get('labels'), dict):
                result[path.stem] = dataset
        except (ValueError, AttributeError):
            continue
    return result


def project_dataset(pr):
    saved = pr.read_json('meta.json', default={}).get('dataset')
    return saved if saved in ('tune', 'validation', 'unused') else gold_sets().get(pr.name, 'unused')


def ratio(value):
    return type(value) in (int, float) and math.isfinite(value) and 0 <= value <= 1


def runs():
    rows = []
    for path in (EVAL / 'runs').glob('*.json'):
        if path.is_symlink() or not path.is_file():
            continue
        try:
            stamp = path.stat().st_mtime_ns
            score = json.loads(path.read_text('utf-8'))['score']
            name = score['project']
            dataset = next((key for key, label in SETS.items() if score.get('set') == label), None)
            pending = score.get('pending', [])
            if not dataset or not isinstance(pending, list) or not ratio(score['exact']) or not path.stem.startswith(name + '-'):
                continue
            metrics = {key: {field: entry[field] if ratio(entry.get(field)) else None
                             for field in ('recall', 'precision')}
                       for key in METRICS if isinstance(entry := score.get(key), dict)}
            rows.append((stamp, {'file': path.name, 'label': path.stem[len(name) + 1:], 'project': name, 'dataset': dataset,
                         'date': datetime.fromtimestamp(stamp / 1_000_000_000).date().isoformat(), 'pending': pending,
                         'exact': score['exact'], 'metrics': metrics, 'revision': score.get('pending_revision')}))
        except (OSError, ValueError, TypeError, AttributeError, KeyError):
            continue
    return [row for _, row in sorted(rows, key=lambda entry: (entry[0], entry[1]['file']), reverse=True)]


def latest(rows, dataset):
    return next((r for r in rows if r['dataset'] == dataset), None)


def latest_baselines(scores):
    gold = gold_sets()
    return {dataset: latest([r for r in scores if not r['pending'] and gold.get(r['project']) == dataset], dataset)
            for dataset in SETS}


def comparison(revision, scores, baselines):
    result = {'allowed': False, 'status': 'required', 'reason': '采纳前需完成两次调优评测和一次验证评测。'}
    if not all(baselines.values()):
        return {**result, 'status': 'no-baseline', 'reason': '缺少基线，请先用当前知识库运行评测。'}
    batches = {}
    for row in scores:
        match = BATCH.fullmatch(row['label'])
        if not match or not row['pending'] or row['revision'] != revision:
            continue
        batch, slot = match[1], int(match[2])
        dataset = 'validation' if slot == 3 else 'tune'
        if row['dataset'] == dataset and row['project'] == baselines[dataset]['project']:
            batches.setdefault(batch, {})[slot] = row
    completed = next((batch for batch in batches.values() if len(batch) == 3), None)
    if completed is None:
        return result
    checks = [
        {'run': run, 'baseline': baselines[run['dataset']]}
        for run in (completed[1], completed[2], completed[3])
    ]
    worse = all(check['run']['exact'] < check['baseline']['exact'] for check in checks[:2])
    return {'allowed': not worse, 'status': 'blocked' if worse else 'passed', 'checks': checks,
            'reason': '两次调优评测的一致率均低于基线，暂不能采纳。' if worse else ''}


def summary():
    scores = runs()
    return {key: latest(scores, key) for key in SETS}


def plan(pending=None):
    from . import wiki_review

    with wiki_review.locked(read_only=True):
        gold = gold_sets()
        scores = runs()
        baselines = latest_baselines(scores)
        selected = {dataset: (baselines[dataset] or {}).get('project')
                    or next((name for name, key in gold.items() if key == dataset), None) for dataset in SETS}
        row = None
        if pending is not None:
            row = wiki_review.read_pending(wiki_review.pending_path(pending))
            if 'label' not in row['steps'] or row['conflict']:
                raise ValueError('这条待审无法进行逐段标注评测。')
            if not all(baselines.values()):
                raise ValueError('缺少基线，请先用当前知识库运行评测。')
        if not all(selected.values()):
            raise ValueError('缺少逐段标注的调优集或验证集。')
        order = ('tune', 'tune', 'validation') if row else ('tune', 'validation')
        return {'runs': [{'project': selected[key], 'dataset': key} for key in order],
                'revision': wiki_review.token(row) if row else wiki_review.revision()}
