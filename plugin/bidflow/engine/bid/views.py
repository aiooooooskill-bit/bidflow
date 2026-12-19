"""由项目概况、标注和台账生成九份解读产出（纯程序）。"""
from __future__ import annotations

from .project import Project

VIEWS = [
    ('01-项目概况', None),
    ('02-资格要求', '资格'),
    ('03-递交要求', '递交'),
    ('04-商务技术要求', '商务技术'),
    ('05-格式要求', '格式'),
    ('06-废标条款', '废标'),
    ('07-履约后果', '履约后果'),
    ('08-评分标准', '评分'),
    ('09-待澄清清单', '待澄清'),
]


def ledger_view(labels, ledger, typ):
    rows = [entry for entry in ledger if typ in entry['types']]
    if typ == '待澄清':
        covered = {uid for entry in rows for uid in entry['refs']}
        rows += [{'no': '—', 'types': [typ], 'refs': [uid], 'summary': label.get('note') or '标注为待澄清'}
                 for uid, label in labels.items() if typ in label['types'] and uid not in covered]
    return rows


def _cite(um, refs):
    parts = []
    for r in refs:
        u = um.get(r)
        if u is None:
            continue
        where = ' / '.join(u['path'][-2:]) if u['path'] else ''
        parts.append(f'{r}（{where}）' if where else r)
    return '；'.join(parts)


def _quote(um, refs, limit=160):
    text = ' '.join(um[r]['text'] for r in refs if r in um)
    return text if len(text) <= limit else text[:limit] + '…'


def run_views(pr: Project, *, only=None):
    um = pr.unit_map()
    labels = pr.read_json('out', 'labels.json')
    ledger = pr.read_json('out', 'ledger.json')
    facts = pr.read_json('out', 'facts.json')
    if any('no' not in entry for entry in ledger):
        last = max((int(e['no'][1:]) for e in ledger if 'no' in e), default=0)
        for entry in ledger:
            if 'no' not in entry:
                last += 1
                entry['no'] = f'R{last:03d}'
        pr.write_json(ledger, 'out', 'ledger.json')
    written = []
    for name, typ in VIEWS:
        if only is not None and name not in only:
            continue
        lines = [f'# {name[3:]}', '']
        if typ is None:
            lines += ['| 字段 | 内容 | 依据 |', '|---|---|---|']
            for k, v in facts.items():
                lines.append(f'| {k} | {v["value"].replace("|", "｜")} | {", ".join(v["refs"]) or "—"} |')
        else:
            rows = ledger_view(labels, ledger, typ)
            other = [e for e in ledger if '其他' in e['types']] if typ == '商务技术' else []
            lines += [f'共 {len(rows)} 条。', '', '| 编号 | 摘要 | 原文 | 出处 |', '|---|---|---|---|']
            for e in rows:
                lines.append(f'| {e["no"]} | {e["summary"].replace("|", "｜")} | {_quote(um, e["refs"]).replace("|", "｜")} | {_cite(um, e["refs"])} |')
            if other:
                lines += ['', '## 类型表之外的要求（标为“其他”，请人工归类）', '', '| 编号 | 摘要 | 出处 |', '|---|---|---|']
                for e in other:
                    lines.append(f'| {e["no"]} | {e["summary"].replace("|", "｜")} | {_cite(um, e["refs"])} |')
        pr.write_text('\n'.join(lines) + '\n', 'out', 'views', name + '.md')
        written.append(name)
    if only is not None:
        return f'已更新 {len(written)} 份解读产出'
    return f'已生成 {len(written)} 份解读产出，在 out/views/'
