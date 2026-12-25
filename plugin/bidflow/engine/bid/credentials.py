"""主体证照与代表。原件、转写和识别版本由 intake 管理。"""
from datetime import date
import re
from typing import NamedTuple
import unicodedata
from uuid import uuid4

from . import library, recognition as rec
from .library import atomic_file, component, json_file, library_path, write_json

LICENSE = '营业执照'
BANK = '开户许可证 / 基本存款账户信息'
BANK_FIELDS = {'户名': '户名', '银行账号': '账号', '开户银行': '开户银行'}
LEGAL, AGENT = '法定代表人', '授权代表'
ID_SIDES = ('身份证正面', '身份证反面')
UPLOAD_TYPES = {
    **{side: ['身份证件'] for side in ID_SIDES},
    '学历证书': ['学历 / 学位证书'],
    '职称证书': ['专业技术资格证书'],
    '社保证明': ['个人社保证明'],
    '证书行': ['专业技术资格证书', '职业资格证书'],
}
CONTACT = ('职务', '手机', '邮箱')
PERSON_FIELDS = {role + suffix for role in (LEGAL, AGENT) for suffix in ('', '身份证号', '性别', '年龄', *CONTACT)}
EXTERNAL = (PERSON_FIELDS - {LEGAL, LEGAL + '职务'}) | BANK_FIELDS.keys()
REPRESENTATIVE_FOLDERS = {LEGAL: '代表证件', AGENT: '授权代表'}


class CheckDate(NamedTuple):
    day: str
    by_today: bool

    def expired(self, until):
        # 明确标为长期的身份证没有截止日，日期有效期包含最后一天。
        return bool(until and until != '长期' and until < self.day)

    @property
    def warning(self):
        return ('无法确定递交截止日，按今天判断已过期' if self.by_today
                else f'递交截止日（{self.day}）前已过期')

    def status(self, until):
        expired = self.expired(until)
        return dict(until=until, expired=expired, expiryWarning=self.warning if expired else '')


def check_date(pr):
    """项目证件核对日。与项目页一致，邀请函与磋商/招标文件冲突时优先正文。"""
    facts = pr.read_json('out', 'facts.json', default={})
    entry = facts.get('递交截止时间')
    value = entry.get('value') if isinstance(entry, dict) else None
    if isinstance(value, str):
        text = unicodedata.normalize('NFKC', value).replace('【', '').replace('】', '')
        text = re.sub(r'\s*([年月日./-])\s*', r'\1', text)
        days = set(rec.dates(text))
        if len(days) > 1:
            days = {day for part in re.split(r'[。;,\r\n]', text)
                    if re.search(r'磋商文件|招标文件|正文', part) for day in rec.dates(part)}
        if len(days) == 1:
            return CheckDate(days.pop(), False)
    return CheckDate(date.today().isoformat(), True)


def license_fields():
    return [name for name, scope in rec.rules('资质')['only'].items() if LICENSE in scope]


def values(result):
    return {a['name']: a['value'] for a in result.get('anchors', [])}


def documents():
    return json_file(library_path('资质', '_信息.json'), {})


def source(entries, owner, category, *, confirmed=False):
    if not owner:
        return None
    for file, row in reversed(entries.items()):
        result = row.get('recognition', {})
        if row.get('owner') != owner or not row.get('binding') or row.get('draft') or result.get('type') != category:
            continue
        if confirmed and not (library.recognized(result) and rec.matches_schema('资质', result)):
            continue
        if library_path('资质', file).is_file():
            return file, row
    return None


def confirmed_source(entries, owner, category):
    item = source(entries, owner, category, confirmed=True)
    if item:
        return values(item[1]['recognition'])
    return {}


def profile_values(path):
    return {**library.profile(path), **library.profile_details(path)}


def differences(path, result, *, replacing):
    old, new = profile_values(path), values(result)
    return [{'field': k, 'current': old.get(k, ''), 'value': new[k]}
            for k in license_fields() if (replacing or old.get(k)) and old.get(k, '') != new[k]]


def create_subject(fields, *, source='手填'):
    from .library_manage import _frontmatter, _save_profile
    if not fields.get('投标人名称'):
        raise ValueError('请填写投标人名称。')
    name = component(fields['投标人名称'])
    if library.subject_for(name):
        raise ValueError('资料库已有同名主体，请在该主体下换照。')
    path = library_path('投标主体', uuid4().hex + '.md')
    header = {'来源': source, '更新': date.today().isoformat()}
    atomic_file(path, text=_frontmatter(header, f'# {name}\n\n## 基本信息\n\n- 投标人名称：{name}\n', record=False))
    try:
        _save_profile({'subject': name, 'fields': {k: v for k, v in fields.items() if v}})
    except (ValueError, OSError):
        path.unlink(missing_ok=True)
        raise
    return {'subject': name, 'owner': library.subject_id(path)}


