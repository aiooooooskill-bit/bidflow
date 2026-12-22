"""命令行入口：bid <命令> <项目>。"""
import argparse
import json
import math
import re
import shutil
import sys
from pathlib import Path

from . import delivery, engine, interpret, lots, organization, outline, project, runner, written_pages

HELP = '''用法：
  bid init <项目名> <招标文件.docx>
  bid lots <项目名> [JSON 参数] --json
  bid confirm-lots <项目名> <JSON 参数> --json（必填 bidder、representative，委托时传 version，可填 bidDate）
  bid next <项目名>
  bid list --json
  bid status <项目名> [--json]
  bid report <项目名>
  bid lib-import [--overwrite] <资料.docx> [...]
  bid library <操作> --json [--input <JSON 文件>]
  bid prefix <项目名> --json
  bid lease <项目名> [--max N] [--until views|interpret|outline|check|chapter-rewrite] --json
  bid submit <项目名> <任务键> --answer-file <路径> [--seconds S] --json
  bid release <项目名> <任务键> --json
  bid tasks <项目名> [--step S] --json
  bid partial <项目名> --json
  bid requeue <项目名> [--step S] --json
  bid growth <项目名> [--step <步骤>|all] --json
  bid wiki|growth-page <操作> --json [--input <JSON 文件>]
  bid gate <项目名> <1–6> (--confirm [--review] | --skip) [--json]
  bid export <项目名> --draft --json
  bid review|assemble|volumes <项目名> --json
  bid review-action|final-check|save-volumes|export-delivery <项目名> <JSON 参数> --json
  bid pause <项目名> [--json]
  bid resume <项目名> [--json]
  bid rerun <项目名> <步骤> [--reselect] [--json]
  bid source|interpret <项目名> --json
  bid search-units <项目名> '{"query":"关键词"}' --json
  bid check-interpret|correct-label|edit-facts|undo-manual|redo-interpret|assign-source <项目名> <JSON 参数> --json
  bid outline <项目名> --json
  bid rename-outline-chapter|add-outline-chapter|delete-outline-chapter|order-outline-chapters <项目名> <JSON 参数> --json
  bid move-outline-entries|review-unassigned|adjust-outline|undo-outline <项目名> <JSON 参数> --json
  bid bidders --json
  bid bidder|picks <项目名> --json
  bid choose-bidder|save-bidder-field|set-pick <项目名> <JSON 参数> --json
  bid fill|document <项目名> [<JSON 参数>] --json
  bid start-check <项目名> --json
  bid save-fill|edit-document|check-action|chapter-rewrite|undo-chapter-rewrite|locate-chapter <项目名> <JSON 参数> --json
  bid locate-word <项目名> '{"unit":"U0024"}' --json
  bid run <项目名> [--until <步骤>] [--conc 4] [--url <地址>] [--model <名称>] [--temperature 0]

run 默认处理全部步骤。使用 --until views 可在生成解读产出后停止。'''


class _Parser(argparse.ArgumentParser):
    def error(self, message):
        raise SystemExit('命令参数有误，请查看 bid -h 的用法')


def _finite(value):
    value = float(value)
    if not math.isfinite(value):
        raise argparse.ArgumentTypeError('数值必须有限')
    return value


def _parse(cmd, args):
    p = _Parser(add_help=False, allow_abbrev=False)
    p.add_argument('name')
    if cmd in (*interpret.QUERIES, *interpret.MUTATIONS, outline.QUERY, *outline.MUTATIONS,
               *organization.QUERIES, *organization.MUTATIONS):
        p.add_argument('--json', action='store_true', required=True)
        if cmd in ('search-units', *interpret.MUTATIONS, *outline.MUTATIONS, *organization.MUTATIONS):
            p.add_argument('payload', type=json.loads)
    if cmd in ('lots', 'confirm-lots', *written_pages.QUERIES, *written_pages.MUTATIONS, *delivery.QUERIES, *delivery.MUTATIONS):
        p.add_argument('--json', action='store_true', required=True)
        p.add_argument('--input', type=Path)
        p.add_argument('payload', type=json.loads, nargs='?')
    if cmd in ('prefix', 'lease', 'submit', 'release', 'status', 'tasks', 'partial', 'requeue', 'growth'):
        p.add_argument('--json', action='store_true', required=cmd != 'status')
    if cmd in ('gate', 'export', 'pause', 'resume', 'rerun', 'meta', 'parse-source', 'details'):
        p.add_argument('--json', action='store_true')
    if cmd == 'gate':
        p.add_argument('number', type=int, choices=engine.GATES)
        decision = p.add_mutually_exclusive_group(required=True)
        decision.add_argument('--confirm', dest='decision', action='store_const', const='confirmed')
        decision.add_argument('--skip', dest='decision', action='store_const', const='skipped')
        p.add_argument('--review', action='store_true')
    if cmd == 'export':
        p.add_argument('--draft', action='store_true', required=True)
    if cmd == 'rerun':
        p.add_argument('target', choices=engine.STEP_BY_NAME)
        p.add_argument('--reselect', action='store_true')
    if cmd == 'meta':
        p.add_argument('changes', type=json.loads)
    if cmd == 'status':
        p.add_argument('--read-only', action='store_true')
    if cmd in ('tasks', 'requeue'):
        p.add_argument('--step', choices=engine.STEP_BY_NAME)
    if cmd == 'growth':
        p.add_argument('--step', choices=(*engine.STEP_BY_NAME, 'all', 'human'))
    if cmd == 'lease':
        p.add_argument('--max', type=int, default=engine.SLOTS)
        p.add_argument('--until', choices=('views', 'interpret', 'outline', *engine.ISOLATED_STEPS))
        p.add_argument('--holding', action='append', default=[])
    if cmd in ('submit', 'release'):
        p.add_argument('key')
    if cmd == 'submit':
        p.add_argument('--answer-file', type=Path, required=True)
        p.add_argument('--seconds', type=_finite)
    if cmd == 'run':
        p.add_argument('--until', choices=(*engine.STEP_BY_NAME, engine.EDIT_STEP))
        p.add_argument('--conc', type=int, default=engine.SLOTS)
        p.add_argument('--url', default=runner.DEFAULT_URL)
        p.add_argument('--model', default=runner.DEFAULT_MODEL)
        p.add_argument('--temperature', type=_finite, default=0)
    return p.parse_args(args)


