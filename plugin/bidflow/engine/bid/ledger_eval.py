"""离线检查标注到台账的类型漂移，或以金标为输入单独评测台账整理。"""
import argparse
import concurrent.futures as cf
import http.client
import json
import os
import re
import shutil
import tempfile
import time
from collections import defaultdict
from pathlib import Path
from unittest.mock import patch

from bid.evaluation import EVAL
from bid import project, steps, wiki_review
from bid.library import write_json

KINDS = ('废标', '资格', '评分', '格式', '递交', '商务技术')
MODEL = 'ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF:IQ3_XXS'


def read_json(path):
    return json.loads(path.read_text('utf-8'))


def gold_labels(name):
    if Path(name).name != name:
        raise ValueError('金标项目名必须是单个目录名。')
    return read_json(EVAL / 'label' / f'{name}.json')['labels']


def metrics(expected, actual):
    matched = len(expected & actual)
    return {'matched': matched, 'gold': len(expected), 'predicted': len(actual),
            'recall': round(matched / len(expected), 3) if expected else None,
            'precision': round(matched / len(actual), 3) if actual else None}


def compare(labels, entries, gold=None):
    """按单元合并全部引用。漂移看两侧并集，金标计分包括没有任何引用的单元。"""
    refs = defaultdict(list)
    for entry in entries:
        for uid in entry['refs']:
            refs[uid].append(entry)
    ledger = {uid: sorted({t for e in rows for t in e['types']}) for uid, rows in refs.items()}
    stats = {}
    changed = set()
    for kind in KINDS:
        before = {u for u, types in labels.items() if kind in types}
        after = {u for u, types in ledger.items() if kind in types}
        changed.update(before ^ after)
        row = {'labels': len(before), 'ledger': len(after), 'same': len(before & after),
               'lost': len(before - after), 'added': len(after - before)}
        if gold is not None:
            expected = {u for u, types in gold.items() if kind in types}
            row['label_score'] = metrics(expected, before & gold.keys())
            row['ledger_score'] = metrics(expected, after & gold.keys())
        stats[kind] = row
    diffs = [{'unit': u, 'labels': labels.get(u, []), 'ledger': ledger.get(u, []), 'entries': refs[u]}
             for u in sorted(changed)]
    return stats, diffs


def ratios(score):
    return [f"{score['matched']}/{score[key]}" if score[key] else '—' for key in ('gold', 'predicted')]


def offline(directory, gold):
    labels = {u: row['types'] for u, row in read_json(directory / 'labels.json').items()}
    stats, diffs = compare(labels, read_json(directory / 'ledger.json'), gold_labels(gold) if gold else None)
    header = ['类型', '标注', '台账', '共有', '仅标注', '仅台账']
    if gold:
        header += ['标注召回', '标注精确', '台账召回', '台账精确']
    print(*header, sep='\t')
    for kind, row in stats.items():
        scores = ratios(row['label_score']) + ratios(row['ledger_score']) if gold else []
        print(kind, row['labels'], row['ledger'], row['same'], row['lost'], row['added'], *scores, sep='\t')
    print('单元\t标注类型\t台账类型\t引用条目')
    for diff in diffs:
        print(diff['unit'], '/'.join(diff['labels']) or '—', '/'.join(diff['ledger']) or '—',
              ','.join(e['no'] for e in diff['entries']) or '—', sep='\t')


def post(messages, max_tokens):
    body = json.dumps({'model': MODEL, 'messages': messages, 'max_tokens': max_tokens, 'temperature': 0})
    conn = http.client.HTTPConnection('127.0.0.1', 8000, timeout=3600)
    try:
        conn.request('POST', '/v1/chat/completions', body, {'Content-Type': 'application/json'})
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError(f'本地 Qwen 返回 HTTP {response.status}：{response.read().decode()}')
        return json.load(response)['choices'][0]['message']['content']
    finally:
        conn.close()


def run_ledger(pr, conc):
    prefix = {'role': 'user', 'content': steps.full_text(pr)}
    tasks = steps.ledger_tasks(pr)

    def ask(task):
        text = post([prefix, {'role': 'user', 'content': task['doc']}], 32768)
        return steps.ledger_check(pr, task, text)

    def run(task):
        entries, missing = ask(task)
        if not missing:
            return entries, 0, []
        extra, remaining = ask(steps.ledger_retry(pr, task, missing))
        return entries + extra, 1, remaining

    start = time.monotonic()
    post([prefix], 1)
    with cf.ThreadPoolExecutor(conc) as pool:
        results = list(pool.map(run, tasks))
    info = {'wall_s': round(time.monotonic() - start, 1), 'tasks': len(tasks),
            'retries': sum(count for _, count, _ in results),
            'missing': [u for _, _, remaining in results for u in remaining]}
    return [entry for rows, _, _ in results for entry in rows], info


def online(name, tag, conc):
    source = project.Project(name)
    gold = gold_labels(name)
    output = EVAL / 'ledger-runs'
    if output.is_symlink():
        raise ValueError('台账结果目录不能是符号链接。')
    with tempfile.TemporaryDirectory(prefix='bidflow-ledger-') as tmp:
        projects = Path(tmp) / 'projects'
        shutil.copytree(source.dir, projects / name)
        with patch.dict(os.environ, BIDFLOW_PROJECTS=str(projects)), patch.object(project, 'PROJECTS', projects):
            pr = project.Project(name)
            units = pr.unit_map()
            if units.keys() != gold.keys():
                raise ValueError('项目单元与金标单元不一致。')
            pr.write_json({u: {'types': types, 'note': ''} for u, types in gold.items()}, 'out', 'labels.json')
            revision = wiki_review.revision()
            entries, info = run_ledger(pr, conc)

    stats, diffs = compare(gold, entries, gold)
    score = {kind: row['ledger_score'] for kind, row in stats.items()}
    for diff in diffs:
        diff['gold'] = diff.pop('labels')
        diff['text'] = units[diff['unit']]['text'][:60]
    path = output / f'{name}-{tag}.json'
    write_json(path, {'project': name, 'model': MODEL, 'temperature': 0, 'conc': conc,
                      'wiki_revision': revision, **info, 'score': score, 'diffs': diffs})
    print(path, json.dumps(info, ensure_ascii=False))
    print('类型\t台账召回\t台账精确')
    for kind, row in score.items():
        print(kind, *ratios(row), sep='\t')
    print('单元\t金标类型\t台账类型\t条目摘要\t原文前60字')
    for diff in diffs:
        print(diff['unit'], '/'.join(diff['gold']), '/'.join(diff['ledger']) or '—',
              '；'.join(e['summary'] for e in diff['entries']) or '—', diff['text'], sep='\t')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('project', nargs='?', help='在线评测的项目名')
    mode.add_argument('--offline', type=Path, metavar='DIR', help='已有 labels.json 和 ledger.json 的目录')
    parser.add_argument('--gold', help='离线对照的金标项目名')
    parser.add_argument('--save', help='在线结果标签')
    parser.add_argument('--conc', type=int, help='在线并发数，默认 4')
    args = parser.parse_args()
    if args.offline:
        if args.save is not None or args.conc is not None:
            parser.error('离线模式只支持 --gold。')
        offline(args.offline, args.gold)
    else:
        if args.gold is not None or not args.save or not re.fullmatch(r'[\w.-]{1,120}', args.save):
            parser.error('在线模式需要有效的 --save 标签，自动使用同名金标。')
        if args.conc is not None and args.conc < 1:
            parser.error('--conc 必须为正整数。')
        online(args.project, args.save, args.conc or 4)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, http.client.HTTPException) as error:
        raise SystemExit(str(error)) from None
