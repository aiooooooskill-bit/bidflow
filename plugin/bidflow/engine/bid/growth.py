"""训练样本、项目用途与导出。"""
import json
import os
import re
from collections import Counter, defaultdict
from contextlib import ExitStack
from datetime import date
from functools import cached_property
from pathlib import Path
from tempfile import NamedTemporaryFile

from . import engine, evaluation, interpret, outline, project, wiki_review
from .library import atomic_file
from .project import Project

ACTIONS = {
    'rename-outline-chapter': ('outline', '改目录：重命名章节'),
    'add-outline-chapter': ('outline', '改目录：新增章节'),
    'delete-outline-chapter': ('outline', '改目录：删除章节'),
    'order-outline-chapters': ('outline', '改目录：调整顺序'),
    'move-outline-entries': ('assign', '改目录：移动条目'),
    'review-unassigned': ('assign', '改目录：处理没有去向的条目'),
    'confirm-outline': ('assign', '改目录：确认条目去向'),
    'adjust-outline': ('outline', '改目录：按意见调整'),
    'undo-outline': ('outline', '改目录：恢复目录'),
}
WRITE_ACTIONS = {'fill': 'holes', 'annotate': 'write'}
LEGACY_CHAPTER = re.compile(r'^# (?:本章原文（第\d+章[^\n]*|第\d+章 [^\n]*原文)\n.*?(?=^# )', re.M | re.S)
INTERNAL_UNIT = re.compile(r'\bU\d{4,}\b')


