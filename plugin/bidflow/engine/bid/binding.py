"""项目中的资料引用。取用时复核选用时的归属，改归后原位置仍可审查。"""
from functools import cached_property

from . import credentials, library
from .project import Project

ROLE_PEOPLE = ('out', 'fill-people.json')


def own_catalog(pr):
    owner = library.project_owner(pr)
    return {mid: item for mid, item in library.catalog().items()
            if item['kind'] == '模块' or item['info']['owner'] == owner}


def document_choice(mid, item):
    from .originals import token
    info = item['info']
    return {'id': mid, 'kind': item['kind'], 'category': item['category'], 'title': item['title'],
            'sample': info['sample'], 'search': item['line'], 'owner': info['owner'], 'binding': info['binding'],
            'token': token(info, info['recognition'])}


def choices(form):
    """仅在用户选择了具体主体后查询该主体的已确认资料。"""
    from . import intake
    owner = library.require_owner(form.get('owner'))
    kind = form.get('kind')
    if kind == '材料':
        return [document_choice(mid, item) for mid, item in library.catalog().items()
                if item['kind'] != '模块' and item['info']['owner'] == owner]
    if kind in ('case', 'person'):
        cases = intake.cases(owner)
        return cases if kind == 'case' else intake.people(owner, cases, credentials.bid_day(Project(form.get('project'))))
    raise ValueError('请选择资料类别。')


def source(kind, key, row, bidder):
    return {'kind': kind, 'id': key, 'owner': row['owner'], 'binding': row['binding'],
            'bidder': bidder, 'other': row['owner'] != bidder}


def person_documents(row, check):
    """按人员页的扫描件栏位、证书列表排序，换证不改变位置。"""
    from .library_manage import PERSON_SCANS
    titles = {row['scans'][key]: ('身份证' if key in credentials.ID_SIDES else key)
              for key in PERSON_SCANS if key in row['scans']}
    for cert in row['certificates']:
        if cert.get('扫描件'):
            titles[cert['扫描件']] = cert['名称']
    docs = {}
    for file, title in titles.items():
        rec = row['documents'].get(file)
        if not rec:
            continue
        until = next((a['value'] for a in rec.get('anchors', []) if a['name'] == '有效期至'), '')
        ready = library.recognized(rec) and all(library.library_path('人员', row['name'], f['file']).is_file()
                                                for f in rec['files'])
        docs[file] = {'file': file, 'title': title or rec.get('type') or rec['files'][0]['name'],
                      'status': rec['status'], 'ready': ready, **check.status(until)}
    return docs


class Scope:
    """只在一次项目读写内复用清单，不缓存跨请求的确认状态。"""
    def __init__(self, pr):
        self.pr = pr
        self.bidder = library.project_owner(pr)
        self.owners = library.owners()
        self.records = {}

    def page(self):
        return {'bidder': self.owners.get(self.bidder),
                'others': [row for key, row in self.owners.items() if self.bidder and key != self.bidder]}

    @cached_property
    def check(self):
        return credentials.check_date(self.pr)

    @cached_property
    def catalog(self):
        return library.catalog(include_pending=True)

    @cached_property
    def materials(self):
        from .originals import catalog
        return catalog(self.pr, self)

    def module_warnings(self, records):
        warnings = []
        for section, record in records.items():
            ids = [*record.get('use', []), *(r['id'] for r in record.get('refs', []))]
            missing = [key for key in ids if key.startswith('M') and key not in self.catalog]
            if missing:
                title = '、'.join(missing)
                warnings.append(dict(stage='pick', chapter=section, location=section, title=title,
                                     message=f'方案模块 {title} 已删除，请重新选择。'))
        return warnings

    def lookup(self, kind, key):
        if kind in ('资质', '财务'):
            item = self.catalog.get(key)
            return item['info'] if item and item['kind'] == kind else None
        if kind not in ('业绩', '人员'):
            return None
        from . import library_manage
        if (kind, key) not in self.records:
            self.records[kind, key] = library_manage._record(kind, key)
        return self.records[kind, key]

    def describe(self, ref):
        kind, key = ref['kind'], ref['id']
        row = self.lookup(kind, key)
        owner = self.owners.get(row.get('owner')) if row else None
        title = key
        if row:
            if kind == '业绩':
                title = next((a['value'] for a in row['recognition'].get('anchors', [])
                              if a['name'] == '项目名称' and a['value']), key)
            elif kind != '人员':
                title = row['title']
        reason = ''
        if not row:
            reason = '资料已删除'
        elif not owner:
            reason = library.MISSING_OWNER
        elif not self.bidder or ref['bidder'] != self.bidder:
            reason = '项目投标主体已变更'
        elif ref['owner'] != owner['id'] or not ref['binding'] or ref['binding'] != row.get('binding'):
            previous = self.owners.get(ref['owner'])
            reason = (f'原属{previous["name"]}，现属{owner["name"]}' if previous and previous != owner
                      else '归属或原件已变更')
        elif owner['id'] != self.bidder and not ref['other']:
            reason = '请手动加入其他主体的资料'
        elif kind != '人员' and not library.recognized(row.get('recognition', {})):
            reason = '资料尚未确认'
        elif kind == '人员' and 'files' in ref:
            for file in ref['files']:
                if file not in row['documents'] or not all(library.library_path(kind, key, f['file']).is_file()
                                                           for f in row['documents'][file]['files']):
                    reason = '所选证件已删除或更换'
                    break
                if not library.recognized(row['documents'][file]):
                    reason = '所选证件尚未确认'
                    break
        elif kind == '业绩' and ref.get('invoices'):
            files = {item['file'] for item in row['invoices']}
            if any(f not in files or not library.library_path(kind, key, f).is_file() for f in ref['invoices']):
                reason = '所附发票已删除或更换'
        if ref.get('material'):
            item = self.materials.get(ref['material'])
            if item:
                title = item['title']
            if not reason and (not item or item['token'] != ref['token']):
                reason = '所选原件或证明页已变更'
            if not reason and ref.get('need_invoice') and item['invoices'] != ref['invoices']:
                reason = '所附发票已变更'
        label = reason + ' · 暂停使用，请重新选择' if reason else (
            '其他主体：' + owner['name'] if owner['id'] != self.bidder else '本主体')
        return {'source': ref, 'title': title, 'label': label, 'paused': bool(reason),
                'other': not reason and owner['id'] != self.bidder}

    def select(self, request, kinds):
        from .library_manage import _mapping
        request = _mapping(request)
        kind, key = request.get('kind'), request.get('id')
        if kind not in kinds or not isinstance(key, str):
            raise ValueError('请选择相应类别的资料。')
        row = self.lookup(kind, key)
        if not row or not row.get('owner') or row.get('owner') != request.get('owner') or (
                not row.get('binding') or row['binding'] != request.get('binding')):
            raise ValueError('资料归属已变化，请重新选择。')
        if not self.bidder or (row['owner'] != self.bidder and request.get('other') is not True):
            raise ValueError('请先确认投标人，跨主体资料须手动加入。')
        ref = source(kind, key, row, self.bidder)
        if self.describe(ref)['paused']:
            raise ValueError('资料尚未确认，不能使用。')
        return ref


def role_values(pr, values):
    roles = pr.read_json(*ROLE_PEOPLE, default={})
    if roles:
        scope = Scope(pr)
        for entry in roles.values():
            if entry.get('source') and scope.describe(entry['source'])['paused']:
                for key in entry['keys']:
                    values.pop(key, None)
    return values