def _json_result(cmd, args):
    if cmd in ('lots', 'confirm-lots', *written_pages.QUERIES, *written_pages.MUTATIONS, *delivery.QUERIES, *delivery.MUTATIONS):
        form = json.loads(args.input.read_text('utf-8')) if args.input else args.payload
        if cmd in ('lots', 'confirm-lots'):
            return lots.command(args.name, cmd, {} if form is None else form)
        if cmd in (*delivery.QUERIES, *delivery.MUTATIONS):
            return delivery.command(args.name, cmd, form)
        return written_pages.command(args.name, cmd, form)
    if cmd in (*organization.QUERIES, *organization.MUTATIONS):
        return organization.command(args.name, cmd, getattr(args, 'payload', None))
    if cmd == outline.QUERY or cmd in outline.MUTATIONS:
        return outline.command(args.name, cmd, getattr(args, 'payload', None))
    if cmd in interpret.QUERIES or cmd in interpret.MUTATIONS:
        return interpret.command(args.name, cmd, getattr(args, 'payload', None))
    if cmd == 'meta':
        if not isinstance(args.changes, dict):
            raise ValueError('项目元信息更新必须是对象。')
        return engine.project_meta(args.name, args.changes)
    if cmd in ('pause', 'resume'):
        return engine.project_meta(args.name, {'run_intent': 'paused' if cmd == 'pause' else 'running'})
    if cmd == 'gate':
        return engine.pass_gate(args.name, args.number, args.decision, review=args.review)
    if cmd == 'export':
        return engine.export_draft(args.name)
    if cmd == 'rerun':
        from .rerun import rerun
        return rerun(args.name, args.target, reselect=args.reselect)
    if cmd == 'parse-source':
        return engine.parse_source(args.name)
    if cmd == 'details':
        return engine.project_details(args.name)
    if cmd in ('tasks', 'partial', 'requeue', 'growth') or (cmd == 'status' and args.read_only):
        name = args.name
        if not name.strip() or name in ('.', '..') or re.search(r'[\\/\x00-\x1f\x7f]', name):
            raise ValueError('项目名必须是单个有效的目录名。')
        if (project.PROJECTS / name).is_symlink():
            raise ValueError('项目目录不能是符号链接。')
        if cmd in ('tasks', 'requeue'):
            return getattr(engine, cmd)(name, args.step)
        if cmd == 'growth':
            return engine.growth(name, args.step)
        if cmd == 'partial':
            return engine.partial(name)
    if cmd == 'prefix':
        return engine.prefix(args.name)
    if cmd == 'lease':
        if args.max < 0:
            raise ValueError('--max 至少为 0')
        if args.until in engine.ISOLATED_STEPS:
            return engine.lease(args.name, args.max, isolated=args.until, holding=args.holding)
        if args.until == 'interpret':
            return engine.lease(args.name, args.max, interpret_only=True, holding=args.holding)
        if args.until == 'outline':
            return engine.lease(args.name, args.max, outline_only=True, holding=args.holding)
        return engine.lease(args.name, args.max, allowed=runner._required(args.until), holding=args.holding)
    if cmd == 'submit':
        if args.seconds is not None and args.seconds < 0:
            raise ValueError('--seconds 至少为 0')
        return engine.submit(args.name, args.key, answer_file=args.answer_file.expanduser(), seconds=args.seconds)
    if cmd == 'release':
        return engine.release(args.name, args.key)
    return engine.status_json(args.name, read_only=args.read_only)