def save_qualification(entries, file, *, choice=None):
    """只在识别落盘、人工采纳或明确确认换照时调用，始终持有资料库锁。"""
    from .library_manage import _save_profile
    index = library_path('资质', '_信息.json')
    row = entries[file]
    result = row['recognition']
    if result.get('type') != LICENSE:
        row.pop('comparison', None)
        if row.get('draft') and result.get('anchors'):
            raise ValueError('请上传营业执照。')
        write_json(index, entries)
        return
    if row.get('draft') == '建档' and result['status'] != rec.HUMAN:
        result['status'] = rec.PENDING
    if not library.recognized(result):
        row.pop('comparison', None)
        write_json(index, entries)
        return
    new = values(result)
    old_text = None
    replaced = None
    if row.get('draft') == '建档':
        fields = {key: new[key] for key in license_fields()}
        fields.update({k: v for k, v in row.pop('manual').items() if v})
        if '□' in fields['投标人名称']:
            raise ValueError('请核对并填全投标人名称。')
        created = create_subject(fields, source=LICENSE)
        row.update(owner=created['owner'])
        row.pop('draft')
        try:
            write_json(index, entries)
        except OSError:
            library_path(*created['owner'].split('/')).unlink(missing_ok=True)
            raise
        return
    try:
        owner = row['owner']
        subject = library.owners()[owner]['name']
        path = library.subjects()[subject][0]
        previous = source({k: v for k, v in entries.items() if k != file}, owner, LICENSE)
        if previous:
            old_file, old = previous
            if row.get('replaces', old['binding']) != old['binding']:
                raise ValueError('原执照已更新，请取消本次换照后重传。')
            row.update(draft='换照', replaces=old['binding'])
        elif row.get('replaces'):
            raise ValueError('原执照已变更，请取消本次换照后重传。')
        if not previous:
            row.pop('draft', None)
        diff = differences(path, result, replacing=bool(previous))
        if choice is None and (previous or diff):
            row['comparison'] = True
            if previous:
                write_json(index, entries)
                return
        if choice is not None:
            if diff != choice.get('expected'):
                raise ValueError('档案或证照已更新，请刷新后重新核对。')
            row.pop('comparison', None)
        selected = set(choice['accept'] if choice else [])
        changed = {d['field'] for d in diff}
        if not selected <= changed or any(not new[k] for k in selected):
            raise ValueError('请选择有新值的差异项。')
        apply = {k: new[k] for k in license_fields() if (k not in changed or k in selected) and new[k]}
        if previous:
            replaced = old_file
            row['id'] = old['id']
            entries.pop(old_file)
        row.pop('draft', None)
        row.pop('replaces', None)
        old_text = path.read_text('utf-8')
        _save_profile({'subject': subject, 'fields': apply})
        write_json(index, entries)
    except (ValueError, OSError):
        if old_text is not None:
            atomic_file(path, text=old_text)
        raise
    if replaced:
        discard_files('资质', [{'file': replaced}])


def discard_files(folder, files):
    from .intake import sidecar
    for item in files:
        path = library_path(folder, item['file'])
        sidecar(path).unlink(missing_ok=True)
        path.unlink(missing_ok=True)


def decide(form):
    entries = documents()
    file = component(form.get('file'))
    row = entries.get(file, {})
    if not row.get('recognition') or row['recognition']['version'] != form.get('version') or row.get('owner') != form.get('owner'):
        raise ValueError('执照已更新，请刷新。')
    if form.get('cancel') and row.get('draft'):
        entries.pop(file)
        write_json(library_path('资质', '_信息.json'), entries)
        discard_files('资质', row['recognition']['files'])
        return {}
    if (not row.get('comparison') or not library.recognized(row['recognition'])
            or not isinstance(form.get('accept'), list) or not all(isinstance(k, str) for k in form['accept'])):
        raise ValueError('请先核对识别结果。')
    library.require_owner(row['owner'])
    row['recognition']['version'] = uuid4().hex
    save_qualification(entries, file, choice=form)
    return {'subject': library.owners()[row['owner']]['name']}


def representatives(role):
    return json_file(library_path(REPRESENTATIVE_FOLDERS[role], '_信息.json'), {})


def legal_for(owner, rows):
    return next((r for r in rows.values() if r['owner'] == owner and r['role'] == LEGAL), None)


def expected_types(slot):
    rec.rules('人员证件')
    return UPLOAD_TYPES[slot]


