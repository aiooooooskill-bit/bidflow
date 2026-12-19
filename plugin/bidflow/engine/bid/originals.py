"""③ 证明节与④原件占位共用的本主体材料清单，页号均为库内连续页号。"""
from hashlib import sha256
import re

from . import binding, credentials, intake, library, library_manage


def token(row, rec):
    stamp = (row['owner'], row['binding'], rec['version'])
    return sha256(repr(stamp).encode()).hexdigest()


def _entry(key, kind, title, row, rec, line, *, pages=None, **extra):
    count = sum(f['count'] for f in rec['files'])
    return dict(id=key, kind=kind, category=kind, title=title, line=line, recognition=rec,
                owner=row['owner'], binding=row['binding'], count=count,
                pages=pages if pages is not None else list(range(1, count + 1)),
                token=token(row, rec), **extra)


def _faces(rec):
    # 身份证件的姓名、身份证号在正面，有效期在反面。缺少可靠页证据时不猜顺序。
    result = {}
    for a in rec.get('anchors', []):
        if not a.get('value') or not a.get('page'):
            continue
        if a['name'] in ('姓名', '公民身份号码'):
            result['正面'] = a['page']
        elif a['name'] == '有效期至':
            result['反面'] = a['page']
    return result


def representatives(pr, owner):
    if not owner:
        return
    legal = credentials.legal_for(owner, credentials.representatives(credentials.LEGAL))
    if legal:
        license_data = credentials.confirmed_source(credentials.documents(), owner, credentials.LICENSE)
        if not credentials.person_info(legal, license_data)['warning']:
            yield legal
    agent, _ = credentials.selected_agent(pr, owner)
    if agent:
        yield agent


def representative_item(row, scope):
    rec = row['recognition']
    role = row['role']
    key = 'L' if role == credentials.LEGAL else 'A'
    fields = credentials.values(rec)
    return _entry(key, role, role + ' · ' + fields['姓名'] + ' · 身份证',
                  dict(owner=scope.bidder, binding=row['id']), rec, '本次项目代表',
                  faces=_faces(rec), **scope.check.status(fields.get('有效期至', '')))


def public_item(item):
    """页面沿用搜索摘要，不把识别记录、原文摘句等随候选返回。"""
    return {k: v for k, v in item.items() if k not in ('recognition', 'supplement')}


def _fields(rec):
    for group in ('anchors', 'keys', 'extra'):
        for row in rec.get(group, ()):
            if not row['value']:
                continue
            page = row.get('page')
            source = f'第{page}页' if page else '无页码'
            separator = '=' if group == 'extra' else '：'
            yield page, f'{row["name"]}{separator}{row["value"]}（{source}）'


def attributes(rec, pages=None):
    """只按识别记录的结构和出处页列字段，保留原值和页证。"""
    return '；'.join(text for page, text in _fields(rec) if pages is None or page in pages)


def description(rec, pages=None):
    """候选看整份。实件另列选页以外的已知事实，防止把未附页当作证据。"""
    parts = [rec['type'], attributes(rec, pages)]
    if 'extra' in rec and not any(a['value'] for a in rec['extra']):
        parts.append('未识别到其他属性')
    if pages is not None:
        if rest := '；'.join(text for page, text in _fields(rec) if page not in pages):
            parts.append('非本处选页证据，仅供参考：' + rest)
    return ' · '.join(filter(None, parts))


def catalog(pr, scope):
    """不把路径、档案识别原文或授权代表名单交给模型和页面。"""
    owner = scope.bidder
    if not owner:
        return {}
    out = {}
    for key, item in scope.catalog.items():
        if item['kind'] == '模块':
            continue
        row = item['info']
        if row.get('owner') != owner or not row.get('binding') or not library.recognized(row):
            continue
        rec = row['recognition']
        out[key] = _entry(key, item['kind'], item['title'], row, rec, item['line'],
                          year=row['year'], audit=row['audit'], sample=row['sample'], type=rec['type'],
                          **scope.check.status(row['expires']))
    for row in intake.cases(owner):
        key, rec = row['name'], row['recognition']
        if any(not library.library_path('业绩', key, f['file']).is_file() for f in rec['files']):
            continue
        invoices = [f['file'] for f in row['invoices'] if library.library_path('业绩', key, f['file']).is_file()]
        pages = list(dict.fromkeys(x['page'] for x in rec['keys']))
        team = []
        if row['manager']:
            team.append('项目经理：' + row['manager'])
        if row['people']:
            team.append('参与人员：' + '、'.join(row['people']))
        details = ' · '.join([*team, f'发票 {len(invoices)} 份'])
        line = description(rec) + ' · ' + details
        quotes = dict.fromkeys(f'第{a["page"]}页：{a["quote"]}' for a in rec['anchors']
                               if a['value'] and a.get('quote'))
        out[key] = _entry(key, '业绩', row['fields']['项目名称'] or key, row, rec, line, pages=pages,
                          supplement=' · 业绩与服务原句：' + '；'.join(quotes) + ' · ' + details,
                          evidence={a['name']: a['page'] for a in [*rec['keys'], *rec['anchors']]
                                    if a.get('page') and a.get('value')},
                          invoices=invoices, invoiceToken=sha256(repr(invoices).encode()).hexdigest())
    for row in library_manage._records('人员'):
        if row['owner'] != owner or not row['binding']:
            continue
        for file, doc in binding.person_documents(row, scope.check).items():
            if not doc['ready']:
                continue
            rec = row['documents'][file]
            key = 'P' + sha256(file.encode()).hexdigest()[:12]
            fields = '；'.join(a['name'] + '：' + a['value'] for a in rec['anchors']
                              if a['value'] and a['name'] != '公民身份号码')
            out[key] = _entry(key, '人员', row['name'] + ' · ' + doc['title'], row, rec, fields,
                              person=row['name'], file=file, type=rec['type'], expired=doc['expired'],
                              until=doc['until'], expiryWarning=doc['expiryWarning'],
                              faces=_faces(rec) if rec['type'] == '身份证件' or doc['title'] == '身份证' else None)
    return out


