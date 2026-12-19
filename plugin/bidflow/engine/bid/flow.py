"""流程步骤清单与执行依赖。"""
from . import assemble, build, fix, focus, paragraph_check, pick, review, roles, sections
from .steps import (run_parse, label_tasks, label_check, label_retry, facts_tasks, facts_check, facts_retry,
                    ledger_tasks, ledger_check, ledger_retry)
from .views import run_views

STEPS = [
    {'name': 'parse', 'kind': 'program', 'run': run_parse, 'title': '解析与切段'},
    {'name': 'map', 'kind': 'model', 'title': '章节角色', 'tasks': roles.map_tasks, 'check': roles.map_check,
     'retry': roles.map_retry, 'finalize': roles.map_finalize},
    {'name': 'label', 'kind': 'model', 'title': '逐段标注', 'tasks': label_tasks, 'check': label_check, 'retry': label_retry},
    {'name': 'facts', 'kind': 'model', 'title': '项目概况', 'tasks': facts_tasks, 'check': facts_check, 'retry': facts_retry},
    {'name': 'ledger', 'kind': 'model', 'title': '台账条目', 'tasks': ledger_tasks, 'check': ledger_check, 'retry': ledger_retry},
    {'name': 'focus', 'kind': 'model', 'title': '重点提示', 'tasks': focus.tasks, 'check': focus.check,
     'finalize': focus.finalize},
    {'name': 'views', 'kind': 'program', 'title': '生成解读产出', 'run': run_views},
    {'name': 'outline', 'kind': 'model', 'title': '目录骨架', 'tasks': build.outline_tasks, 'check': build.outline_check,
     'retry': build.outline_retry, 'finalize': build.outline_finalize},
    {'name': 'assign', 'kind': 'model', 'title': '条目归章', 'tasks': build.assign_tasks, 'check': build.assign_check,
     'retry': build.assign_retry, 'finalize': build.assign_finalize},
    {'name': 'sections', 'kind': 'model', 'title': '正文分节', 'tasks': sections.sections_tasks, 'check': sections.sections_check,
     'retry': sections.sections_retry, 'finalize': sections.sections_finalize},
    {'name': 'pick', 'kind': 'model', 'title': '资料选用', 'tasks': pick.pick_tasks, 'check': pick.pick_check,
     'retry': pick.pick_retry, 'finalize': pick.pick_finalize},
    {'name': 'write', 'kind': 'model', 'title': '分章写作', 'tasks': build.write_tasks, 'check': build.write_check,
     'retry': build.write_retry, 'finalize': build.write_finalize},
    {'name': 'check', 'kind': 'model', 'title': '逐段检查', 'tasks': paragraph_check.tasks,
     'check': paragraph_check.check, 'retry': paragraph_check.retry, 'finalize': paragraph_check.finalize},
    {'name': 'holes', 'kind': 'model', 'title': '占位核对', 'tasks': fix.holes_tasks, 'check': fix.holes_check,
     'retry': fix.holes_retry, 'finalize': fix.holes_finalize},
    {'name': 'review', 'kind': 'model', 'title': '逐条审查', 'tasks': build.review_tasks, 'check': build.review_check,
     'retry': build.review_retry, 'finalize': build.review_finalize},
    {'name': 'group', 'kind': 'model', 'title': '不满足归组', 'tasks': review.tasks, 'check': review.check,
     'retry': review.retry, 'finalize': review.finalize},
    {'name': 'rewrite', 'kind': 'model', 'title': '不满足回写', 'tasks': fix.rewrite_tasks, 'check': fix.rewrite_check,
     'retry': fix.rewrite_retry, 'finalize': fix.rewrite_finalize},
    {'name': 'rereview', 'kind': 'model', 'title': '回写复审', 'tasks': fix.rereview_tasks, 'check': build.review_check,
     'retry': fix.rereview_retry, 'finalize': fix.rereview_finalize},
    {'name': 'assemble', 'kind': 'program', 'title': '合册', 'run': assemble.prepare_draft},
]

DEPENDENCIES = {s['name']: (p['name'],) for p, s in zip(STEPS, STEPS[1:])}
DEPENDENCIES.update(parse=(), ledger=('label',), focus=('parse',), views=('facts', 'ledger'), assemble=('holes',))

GATES = {1: 'views', 2: 'assign', 3: 'pick', 4: 'holes', 5: 'group', 6: 'assemble'}
REVIEW_STEPS = ('review', 'group', 'rewrite', 'rereview')
