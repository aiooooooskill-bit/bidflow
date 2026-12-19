"""使用本地模型接口调度子任务。"""
from __future__ import annotations

import json
import time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from functools import partial
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from . import engine
from .flow import DEPENDENCIES, REVIEW_STEPS
from .project import Project

DEFAULT_URL = 'http://127.0.0.1:8000/v1/chat/completions'
DEFAULT_MODEL = 'ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF:IQ3_XXS'


def _request(url, model, temperature, parts, max_tokens):
    body = {'model': model, 'temperature': temperature, 'max_tokens': max_tokens,
            'messages': [{'role': 'user', 'content': text} for text in parts]}
    req = Request(url, json.dumps(body, ensure_ascii=False).encode('utf-8'),
                  {'Content-Type': 'application/json'}, method='POST')
    start = time.monotonic()
    for attempt in (1, 2):
        try:
            with urlopen(req, timeout=engine.STALE / 3) as response:
                data = json.load(response)
            break
        except HTTPError as e:
            if attempt == 2 or (e.code != 429 and e.code < 500):
                raise ValueError(f'模型请求失败（HTTP {e.code}）') from e
        except (URLError, TimeoutError, ConnectionError) as e:
            if attempt == 2:
                raise ValueError(f'无法连接模型接口（{e}）') from e
        except (ValueError, UnicodeError) as e:
            raise ValueError('模型接口返回了无效的 JSON') from e
        time.sleep(1)
    if max_tokens == 1:
        return '', time.monotonic() - start
    try:
        answer = data['choices'][0]['message']['content']
    except (KeyError, IndexError, TypeError) as e:
        raise ValueError('模型接口返回缺少回答内容') from e
    if answer is not None and not isinstance(answer, str):
        raise ValueError('模型接口回答内容应为文本')
    return answer or '', time.monotonic() - start


def _required(until):
    if until is None:
        return set(DEPENDENCIES)
    if until not in DEPENDENCIES:
        raise ValueError(f'未知步骤：{until}')
    required = {until}
    for dep in DEPENDENCIES[until]:
        required.update(_required(dep))
    if until == 'views':
        required.add('focus')
    return required


def run(name, *, until=None, conc=4, url=DEFAULT_URL, model=DEFAULT_MODEL, temperature=0):
    if conc < 1:
        raise ValueError('并发数至少为 1')
    isolated = until if until in engine.ISOLATED_STEPS else None
    if isolated == 'check':
        from .written_pages import command
        command(name, 'start-check', {})
    allowed = {isolated} if isolated else _required(until)
    if until == 'assemble':
        allowed.update(REVIEW_STEPS)
    pr = Project(name)
    with engine._project_lock(pr):
        since = len(pr.events())
    if not isolated:
        engine.project_meta(name, {'run_intent': 'running'})
    request = partial(_request, url, model, temperature)
    inflight = {}
    warmed = None
    errors = []
    with ThreadPoolExecutor(max_workers=conc) as pool:
        while True:
            free = conc - len(inflight)
            if free and not errors:
                batch = engine.lease(name, free, allowed=allowed, isolated=isolated)
                tasks = batch['tasks']
                shared = next((t['prefix_hash'] for t in tasks if t['prefix_hash']), None)
                if shared:
                    pref = engine.prefix(name)
                    try:
                        if pref['hash'] != shared:
                            raise ValueError('全文前缀已变化，请重新运行')
                        if shared != warmed:
                            _, seconds = request([pref['text']], 1)
                            warmed = shared
                            print(f'全文前缀预热完成（{seconds:.1f} 秒）', flush=True)
                    except ValueError as e:
                        errors.append(f'全文前缀预热失败（{e}）')
                        tasks = []
                for task in tasks:
                    parts = [pref['text'], task['prompt']] if task['prefix_hash'] else [task['prompt']]
                    future = pool.submit(request, parts, task['max_tokens'])
                    inflight[future] = task['key']
            if not inflight:
                if errors:
                    raise ValueError('；'.join(errors))
                if isolated:
                    if batch['isolated_done']:
                        break
                    if not batch['leased']:
                        raise ValueError('没有待运行的子任务。')
                    time.sleep(1)
                    continue
                info = engine.status_json(name)
                if info['gate'] or info['meta']['run_intent'] == 'paused':
                    break
                if info['done'] or all(s['status'] == 'done' for s in info['steps'] if s['name'] in allowed):
                    break
                if not any(s['tasks']['leased'] for s in info['steps'] if s['name'] in allowed):
                    raise ValueError('所需步骤尚未完成，当前没有可执行的子任务')
                time.sleep(1)
                continue
            finished, _ = wait(inflight, return_when=FIRST_COMPLETED)
            for future in finished:
                key = inflight.pop(future)
                try:
                    answer, seconds = future.result()
                except ValueError as e:
                    engine.release(name, key)
                    errors.append(f'{key}（{e}）')
                    continue
                result = engine.submit(name, key, text=answer, seconds=seconds)
                if result['ok']:
                    msg = '完成'
                elif result['retry_key']:
                    msg = f'缺漏 {len(result["missing"])} 项，待补问 {result["retry_key"]}'
                else:
                    msg = f'缺漏 {len(result["missing"])} 项，已达到补问上限'
                print(f'{key} {msg}（{seconds:.1f} 秒）', flush=True)
    print(engine.report(name, since=since))
