"""人员证件先识别、后归人。确认前原件只在“人员待归”，不进人员档案。调用方持有资料库锁。"""
from copy import deepcopy
from time import time_ns
from uuid import uuid4

from . import credentials, intake, library, library_manage as manage, recognition as rec
from .library import atomic_file, component, json_file, library_path, write_json

FOLDER = '人员待归'
FRONT, BACK = credentials.ID_SIDES
SLOTS = {'学历 / 学位证书': '学历证书', '个人社保证明': '社保证明', '专业技术资格证书': '职称证书'}
CERTS = ('专业技术资格证书', '职业资格证书')
SIDES = ('正面', '反面', '合图')


def index():
    return library_path(FOLDER, '_信息.json')


def records():
    return json_file(index(), {})


def item(form):
    rows = records()
    row = rows.get(form.get('id'))
    if not row or row['recognition']['version'] != form.get('version'):
        raise ValueError('待归证件已更新，请刷新。')
    return rows, row


def add(form, uploads):
    owner = library.require_owner(form.get('owner'))
    src = manage._attachment(form.get('upload'), uploads)
    file = uuid4().hex + src.suffix.lower()
    result = intake.pending([(file, src)])
    result['representative'] = FOLDER
    rows = records()
    key = uuid4().hex
    rows[key] = {'id': key, 'owner': owner, 'recognition': result}
    path = library_path(FOLDER, file)
    path.parent.mkdir(exist_ok=True)
    atomic_file(path, source=src)
    try:
        write_json(index(), rows)
    except OSError:
        path.unlink()
        raise
    return {'jobs': [intake.job('人员证件', result, key)]}


def discard(rows, keys):
    files = [f for key in keys for f in rows.pop(key)['recognition']['files']]
    manage._delete_files(manage._originals((FOLDER,), files), {index(): rows})


def delete(form):
    rows, row = item(form)
    discard(rows, [row['id']])
    return {}


def choose(form):
    rows, row = item(form)
    choice, saved = manage._mapping(form.get('choice')), row.get('choice', {})
    side = {key: saved[key] for key in ('side',) if key in saved}
    if 'person' in choice:
        person = component(manage._text(choice['person'], limit=100).strip())
        saved = {**side, 'person': person, 'create': choice.get('create') is True}
    elif choice.get('later') is True:
        saved = {**side, 'later': True}
    elif choice.get('use') is True:
        saved = {**saved, 'use': time_ns()}   # 争同一栏时以最后选的为准
    elif choice.get('side') in SIDES:
        saved = {**saved, 'side': choice['side']}
    else:
        raise ValueError('请选择归给谁。')
    row['choice'] = saved
    write_json(index(), rows)
    return {}


def _holder(result, values):
    """姓名读清时返回姓名，否则返回原因。"""
    anchors = {a['name']: a for a in result['anchors']}
    for key in ('持证人', '姓名'):
        row = anchors.get(key)
        if row and (row['reason'] or '□' in row['value']):
            return '', row['reason'] or f'{key}有看不清的字'
    if '姓名' in values and rec.norm(values['姓名']) != rec.norm(values['持证人']):
        return '', '持证人与姓名不一致'
    return values['持证人'], ''


def _side(values):
    front = bool(values.get('公民身份号码') or values.get('姓名'))
    back = bool(values.get('签发机关') or values.get('有效期至'))
    return '合图' if front and back else '正面' if front else '反面' if back else ''


def _id_number(person):
    return next((n for doc in person['documents'].values() if doc.get('type') == '身份证件'
                 and (n := rec.norm(credentials.values(doc).get('公民身份号码', '')).upper())), '')


def _claims(row):
    """这份证件要占用的栏位。争同一栏时由用户决定。"""
    if row['type'] == '身份证件':
        return [k for k, sides in ((FRONT, ('正面', '合图')), (BACK, ('反面', '合图'))) if row['side'] in sides]
    if row['type'] in CERTS and row['number']:
        return ['证书 ' + row['number']]
    return [SLOTS[row['type']]] if row['type'] in ('学历 / 学位证书', '个人社保证明') else []


def _occupied(person):
    taken = set(person['scans']) - {'职称证书'}
    for cert in person['certificates']:
        if cert.get('扫描件') and cert['编号']:
            taken.add('证书 ' + rec.norm(cert['编号']))
    title = person['documents'].get(person['scans'].get('职称证书'), {})
    if number := credentials.values(title).get('证书编号'):
        taken.add('证书 ' + rec.norm(number))
    return taken