def id_card(original, scans, uploads, sources, *, same_image, remove=None):
    from . import intake, library_manage as manage
    front, back = ID_SIDES
    files = {item['side']: item for item in original['files']} if original else {}
    if remove:
        if remove not in files:
            raise ValueError('找不到要删除的身份证原件。')
        del files[remove]
    for side, token in scans.items():
        if side not in ID_SIDES:
            raise ValueError('请分别指定身份证正面、反面。')
        src = manage._attachment(token, uploads)
        info = rec.file_info(src)
        if info['count'] != 1:
            raise ValueError('身份证每面只能上传一张图片或单页 PDF。')
        file = uuid4().hex + src.suffix.lower()
        sources[file] = src
        files[side] = dict(file=file, name=src.name, side=side, **info)
    if same_image and back in files:
        raise ValueError('合图只用正面栏，请先删除反面。')
    result = intake._new_recognition([files[side] for side in ID_SIDES if side in files])
    result.update(slot='身份证', expected=expected_types(front), sameImage=same_image)
    if front not in files:
        result['status'] = '待上传正面'
    elif not same_image and back not in files:
        result['status'] = '待上传反面'
    return result


def representative(form, uploads):
    from . import intake, library_manage as manage
    role = form.get('role')
    if role not in (LEGAL, AGENT) or 'default' in form or role == AGENT and 'owner' in form:
        raise ValueError('代表身份或登记参数无效。')
    folder = REPRESENTATIVE_FOLDERS[role]
    owner = library.require_owner(form.get('owner')) if role == LEGAL else None
    rows = representatives(role)
    key = form.get('id')
    if key is not None:
        row = rows.get(component(key))
        if not row or row['role'] != role or row.get('owner') != owner:
            raise ValueError('找不到该代表，请刷新。')
    else:
        if role == LEGAL and legal_for(owner, rows):
            raise ValueError('请在当前法定代表人处重新上传身份证。')
        key = uuid4().hex
        row = rows[key] = dict(id=key, role=role, contact={})
        if role == LEGAL:
            row['owner'] = owner
    if 'contact' in form:
        contact = manage._mapping(form['contact'])
        row['contact'] = {k: manage._text(contact.get(k, ''), limit=200) for k in CONTACT}
    original = row.get('recognition')
    if original and original['version'] != form.get('version'):
        raise ValueError('证件已更新，请刷新后重传。')
    index = library_path(folder, '_信息.json')
    scans = manage._mapping(form.get('scans', {}))
    remove = form.get('removeSide')
    if not scans and not remove and 'sameImage' not in form:
        if not original or 'contact' not in form:
            raise ValueError('请分别上传身份证正面、反面。')
        write_json(index, rows)
        return {'id': key, 'jobs': []}
    if not original and not scans:
        raise ValueError('请上传身份证原件。')
    sources = {}
    same_image = form.get('sameImage', original and original['sameImage']) is True
    result = id_card(original, scans, uploads, sources, same_image=same_image, remove=remove)
    result['representative'] = folder
    row['recognition'] = result
    discarded = [f for f in original['files'] if f not in result['files']] if original else []
    try:
        for file, src in sources.items():
            atomic_file(library_path(folder, file), source=src)
        manage._delete_files(manage._originals((folder,), discarded), {index: rows})
    except (ValueError, OSError):
        for file in sources:
            library_path(folder, file).unlink(missing_ok=True)
        raise
    jobs = [intake.job('人员证件', result, key)] if result['status'] == '识别中' else []
    return {'id': key, 'jobs': jobs}


def delete_agent(form):
    from .library_manage import _delete_files, _originals
    folder = REPRESENTATIVE_FOLDERS[AGENT]
    rows = representatives(AGENT)
    row = rows.pop(component(form.get('id')), None)
    if not row or row['recognition']['version'] != form.get('version'):
        raise ValueError('授权代表已变更，请刷新后再删除。')
    return _delete_files(_originals((folder,), row['recognition']['files']),
                         {library_path(folder, '_信息.json'): rows})


def person_info(row, license_data=None, *, check=None):
    result = row['recognition']
    fields = values(result)
    name = fields.get('姓名', '')
    expires = fields.get('有效期至')
    folder = REPRESENTATIVE_FOLDERS[row['role']]
    warning = ''
    if result['status'].startswith('待上传'):
        warning = result['status']
    elif not library.recognized(result) or result.get('type') != '身份证件' or not rec.matches_schema('人员证件', result):
        warning = '身份证件尚未确认'
    elif row['role'] == LEGAL and name and rec.norm(name) != rec.norm(license_data.get(LEGAL, '')):
        warning = '身份证姓名与营业执照不一致' if license_data.get(LEGAL) else '缺少已确认的营业执照姓名'
    elif not name or rec.norm(name) != rec.norm(fields.get('持证人', '')):
        warning = '请核对身份证姓名与持证人'
    elif row['role'] == AGENT and check is not None and check.expired(expires):
        warning = '身份证 · ' + check.warning
    elif row['role'] == AGENT and check is None and CheckDate(date.today().isoformat(), True).expired(expires):
        # 资料库独立名单只看今天。
        warning = '身份证已过期'
    elif any(not library_path(folder, f['file']).is_file() for f in result['files']):
        warning = '缺少身份证原件'
    confirmed = library.recognized(result) and result.get('type') == '身份证件'
    return {'name': name if confirmed else '', 'warning': warning}