def main():
    a = sys.argv[1:]
    if not a or a[0] in ('-h', '--help') or any(arg in ('-h', '--help') for arg in a[1:]):
        print(HELP)
        return
    cmd = a[0]
    if cmd == 'init':
        if len(a) != 3:
            raise SystemExit('用法：bid init <项目名> <招标文件.docx>')
        name, src = a[1], Path(a[2]).expanduser()
        try:
            d = project.project_dir(name)
            target = project.checked_path(d / 'source' / src.name)
        except ValueError as error:
            raise SystemExit(str(error)) from None
        if d.exists():
            raise SystemExit(f'项目已存在：{d}')
        (d / 'source').mkdir(parents=True)
        shutil.copy2(src, target)
        project.Project(name).write_json({'dataset': 'unused'}, 'meta.json')
        print(f'已暂存 {src.name}。请用 bid lots {name} --json 核对分包，再用 confirm-lots 确认项目设置。')
    elif cmd in ('list', 'bidders', 'library-file'):
        try:
            if cmd == 'list' and a[1:] == ['--json']:
                result = engine.list_projects()
            elif cmd == 'bidders' and a[1:] == ['--json']:
                result = organization.choices()
            elif cmd == 'library-file' and len(a) == 3 and a[1] == '--json':
                result = organization.library_file(json.loads(a[2]))
            else:
                raise ValueError('命令参数有误，请查看 bid -h 的用法')
        except (ValueError, OSError) as e:
            print(json.dumps({'error': str(e)}, ensure_ascii=False))
            raise SystemExit(1) from None
        print(json.dumps(result, ensure_ascii=False))
    elif cmd in ('library', 'wiki', 'growth-page'):
        from . import growth, library_manage, wiki_review
        parser = _Parser(add_help=False)
        parser.add_argument('operation')
        parser.add_argument('--json', action='store_true', required=True)
        parser.add_argument('--input', type=Path)
        if cmd in ('growth-page', 'library'):
            parser.add_argument('--output', type=Path)
        args = parser.parse_args(a[1:])
        try:
            value = json.loads(args.input.read_text('utf-8')) if args.input else {}
            if cmd == 'library':
                result = library_manage.command(args.operation, value.get('form', {}), value.get('uploads'), args.output)
            elif cmd == 'wiki':
                result = wiki_review.command(args.operation, value.get('form', {}))
            else:
                result = growth.command(args.operation, value.get('form', {}), args.output)
        except (SystemExit, ValueError, OSError) as e:
            print(json.dumps({'error': str(e)}, ensure_ascii=False))
            raise SystemExit(1) from None
        print(json.dumps(result, ensure_ascii=False))
    elif cmd == 'lib-import':
        from .library import import_docx
        try:
            for f in (arg for arg in a[1:] if arg != '--overwrite'):
                result = import_docx(f, report=True)
                if result.get('confirmation'):
                    if '--overwrite' not in a[1:]:
                        raise ValueError(f'“{result["group"]}”组手改过：{"、".join(result["edited"])}。确认后用 --overwrite 重试。')
                    result = import_docx(f, confirmed=result['confirmation'], report=True)
                for m in result['written']:
                    print('入库', m)
        except (ValueError, OSError) as e:
            raise SystemExit(str(e)) from None
    elif cmd in ('next', 'report', 'status', 'prefix', 'lease', 'submit', 'release', 'run', 'tasks', 'partial',
                 'requeue', 'growth', 'gate', 'export', 'pause', 'resume', 'rerun', 'meta', 'parse-source', 'details', 'lots', 'confirm-lots',
                 *interpret.QUERIES, *interpret.MUTATIONS, outline.QUERY, *outline.MUTATIONS,
                 *organization.QUERIES, *organization.MUTATIONS, *written_pages.QUERIES, *written_pages.MUTATIONS, *delivery.QUERIES, *delivery.MUTATIONS):
        args = _parse(cmd, a[1:])
        if getattr(args, 'json', False) or cmd in ('gate', 'export', 'pause', 'resume', 'rerun', 'meta', 'parse-source', 'details'):
            try:
                result = _json_result(cmd, args)
            except (SystemExit, ValueError, OSError) as e:
                print(json.dumps({'error': str(e)}, ensure_ascii=False))
                raise SystemExit(1) from None
            print(json.dumps(result, ensure_ascii=False))
        elif cmd == 'run':
            try:
                runner.run(args.name, until=args.until, conc=args.conc, url=args.url,
                           model=args.model, temperature=args.temperature)
            except ValueError as e:
                raise SystemExit(str(e)) from None
        else:
            handler = {'next': engine.next_actions, 'report': engine.report, 'status': engine.status}
            print(handler[cmd](args.name))
    else:
        raise SystemExit(f'未知命令：{cmd}')