def plan(rows, people):
    """程序给出归人建议。只有 ready 的证件会在“确认归入”时写入。"""
    stored = {f['file'] for p in people for doc in p['documents'].values() for f in doc['files']}
    out = []
    for key, row in rows.items():
        result, choice = row['recognition'], row.get('choice', {})
        if any(f['file'] in stored for f in result['files']):
            continue
        entry = {'id': key, 'owner': row['owner'], 'recognition': result, 'type': result.get('type', ''),
                 'choice': choice, 'state': 'choose', 'reason': '', 'person': '', 'create': False,
                 'holder': '', 'side': '', 'number': ''}
        out.append(entry)
        if not result.get('anchors'):
            entry['state'] = 'busy' if result['status'] == '识别中' else 'failed'
            entry['reason'] = result.get('error', '')
            continue
        values = credentials.values(result)
        if entry['type'] == '其他':
            entry.update(state='unsupported', reason='没识别出证件种类，请到人员页对应栏位单独上传')
            continue
        if entry['type'] == '身份证件':
            if sum(f['count'] for f in result['files']) > 1:
                entry.update(state='unsupported', reason='身份证每面只能是一张图片或单页 PDF，请拆开再传')
                continue
            entry['side'] = choice.get('side') or _side(values)
        if entry['side'] != '反面':
            entry['holder'], entry['reason'] = _holder(result, values)
        entry['number'] = rec.norm(values.get('公民身份号码') or values.get('证书编号') or '').upper()
    for owner in {row['owner'] for row in out}:
        _assign([r for r in out if r['owner'] == owner and r['state'] == 'choose'], owner, people)
    return out


def _assign(rows, owner, people):
    own = [p for p in people if p['owner'] == owner]
    ids = {}
    for row in rows:
        if row['holder'] and row['type'] == '身份证件' and row['number']:
            ids.setdefault(rec.norm(row['holder']), set()).add(row['number'])
    names = {}   # 本批将新建的人员，同名合并
    for row in rows:
        choice = row['choice']
        if choice.get('later'):
            row['reason'] = '已设为暂不处理'
            continue
        if choice.get('person'):
            name = choice['person']
            same = [p for p in people if p['name'] == name]
            if choice.get('create'):
                if same:
                    row['reason'] = '已有同名人员，请换一个姓名或选已有人员'
                    continue
            elif not any(p['owner'] == owner for p in same):
                row['reason'] = '所选人员已变更，请重新选择'
                continue
            row.update(state='ready', person=name, create=choice.get('create', False), reason='')
        elif row['holder']:
            key = rec.norm(row['holder'])
            same = [p for p in own if rec.norm(p['name']) == key]
            numbers = ids.get(key, set())
            if len(numbers) > 1:
                row['reason'] = '同名，身份证号不同'
            elif len(same) > 1:
                row['reason'] = '本主体有多个同名人员'
            elif same and numbers and _id_number(same[0]) not in ('', *numbers):
                row['reason'] = '与已有人员身份证号不同'
            elif same:
                row.update(state='ready', person=same[0]['name'])
            elif any(rec.norm(p['name']) == key for p in people):
                row['reason'] = '其他主体已有同名人员'
            else:
                try:
                    row.update(person=component(names.setdefault(key, row['holder'])), state='ready', create=True)
                except ValueError:
                    row['reason'] = '姓名含有不能使用的字符，请填写姓名'
        if row['state'] == 'ready' and row['create']:
            names.setdefault(rec.norm(row['person']), row['person'])
        if row['state'] == 'ready' and row['type'] == '身份证件' and not row['side']:
            row.update(state='choose', reason='没有判断出这是身份证的哪一面，请选择')
    _suggest_backs([r for r in rows if r['side'] == '反面' and r['state'] == 'choose' and not r['choice'].get('later')],
                   rows, own, names)
    _conflicts(rows, own)


def _suggest_backs(backs, rows, own, names):
    """反面没有姓名，只给预选，仍由用户确认。"""
    candidates = {p['name'] for p in own} | set(names.values())
    ready = [r for r in rows if r['state'] == 'ready' and r['type'] == '身份证件']
    have = {r['person'] for r in ready if r['side'] in ('反面', '合图')}
    lacking = {r['person'] for r in ready if r['side'] == '正面'} | {
        p['name'] for p in own if any(d['status'] == '待上传反面' for d in p['documents'].values())}
    lacking -= have
    for row in backs:
        file = rec.norm(row['recognition']['files'][0]['name'])
        named = [n for n in candidates if rec.norm(n) in file]
        pick = named[0] if len(named) == 1 else next(iter(lacking)) if len(lacking) == 1 and len(backs) == 1 else ''
        row['reason'] = '反面没有姓名，请核对'
        if pick:
            row['suggest'] = {'person': pick, 'create': not any(p['name'] == pick for p in own)}


def _conflicts(rows, own):
    people = {p['name']: p for p in own}
    claims = {}
    for row in rows:
        if row['state'] == 'ready':
            for slot in _claims(row):
                claims.setdefault((row['person'], slot), []).append(row)
    for (name, slot), group in claims.items():
        taken = name in people and slot in _occupied(people[name])
        if not taken and len(group) == 1:
            continue
        label = '同一编号的证书' if slot.startswith('证书 ') else slot
        used = max((r for r in group if r['choice'].get('use')), key=lambda r: r['choice']['use'], default=None)
        for row in group:
            if row is used:
                continue
            row.update(state='conflict', replace=taken,
                       reason=f'{name}已有{label}' if taken else f'{name}的{label}有 {len(group)} 份，请选一份')


def view(people):
    rows = plan(records(), people)
    for row in rows:
        del row['number'], row['choice']
    return rows