def finance_warning(requirement, selected, items):
    """只核实可证明的年度和选页范围，不从页数推断表内内容。"""
    docs = [(items[x['id']], x['pages']) for x in selected if items.get(x['id'], {}).get('kind') == '财务']
    if not docs:
        return ''
    years = {int(y) for doc, _ in docs if re.fullmatch(r'(?:19|20)\d{2}', y := str(doc['year']))}
    expected = set(map(int, re.findall(r'(?<!\d)(?:19|20)\d{2}(?!\d)', requirement)))
    for start, end in re.findall(r'((?:19|20)\d{2})\s*年?度?\s*[-—–~～至到]\s*((?:19|20)\d{2})', requirement):
        expected.update(range(int(start), int(end) + 1))
    issues = []
    if missing := expected - years:
        issues.append('缺少' + '、'.join(map(str, sorted(missing))) + '年度财务资料')
    count = re.search(r'(?<!\d)([二两三四五六七八九十]|\d{1,2})\s*年', requirement)
    if count and not missing:
        number = int(count[1]) if count[1].isdigit() else '零一二三四五六七八九十'.index(count[1].replace('两', '二'))
        if number > len(years):
            issues.append(f'要求{number}年，仅有{len(years)}个已核实年度')
    statements = re.findall('资产负债表|利润表|损益表|现金流量表|财务情况说明书', requirement)
    for doc, pages in docs:
        if len(pages) < doc['count'] or (len(pages) == 1 and len(set(statements)) > 1):
            issues.append(f'{doc["year"]}年度仅选{len(pages)}页，请核对报表是否齐全')
    return '；'.join(dict.fromkeys(issues))


def source(item, invoice=False):
    kind = item['kind']
    ref = binding.source(kind, item.get('person', item['id']), item, item['owner'])
    ref.update(material=item['id'], token=item['token'], pages=item['pages'])
    if kind == '人员':
        ref['files'] = [item['file']]
    if kind == '业绩' and invoice:
        ref.update(invoices=item['invoices'], need_invoice=True)
    return ref


def prompt(items):
    return '\n'.join(f'{key} [{x["kind"]}] {x["title"]} 共{x["count"]}页，建议页{",".join(map(str,x["pages"]))} '
                     + (f'面别{x["faces"]} ' if x.get('faces') else '')
                     + description(x['recognition']) + x.get('supplement', '')
                     for key, x in items.items()) or '（无）'


def images(pr, item, pages, invoice=False):
    """清单只接受资料编号。输出前从当前库重新定位，发票整组随合同附后。"""
    from .recognition import page_count
    kind, key = item['kind'], item['id']
    if kind in ('资质', '财务'):
        available = library.material_images(key)
        return [available[n-1] for n in pages]
    if kind in credentials.REPRESENTATIVE_FOLDERS:
        row = credentials.representatives(kind)[item['binding']]
        base = [credentials.REPRESENTATIVE_FOLDERS[kind]]
        files = row['recognition']['files']
    elif kind == '人员':
        base = ['人员', item['person']]
        files = library_manage._record('人员', item['person'])['documents'][item['file']]['files']
    else:
        base = ['业绩', key]
        files = intake._case(key)['recognition']['files']
    result = []
    for n in pages:
        part, number = intake.locate(files, n)
        result.append((library.library_path(*base, part['file']), number))
    if invoice and kind == '业绩':
        for path in intake.invoice_files(key):
            if path.name not in item['invoices']:
                continue
            result.extend((path, n) for n in range(1, page_count(path)+1))
    if any(not p.is_file() or not intake.project_asset(pr, p) for p, _ in result):
        raise ValueError('所选原件已变化，请重新选择。')
    return result