def representative_view(row, license_data=None):
    info = person_info(row, license_data)
    return {**row, **info}


SELF_SIGN = '不委托'
SELF_NOTE = '本项目由法定代表人亲自签署，不委托代理人'


AGENT_ROLE = re.compile('授权代表|被授权人|被委托人|受托人|委托代理人|授权代理人|授权委托人|代理人')


def agent_id_only(text):
    return '身份' in text and AGENT_ROLE.search(text) and not re.search('法定代表|法人|双方', text)


def self_signed(pr):
    return pr.meta().get('representative', {}).get('id') == SELF_SIGN


def selected_agent(pr, owner):
    selection = pr.meta().get('representative')
    if not selection or selection['owner'] != owner or selection['id'] == SELF_SIGN:
        return None, ''
    rows = representatives(AGENT)
    key = selection['id']
    row = rows.get(key)
    warning = person_info(row, check=check_date(pr))['warning'] if row else '所选人员已删除'
    if not warning and selection['version'] != row['recognition']['version']:
        warning = '所选人员的身份证已更新'
    if warning:
        return None, warning + '，请在项目设置中重新选择授权代表。'
    return row, ''


def bid_day(pr, bid_date=None):
    """项目的投标日期，没有或无效时按今天。"""
    from . import build
    if bid_date is None:
        bid_date = build.project_values(pr).get('日期')
    try:
        return date.fromisoformat(bid_date) if bid_date else date.today()
    except ValueError:
        return date.today()


def age(birthday, day):
    birth = date.fromisoformat(birthday)
    return str(day.year - birth.year - ((day.month, day.day) < (birth.month, birth.day)))


def person_details(row, day):
    """只供项目读取的年龄和民族，不写进人员档案。身份证其他内容不带出。"""
    card = next((values(doc) for doc in row['documents'].values()
                 if doc.get('type') == '身份证件' and library.recognized(doc)), {})
    out = {'民族': card['民族']} if card.get('民族') else {}
    if card.get('出生'):
        out['年龄'] = age(card['出生'], day)
    elif m := re.fullmatch(r'(\d{4})\s*[-./年]\s*(\d{1,2})\s*月?', row['fields']['出生年月'].strip()):
        year, month = int(m[1]), int(m[2])
        # 恰在出生月份时，不知道生日是否已过。
        if 1 <= month <= 12 and month != day.month:
            out['年龄'] = age(f'{year:04}-{month:02}-01', day)
    if not 0 < int(out.get('年龄', 1)) < 120:
        del out['年龄']
    return out


def project_profile(pr, *, bid_date=None):
    """主体证照按档案读取，授权代表只从独立名单取值。"""
    from . import build, library_manage as manage
    selected = library.subject_for(pr.meta()['bidder'])
    if not selected:
        warnings = {'投标主体': '原投标主体已删除，请重新选择。'} if pr.meta()['bidder'] else {}
        return {}, None, warnings
    path, fields = selected
    owner = library.subject_id(path)
    docs = documents()
    license_data = confirmed_source(docs, owner, LICENSE)
    bank = confirmed_source(docs, owner, BANK)
    day = bid_day(pr, bid_date)
    names = set(license_fields()) | {'通讯地址'}
    out = {}
    for key, value in {**fields, **library.profile_details(path)}.items():
        canonical = build.BIDDER_ALIASES.get(key, key)
        if not value or manage._blocked(key) or manage._external(key) or canonical == LEGAL:
            continue
        if canonical != key and canonical in names:
            continue
        out[canonical] = value
    out.update({k: bank[field] for k, field in BANK_FIELDS.items() if bank.get(field)})
    agent, warning = selected_agent(pr, owner)
    warnings = {AGENT: warning} if warning else {}
    legal = legal_for(owner, representatives(LEGAL))
    if legal and (issue := person_info(legal, license_data)['warning']):
        warnings[LEGAL] = issue
    for row in (legal, agent):
        if not row or row['role'] in warnings:
            continue
        role = row['role']
        fields = values(row['recognition'])
        out[role] = fields['姓名']
        if number := fields.get('公民身份号码'):
            out[role + '身份证号'] = number
        if gender := fields.get('性别'):
            out[role + '性别'] = gender
        if birthday := fields.get('出生'):
            out[role + '年龄'] = age(birthday, day)
        for key, value in row['contact'].items():
            if value:
                out[role + key] = value
    return out, agent['id'] if agent else None, warnings