def cleanup(people):
    """档案已写入、待归记录没来得及删除时，只清理待归记录。"""
    rows = records()
    if left := rows.keys() - {r['id'] for r in plan(rows, people)}:
        discard(rows, left)
    return rows


def confirm(form):
    owner = library.require_owner(form.get('owner'))
    people = manage._records('人员')
    rows = cleanup(people)
    ready = [r for r in plan(rows, people) if r['owner'] == owner and r['state'] == 'ready']
    shown = [manage._mapping(r) for r in form.get('items', [])]
    current = {r['id']: (r['recognition']['version'], r['person'], r['create']) for r in ready}
    if not shown or any(current.get(r.get('id')) != (r.get('version'), r.get('person'), r.get('create')) for r in shown):
        raise ValueError('归人结果已变化，请刷新后重新确认。')
    chosen = {r['id'] for r in shown}
    groups = {}
    for row in ready:
        if row['id'] in chosen:
            groups.setdefault(row['person'], []).append(row)
    out = {'created': [], 'joined': [], 'failed': [], 'review': 0, 'jobs': []}
    for name, group in groups.items():
        try:
            docs = _save(name, group, next((p for p in people if p['name'] == name), None), owner)
        except (ValueError, OSError) as error:
            out['failed'].append({'name': name, 'reason': str(error)})
            continue
        out['created' if group[0]['create'] else 'joined'].append(name)
        out['jobs'] += [intake.job('人员证件', d, name) for d in docs if d['status'] == '识别中']
        out['review'] += sum(d['status'] != '识别中' and not library.recognized(d) for d in docs)
        discard(rows, [r['id'] for r in group])
    return out


def _save(name, group, old, owner):
    person = deepcopy(old) if old else dict(
        name=name, fields={key: name if key == '姓名' else '' for key in manage.PEOPLE_FIELDS}, owner=owner,
        binding=uuid4().hex, scans={}, roles=[], certificates=[], documents={}, cases=[], bio='')
    sources, saved = {}, []

    def keep(row, slot):
        doc = deepcopy(row['recognition'])
        doc.pop('representative')
        doc.update(slot=slot, expected=credentials.expected_types(FRONT if slot == '身份证' else slot))
        file = doc['files'][0]['file']
        path = library_path(FOLDER, file)
        sources[file] = path
        sources[file + '.全文.md'] = intake.sidecar(path)
        return file, doc

    def store(file, doc):
        # 先按人员姓名重新核对，再补空格。
        intake.reverify('人员证件', doc, (FOLDER,), owner, name)
        person['documents'][file] = doc
        intake.fill_person(person, file, doc)
        saved.append(doc)

    def drop(file):
        person['documents'].pop(file, None)

    cards = {r['side']: r for r in group if r['type'] == '身份证件'}
    if both := cards.get('合图'):
        drop(person['scans'].get(FRONT))
        drop(person['scans'].get(BACK))
        file, doc = keep(both, '身份证')
        doc['sameImage'] = True
        doc['files'][0]['side'] = FRONT
        manage._store_card(person['scans'], person['documents'], doc)
        store(file, doc)
    elif cards:
        saved.append(_card(person, cards, sources))
    for row in group:
        if row['type'] == '身份证件':
            continue
        number = row['number']
        if row['type'] in CERTS:
            title = person['scans'].get('职称证书')
            titled = title and number and rec.norm(credentials.values(person['documents'][title]).get('证书编号', '')) == number
            cert = next((c for c in person['certificates'] if number and rec.norm(c['编号']) == number), None)
            if titled or row['type'] in SLOTS and not title and not cert:
                slot = '职称证书'
            else:
                file, doc = keep(row, '证书行')
                if not cert:
                    cert = dict.fromkeys(('名称', '等级', '编号', '有效期至'), '')
                    person['certificates'].append(cert)
                drop(cert.get('扫描件'))
                cert['扫描件'] = file
                store(file, doc)
                continue
        else:
            slot = SLOTS[row['type']]
        file, doc = keep(row, slot)
        drop(person['scans'].get(slot))
        person['scans'][slot] = file
        store(file, doc)
    manage._publish_record('人员', person, old and name, sources, cleanup=True)
    return saved


def _card(person, cards, sources):
    """正反面交给现有流程，传齐后合并识别。"""
    file = next((person['scans'][s] for s in credentials.ID_SIDES if s in person['scans']), None)
    original = person['documents'].pop(file, None)
    if original and original['sameImage']:
        original = None
    pending = {row['recognition']['files'][0]['file']: row['recognition']['files'][0] for row in cards.values()}
    sides = {FRONT if side == '正面' else BACK: row['recognition']['files'][0]['file'] for side, row in cards.items()}
    fresh = {}
    card = credentials.id_card(original, sides, {f: str(library_path(FOLDER, f)) for f in pending}, fresh, same_image=False)
    for entry in card['files']:
        # 沿用待归原件的文件号和原文件名，便于中断后识别出已写入的原件。
        if src := fresh.get(entry['file']):
            entry.update(file=src.name, name=pending[src.name]['name'])
            sources[src.name] = src
    manage._store_card(person['scans'], person['documents'], card)
    return card