def json_text(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def read_rows(path):
    if not path.is_file():
        return []
    rows = []
    for line in path.read_bytes().split(b'\n')[:-1]:
        if not line.strip():
            continue
        try:
            value = json.loads(line)
            if isinstance(value, dict):
                rows.append(value)
        except ValueError:
            continue
    return rows


def project_names():
    root = project.PROJECTS
    if not root.is_dir():
        return []
    return [d.name for d in sorted(root.iterdir()) if not d.name.startswith('.') and d.is_dir() and not d.is_symlink()
            and (d.joinpath('state.json').is_file() or d.joinpath('source').is_dir())]


class ProjectSamples:
    def __init__(self, pr):
        self.pr = pr
        self.meta = pr.meta()
        self.state = engine._read_state(pr)
        self.passed = engine.passed_tasks(pr, self.state)
        self.human = read_rows(pr.p('samples', 'human.jsonl'))

    @cached_property
    def prefix(self):
        return engine.full_text(self.pr) if self.pr.p('parse', 'units.jsonl').is_file() and self.pr.chapters() else None

    @cached_property
    def chapters(self):
        return {c['no']: c['title'] for c in self.pr.chapters() or []}

    @cached_property
    def final_outline(self):
        return self.pr.read_json('out', 'outline.json', default={})

    @cached_property
    def titles(self):
        return {key: chapter['title'] for key, chapter in outline.chapters(self.final_outline).items()}

    @cached_property
    def section_titles(self):
        return {section.get('id', f'{cid}S{i:02d}'): section['title']
                for cid, sections in self.pr.read_json('out', 'sections.json', default={}).items()
                if isinstance(sections, list) for i, section in enumerate(sections, 1) if 'title' in section}

    @cached_property
    def units(self):
        return self.pr.unit_map() if self.pr.p('parse', 'units.jsonl').is_file() else {}

    @cached_property
    def final_labels(self):
        return self.pr.read_json('out', 'labels.json', default={})

    @cached_property
    def final_facts(self):
        return self.pr.read_json('out', 'facts.json', default={})

    def public(self, row):
        return {k: v for k, v in row.items() if k in ('id', 'step', 'step_title', 'title', 'source', 'task',
                                                      'project', 'short_name')}

    def row(self, key, step, title, source, task):
        return {'id': key, 'project': self.pr.name, 'short_name': self.meta['short_name'], 'step': step,
                'step_title': wiki_review.TITLES.get(step, '人工修改'), 'title': INTERNAL_UNIT.sub('', title),
                'source': source, 'task': task}

    def task_data(self, step, tid):
        return self.state['steps'][step]['tasks'].get(tid, {})

    def task_title(self, step, tid):
        task = self.task_data(step, tid)
        task_id = re.sub(r'-r\d+$', '', tid)
        chapter = task.get('chapter')
        source = re.fullmatch(r'c(\d+)-[bl](\d+)', task_id)
        if source:
            chapter = chapter if chapter is not None else int(source[1])
            return f'第 {chapter} 章 第 {int(source[2])} 批'
        if isinstance(chapter, int):
            return f'第 {chapter} 章 {self.chapters.get(chapter, "")}'.rstrip()
        target = re.fullmatch(r'V\d+C(\d+)(?:S\d+)?', chapter or task_id)
        if target:
            name = self.section_titles.get(target[0]) or self.titles.get(target[0], '')
            return f'第 {int(target[1])} 章 {name}'.rstrip()
        batch = re.fullmatch(r'(?:a|s|p|fb)(\d+)', task_id)
        batch_name = f'第 {int(batch[1])} 批' if batch else ''
        if step == 'assign':
            entries = self.prompt_section(step, tid, '需要归章的条目|上一轮没有归章的条目')
            refs = re.findall(r'^R\d{3,} [^\n]*?[（(]((?:U\d{4,},)*U\d{4,})[）)]$', entries, re.M)
            # 同一批可以跨章，从原题的条目引用定位来源章节。
            chapters = sorted({chapter for uid in INTERNAL_UNIT.findall(','.join(refs))
                               if (chapter := self.units.get(uid, {}).get('chapter')) in self.chapters})
            if chapters:
                return ' '.join(filter(None, (f'第 {"、".join(map(str, chapters))} 章', batch_name)))
        if step in ('sections', 'pick'):
            items = task.get('items', [])
            if not items:
                questions = self.prompt_section(step, tid, '需要分节的章|需要选资料的节|上一轮没有(?:分节|选用)')
                items = re.findall(r'^(V\d+C\d+(?:S\d+)?)\s+[^|\n]', questions, re.M)
            title = '、'.join(dict.fromkeys(name for item in items
                              if (name := self.titles.get(item.split('S')[0]) or self.section_titles.get(item))))
            if title:
                return title
        return batch_name or wiki_review.TITLES[step]

    def prompt_section(self, step, tid, headings):
        prompt = self.prompt_path(step, tid).read_text('utf-8')
        section = re.search(rf'^# (?:{headings})[^\n]*\n(.*?)(?=^# |\Z)', prompt, re.M | re.S)
        return section[1] if section else ''

    def prompt_path(self, step, tid):
        prompt = engine._prompt_path(self.pr, step, tid)
        return prompt if prompt.is_file() else engine._task_paths(self.pr, step, tid)[0]

    def parts(self, row):
        if 'human' in row:
            entry = row['human']
            question = f'{row["title"]}\n\n对象：{json_text(entry.get("object"))}\n修改前：{json_text(entry.get("old"))}'
            answer = entry.get('new')
            return question, answer if isinstance(answer, str) else json_text(answer), self.prefix
        step, task = row['step'], row['task']
        path = self.prompt_path(step, task)
        question = path.read_text('utf-8')
        prefix = self.prefix if step in engine.SHARED else None
        if prefix and not path.name.endswith('.prompt.md'):
            if question.startswith(prefix + '\n\n'):
                question = question[len(prefix) + 2:]
            else:
                match = re.search(r'(?:^|-)c(\d+)-[bl]\d+(?:-|$)', task)
                if match and int(match[1]) in self.chapters:
                    notice = f'本章原文见上方全文第 {int(match[1])} 章。\n\n'
                    question = LEGACY_CHAPTER.sub(lambda _: notice, question, count=1)
        answer = engine._task_paths(self.pr, step, task)[1].read_text('utf-8')
        replacements = row.get('replacements', {})
        if replacements:
            def replace(line):
                match = re.match(r'^\s*[-*]?\s*([^:：|]+?)\s*[:：]', line)
                return replacements.get(match[1], line) if match else line
            answer = '\n'.join(map(replace, answer.splitlines()))
        return question, answer, prefix

    def rows(self):
        ai = {}
        by_step = defaultdict(list)
        for step, tid in self.passed:
            if (not re.fullmatch(r'[\w.-]+', tid) or not self.prompt_path(step, tid).is_file()
                    or not engine._task_paths(self.pr, step, tid)[1].stat().st_size):
                continue
            row = self.row(step + '/' + tid, step, self.task_title(step, tid), 'ai', tid)
            ai[row['id']] = row
            by_step[step].append(row)
        for rows in by_step.values():
            rows.sort(key=lambda row: engine._task_paths(self.pr, row['step'], row['task'])[1].stat().st_mtime_ns,
                      reverse=True)
        standalone = []
        for index, entry in enumerate(self.human):
            action = entry.get('step', '')
            step = WRITE_ACTIONS.get(action, action)
            step, title = ACTIONS.get(action, (step, wiki_review.TITLES.get(step, '人工修改')))
            if step not in wiki_review.TITLES:
                step = 'human'
            obj = entry.get('object')
            display = obj if isinstance(obj, str) else ''
            if action == 'label' and display in self.units:
                display = ' / '.join(self.units[display].get('path', []))
            elif display:
                display = self.titles.get(display, self.section_titles.get(display, display))
            title = ' · '.join(filter(None, (title, INTERNAL_UNIT.sub('', display).strip())))
            if not self.attach(entry, by_step):
                standalone.append({**self.row(f'human/{index}', step, title, 'human', f'human-{index + 1}'), 'human': entry})
        order = {step: index for index, step in enumerate(wiki_review.TITLES)}
        return sorted([*ai.values(), *standalone], key=lambda row: order.get(row['step'], len(order)))

    def attach(self, entry, by_step):
        action, obj, changed = entry.get('step'), entry.get('object'), entry.get('new')
        if action == 'label' and isinstance(obj, str) and isinstance(changed, dict) and self.final_labels.get(obj) == changed:
            label = '/'.join(changed.get('types', []))
            note = ' '.join(changed.get('note', '').splitlines())
            if note:
                label += f'（{note}）'
            return self.replace_lines(by_step['label'], {obj: f'{obj}: {label}'}) if label else False
        if action == 'facts' and isinstance(obj, str) and isinstance(changed, dict) and self.final_facts.get(obj) == changed:
            value = changed.get('value', '')
            if not value or '\n' in value or '|' in value:
                return False
            refs = ','.join(changed.get('refs', []))
            answer = f'{obj}：{value}' + (f' | {refs}' if refs else '')
            return self.replace_lines(by_step['facts'], {obj: answer})
        if (action == 'move-outline-entries' and isinstance(obj, list) and obj and isinstance(changed, str)
                and (changed == 'skipped' or changed in self.titles)):
            placed = (outline._buckets(self.final_outline)['skipped'] if changed == 'skipped'
                      else set(outline.chapters(self.final_outline)[changed]['entries']))
            if not set(obj) <= placed:
                return False
            target = '不响应' if changed == 'skipped' else changed
            return self.replace_lines(by_step['assign'], {key: f'{key}: {target}' for key in obj},
                                      chapter=changed if changed in self.titles else None)
        return False

    def replace_lines(self, rows, replacements, *, chapter=None):
        taken = {}
        for row in rows:
            step, task = row['step'], row['task']
            if chapter:
                prompt = self.prompt_path(step, task).read_text('utf-8')
                # 只有题目里同编号同章名才能用新的去向替换答案。
                if not re.search(r'\b' + re.escape(chapter) + r'\b[^\n]*' + re.escape(self.titles[chapter]), prompt):
                    continue
            items = self.task_data(step, task).get('items')
            unmatched = replacements.keys() - taken.keys()
            if items is not None:
                unmatched &= set(items)
            if not unmatched:
                continue
            answer = engine._task_paths(self.pr, step, task)[1].read_text('utf-8')
            for key in unmatched:
                if re.search(r'^\s*[-*]?\s*' + re.escape(key) + r'\s*[:：]', answer, re.M):
                    taken[key] = row
            if len(taken) == len(replacements):
                for key, row in taken.items():
                    row.setdefault('replacements', {})[key] = replacements[key]
                    row['source'] = 'human'
                return True
        return False


def project_growth(pr, step=None):
    with engine._project_lock(pr, read_only=True):
        samples = ProjectSamples(pr)
        rows = samples.rows()
        human = interpret.human_samples(pr)
        result = {'samples': len(samples.passed) + human, 'training_samples': len(rows),
                  'human': human, 'by_step': dict(Counter(row['step'] for row in rows))}
        if step:
            result['rows'] = [samples.public(row) for row in rows if step == 'all' or row['step'] == step]
        return result


def cohort():
    for name in project_names():
        pr = Project(name)
        yield pr, evaluation.project_dataset(pr)


def snapshot():
    projects, by_step = [], Counter()
    human, corrected = 0, 0
    for pr, dataset in cohort():
        meta = pr.meta()
        count = 0
        human += interpret.human_samples(pr)
        if dataset == 'tune':
            with engine._project_lock(pr, read_only=True):
                rows = ProjectSamples(pr).rows()
            count = len(rows)
            by_step.update(row['step'] for row in rows)
            corrected += sum(row['source'] == 'human' for row in rows)
        projects.append({'name': pr.name, 'short_name': meta['short_name'], 'archived': meta['archived'],
                         'dataset': dataset, 'samples': count})
    with wiki_review.locked(read_only=True):
        knowledge = {**wiki_review.counts(), 'items': wiki_review.pending_items(), 'steps': wiki_review.step_options()}
    gold = evaluation.gold_sets()
    eval_sets = [{'project': name, 'dataset': dataset} for dataset in evaluation.SETS
                 for name, registered in gold.items() if registered == dataset]
    return {'projects': projects, 'samples': sum(by_step.values()), 'human': human, 'corrected': corrected,
            'steps': [{'step': step, 'title': wiki_review.TITLES.get(step, '人工修改'), 'count': count}
                      for step, count in sorted(by_step.items(), key=lambda item: (-item[1], item[0]))],
            'wiki': knowledge, 'eval': evaluation.summary(), 'eval_sets': eval_sets}


def save_datasets(form):
    projects = form.get('projects')
    if not isinstance(projects, dict) or any(value not in ('tune', 'validation', 'unused') for value in projects.values()):
        raise ValueError('评测集项目用途无效。')
    targets = [Project(name) for name in sorted(projects)]
    with ExitStack() as stack:
        for pr in targets:
            stack.enter_context(engine._project_lock(pr))
        written = []
        try:
            for pr in targets:
                path = pr.p('meta.json')
                original = path.read_text('utf-8') if path.is_file() else None
                pr.write_json({**pr.meta(), 'dataset': projects[pr.name]}, 'meta.json')
                written.append((path, original))
        except OSError:
            for path, original in reversed(written):
                if original is None:
                    path.unlink()
                else:
                    atomic_file(path, text=original)
            raise
    return {'count': len(projects)}


def export(output):
    if output is None:
        raise ValueError('缺少导出位置。')
    output.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with NamedTemporaryFile(mode='w', encoding='utf-8', dir=output.parent, delete=False) as stream:
        path = Path(stream.name)
        try:
            for pr, _ in cohort():
                with engine._project_lock(pr, read_only=True):
                    if evaluation.project_dataset(pr) != 'tune':
                        continue
                    samples = ProjectSamples(pr)
                    for row in samples.rows():
                        question, answer, prefix = samples.parts(row)
                        user = [{'role': 'user', 'content': text} for text in (prefix, question) if text]
                        meta = {key: row[key] for key in ('project', 'step', 'task', 'source')}
                        stream.write(json_text({'messages': [*user, {'role': 'assistant', 'content': answer}],
                                                'meta': meta}) + '\n')
                        count += 1
            stream.close()
            os.replace(path, output)
        finally:
            path.unlink(missing_ok=True)
    return {'count': count, 'file': f'bidflow-训练数据-{date.today().isoformat()}.jsonl'}


def command(operation, form, output):
    if not isinstance(form, dict):
        raise ValueError('成长页面参数必须是对象。')
    if operation == 'snapshot':
        return snapshot()
    if operation == 'counts':
        return {**wiki_review.command('counts', {}), 'samples': sum(
            project_growth(pr)['training_samples'] for pr, dataset in cohort() if dataset == 'tune')}
    if operation == 'saveDatasets':
        return save_datasets(form)
    if operation == 'rows':
        steps = form.get('steps')
        if not isinstance(steps, list) or not steps or any(step not in (*wiki_review.TITLES, 'human') for step in steps):
            raise ValueError('样本步骤无效。')
        rows = []
        for pr, dataset in cohort():
            if dataset == 'tune':
                rows.extend(row for row in project_growth(pr, 'all')['rows'] if row['step'] in steps)
        return rows
    if operation == 'preview':
        pr = Project(form.get('project', ''))
        with engine._project_lock(pr, read_only=True):
            if evaluation.project_dataset(pr) != 'tune':
                raise ValueError('该项目未设为调优。')
            samples = ProjectSamples(pr)
            row = next((row for row in samples.rows() if row['id'] == form.get('id')), None)
            part = form.get('part')
            if row is None or part not in ('question', 'answer'):
                raise ValueError('找不到要预览的样本。')
            question, answer, _ = samples.parts(row)
        # 同一题与答案共用位置编号，导出保留模型核对所需的内部引用。
        refs = dict.fromkeys(INTERNAL_UNIT.findall(question + '\n' + answer))
        positions = {ref: f'位置{index}' for index, ref in enumerate(refs, 1)}
        return {'content': INTERNAL_UNIT.sub(lambda match: positions[match[0]], question if part == 'question' else answer)}
    if operation == 'export':
        return export(output)
    raise ValueError('未知的一同成长操作。')
