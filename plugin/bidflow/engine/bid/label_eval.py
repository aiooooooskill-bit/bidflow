"""用本地模型按全文共享前缀跑标注，与评测集对比打分。

用法：
  python -m bid.label_eval <项目> [--pending <待审文件前缀>] [--conc 4] [--save 名称]
待审只应用到临时知识库副本；评测不修改项目状态。
"""
import argparse
import concurrent.futures as cf
import json
import re
import shutil
import tempfile
import time
import urllib.request
from pathlib import Path

from bid import engine, evaluation, project, steps, wiki, wiki_review
from bid.library import atomic_file


def evaluate(args):
    source = project.Project(args.project)

    def post(messages, max_tokens):
        body = json.dumps({'model': args.model, 'messages': messages, 'max_tokens': max_tokens,
                           'temperature': args.temperature}).encode()
        req = urllib.request.Request(args.url, body, {'content-type': 'application/json'})
        with urllib.request.urlopen(req, timeout=3600) as response:
            return json.load(response)

    def run(task):
        response = post([{'role': 'user', 'content': prefix}, {'role': 'user', 'content': task['doc']}], 32768)
        return steps.label_check(source, task, response['choices'][0]['message'].get('content') or '')

    old_wiki = wiki.WIKI
    pending_revision = None
    with tempfile.TemporaryDirectory(prefix='bidflow-eval-') as directory:
        copy = Path(directory) / 'wiki'
        with wiki_review.locked(read_only=True):
            wiki_revision = wiki_review.revision()
            items = []
            for name in args.pending:
                wiki_review.component(name)
                matches = [p for p in wiki.pending_dir().glob('*.md')
                           if p.stem.startswith(name) and p.is_file() and not p.is_symlink()]
                matches = [p for p in matches if p.stem == name] or matches
                if len(matches) != 1:
                    raise ValueError(f'找不到唯一待审条目：{name}')
                items.append(wiki_review.read_pending(matches[0]))
            if len(items) == 1:
                pending_revision = wiki_review.token(items[0])
            shutil.copytree(old_wiki, copy, ignore=shutil.ignore_patterns('_pending'))
        wiki.WIKI = copy
        try:
            for item in items:
                page = wiki_review.page_path(item['path'])
                atomic_file(page, text=wiki_review.candidate(item))
            wiki.pages.cache_clear()
            with engine._project_lock(source, read_only=True):
                prefix = steps.full_text(source)
                tasks = steps.label_tasks(source)
        finally:
            wiki.WIKI = old_wiki
            wiki.pages.cache_clear()

    t0 = time.time()
    post([{'role': 'user', 'content': prefix}], 1)
    with cf.ThreadPoolExecutor(args.conc) as pool:
        results = list(pool.map(run, tasks))
    pred = {key: set(value['types']) for got, _ in results for key, value in got.items()}
    gold_doc = json.loads((evaluation.EVAL / 'label' / f'{args.project}.json').read_text('utf-8'))
    gold = {key: set(value) for key, value in gold_doc['labels'].items()}
    units = [unit for unit in gold if unit in pred]
    if not units:
        raise ValueError('没有可与评测集对比的标注。')
    score = {
        'project': args.project, 'temperature': args.temperature, 'set': gold_doc['set'], 'pending': args.pending,
        'wiki_revision': wiki_revision,
        'wall_s': round(time.time() - t0), 'missing': sum(len(missing) for _, missing in results), 'units': len(units),
        'exact': round(sum(pred[u] == gold[u] for u in units) / len(units), 3),
        'has_requirement': round(sum((pred[u] == {'无'}) == (gold[u] == {'无'}) for u in units) / len(units), 3),
    }
    if pending_revision:
        score['pending_revision'] = pending_revision
    for kind in ('废标', '资格', '评分', '格式', '商务技术', '递交'):
        expected = {u for u in units if kind in gold[u]}
        actual = {u for u in units if kind in pred[u]}
        matched = len(expected & actual)
        score[kind] = {'recall': round(matched / len(expected), 3) if expected else None,
                       'precision': round(matched / len(actual), 3) if actual else None, 'gold': len(expected)}
    decided = gold_doc.get('decided_units') or []
    if decided:
        score['decided_exact'] = f'{sum(pred.get(u) == gold[u] for u in decided)}/{len(decided)}'
    if args.save:
        path = evaluation.EVAL / 'runs' / f'{args.project}-{args.save}.json'
        atomic_file(path, text=json.dumps({'score': score, 'pred': {u: sorted(v) for u, v in pred.items()}},
                                          ensure_ascii=False))
    return score


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('project')
    parser.add_argument('--pending', action='append', default=[])
    parser.add_argument('--conc', type=int, default=4)
    parser.add_argument('--save', default='')
    parser.add_argument('--temperature', type=float, default=0.0)
    parser.add_argument('--url', default='http://127.0.0.1:8000/v1/chat/completions')
    parser.add_argument('--model', default='ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF:IQ3_XXS')
    args = parser.parse_args()
    if args.save and not re.fullmatch(r'[\w.-]{1,120}', args.save):
        parser.error('评测标签格式无效。')
    try:
        score = evaluate(args)
    except (OSError, ValueError) as error:
        raise SystemExit(str(error)) from None
    print(json.dumps(score, ensure_ascii=False))


if __name__ == '__main__':
    main()
