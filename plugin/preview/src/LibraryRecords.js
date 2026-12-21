import { SubjectSelect } from './SubjectControls.jsx';
import { ReviewEditor, IntakeActions, MultiUpload, searchable } from './LibraryReview.jsx';
import { createElement as h, Fragment, useState } from 'react';
import { btn, card, clean, el, field, input, link, matches,
  personFields, personScans, scanAccept } from './LibraryUI.js';

function ScanActions({ file, label, pending, pick, clear, identity, props }) {
  const { record, busy, choose, setReview, open } = props;
  const name = record?.name;
  const rec = record?.documents[file];
  const action = rec || pending ? '替换' : '上传';
  const remove = () => open({kind:'delete', operation:'personScanDelete',
    form:{name,file,version:rec.version},title:'删除“'+label+'”扫描件？',
    description:'将删除 '+rec.files.length+' 份原件、识别全文和识别结果。人员和证书中已填的值保留。'});
  return el('div','bf-row bf-small',
    pending ? el('span','bf-muted','待保存') : rec && h(IntakeActions,{...props,kind:'人员证件',
      name,file,rec,review:()=>setReview(file)}),
    identity ? h(MultiUpload,{...props,accept:scanAccept,label:action,submit:pick})
      : link(action,()=>choose(scanAccept,upload=>pick(upload.token)),{disabled:busy}),
    pending ? link('撤销选择',clear) : rec && link('删除…',remove,{className:'bf-danger',disabled:busy}));
}

function RecordFields({ t, names, values, put }) {
  return names.map(name => h('label', { key: name, className: 'bf-labeled' }, t(name),
    input(values[name] ?? '', value => put(name, value), {
      required: ['姓名', '项目名称'].includes(name), placeholder: {
        出生年月: '1985-06', 从业年限: t('年'),
      }[name],
    })));
}

function PersonEditor(props) {
  const { t, record, save, cancel, remove, run, api, go, busy, data, profile, move } = props;
  const name = record?.name;
  const [owner, setOwner] = useState(profile?.id);
  const [values, setValues] = useState(record?.fields ?? {});
  const [roles, setRoles] = useState(record?.roles ?? []);
  const [pendingRole, setPendingRole] = useState(null);
  const [certificates, setCertificates] = useState(record?.certificates.length ? record.certificates : [{}]);
  const [bio, setBio] = useState(record?.bio ?? '');
  const [ai, setAi] = useState(false);
  const [scans, setScans] = useState({});
  const [samePage, setSamePage] = useState(false);
  const updateCert = (i, key, value) => setCertificates(old => old.map((row, j) => j === i ? { ...row, [key]: value } : row));
  const put = (key, value) => setValues(old => ({ ...old, [key]: value }));
  const draft = () => run(async () => {
    const result = await api('resumeDraft', { original: name, fields: values, roles, certificates, owner });
    setBio(result.draft);
    setAi(true);
  });
  function addRole() {
    const value = pendingRole?.trim();
    if (value) setRoles(old => [...new Set([...old, value])]);
    setPendingRole(null);
  }
  return h('form', { className: 'bf-card bf-stack bf-lib-person-editor',
    onSubmit: event => {
      event.preventDefault();
      save('personSave', { owner, fields: values, original: name, roles, certificates, bio, scans, samePage });
    } },
  el('div', 'bf-row',
    el('h2', 'bf-h2 bf-grow', clean(name) || t('新增人员')),
    name && btn(t('删除…'), () => remove('personDelete', name), { className: 'bf-danger', disabled: busy }),
    btn(t('cancel'), cancel, { className: 'bf-quiet', disabled: busy }),
    btn(t('save'), null, { type: 'submit', primary: true, disabled: busy })),
  name ? move('人员',record) : h(SubjectSelect,{profiles:data.profiles,value:owner,change:setOwner}),
  el('div', 'bf-lib-person-grid', h(RecordFields, { t, names: personFields, values, put })),
  el('div', 'bf-labeled', t('常任岗位'), el('div', 'bf-row bf-lib-role-box',
    roles.map(role => h('button', { type: 'button', key: role, className: 'bf-pill',
      onClick: () => setRoles(old => old.filter(value => value !== role)),
      'aria-label': t('libRemoveRole', { role }) }, clean(role) + ' ×')),
    pendingRole !== null ? h(Fragment, null, input(pendingRole, setPendingRole,
      { 'aria-label': t('常任岗位'), autoFocus: true, onKeyDown: event => {
        if (event.key === 'Enter') { event.preventDefault(); addRole(); }
        if (event.key === 'Escape') setPendingRole(null);
      } }), link(t('添加'), addRole), link(t('cancel'), () => setPendingRole(null)))
      : link(t('＋ 添加'), () => setPendingRole('')))),
  el('section', 'bf-labeled bf-scroll',
    el('div', 'bf-row', el('b', 'bf-grow', t('资质证书')), link(t('＋ 再加一个'), () => setCertificates(old => [...old, {}]))),
    el('div', 'bf-lib-cert-grid bf-small bf-muted', ['证书名称', '等级', '编号', '有效期至', '扫描件'].map(key =>
      h('span', { key }, t(key)))),
    certificates.map((cert, i) => h('div', { className: 'bf-lib-cert-grid', key: i },
      ['名称', '等级', '编号', '有效期至'].map(key => h('span', { key }, input(cert[key] ?? '', value => updateCert(i, key, value),
        { 'aria-label': t(key === '名称' ? '证书名称' : key), type: key === '有效期至' ? 'date' : 'text' }))),
      el('div','bf-row',
        h(ScanActions,{file:cert.扫描件,label:cert.名称 || '证书',pending:cert.upload,props,
          pick:token=>updateCert(i,'upload',token),clear:()=>updateCert(i,'upload',undefined)}),
        (certificates.length > 1 || Object.values(cert).some(Boolean)) && link('×', () => props.open({
          kind:'delete',title:'移除这条证书？',
          description:cert.扫描件 || cert.upload
            ? '该证书的扫描件会一起删除，保存后生效。'
            : '将从人员资料中移除本行的证书信息，保存后生效。',
          confirm:()=>setCertificates(old=>old.filter((_,j)=>j!==i)),
        }),
          { 'aria-label': t('移除证书') }))))),
  el('section', 'bf-labeled', el('b','',t('证件扫描件')),
    el('div','bf-muted bf-small','一个栏位只放一种证件。身份证可选正反面两张图片，或一份合页图片或 PDF。证件确认后只补空格。'),
    personScans.map((label,i) => {
      const file = record?.scans[label];
      const doc = record?.documents[file];
      return h('div',{className:'bf-row bf-scan-row',key:label},
        el('span','bf-grow',label, doc && doc.files.length>1 ? ' · '+doc.files.length+' 张' : ''),
        i===0 && el('label','bf-small',h('input',{type:'checkbox',checked:samePage,disabled:busy,
          onChange:e=>setSamePage(e.target.checked)}),' 正反面在同一页'),
        h(ScanActions,{file,label,pending:scans[label],identity:i===0,props,
          pick:token=>setScans(old=>({...old,[label]:token})),
          clear:()=>setScans(old=>({...old,[label]:undefined}))}));
    })),
  field(t('履历和业绩概述'), h('textarea', { className: 'bf-input bf-lib-bio', value: bio,
    placeholder: t('直接写，或让 AI 根据下方业绩记录起草'), onChange: event => setBio(event.target.value) })),
  el('div', 'bf-row bf-lib-draft', ai && el('span', 'bf-warn bf-small', t('AI 草稿，需核对')),
    btn(t('让 AI 起草'), draft, { small: true, disabled: busy || !values['姓名']?.trim() })),
  el('section', 'bf-labeled', el('b', '', t('参与过的业绩')),
    record?.cases.map(item => h('div', { key: item }, link(clean(data.cases.find(c=>c.name===item)?.fields.项目名称 || item), () => go('cases', { record: item })))),
    el('div', 'bf-muted', t('从'), ' ', link(t('业绩'), () => go('cases')), ' ', t('里关联，团队表的“类似业绩”会自动带出。'))));
}

export function PeoplePage(props) {
  const { t, data, route, go, open, choose, run, api, busy, reload } = props;
  const [review,setReview] = useState(null);
  const [query, setQuery] = useState('');
  const [editRevision, setEditRevision] = useState(0);
  const cancel = () => {
    setEditRevision(old => old + 1);
    go('people');
  };
  const record = route.record === '' ? null : data.people.find(row => row.name === route.record) ?? data.people[0];
  if (record?.documents[review]) return h(ReviewEditor,{...props,kind:'人员证件',name:record.name,
    rec:record.documents[review],close:()=>setReview(null)});
  const rows = data.people.filter(row => matches(query, row.name, row.fields['职称'], ...row.roles, ...Object.values(row.documents).filter(r=>r.status.startsWith('已确认')).map(searchable),
    ...row.certificates.map(cert => cert['名称'])));
  const save = (operation, payload) => run(async () => {
    const saved = await api(operation, payload);
    await reload();
    go('people', { record: saved.name, subject:data.profiles.find(p=>p.id===payload.owner).name });
  });
  const remove = (operation, name) => open({ kind: 'delete', operation, form: { name }, title: t('libDeleteNamed', { name }),
    description:'将删除人员档案、全部证件扫描件、识别全文和识别结果，并解除业绩关联。',
    after: () => go('people', { record: '' }) });
  return el('div', 'bf-lib-columns',
    el('aside', 'bf-stack bf-med bf-lib-people-side',
      card(h('div', { className: 'bf-labeled' }, input(query, setQuery, {
        type: 'search', 'aria-label': t('搜索人员'), placeholder: t('搜索姓名、岗位、证书'),
      }),
      !data.people.length && el('div', 'bf-empty',
        t('还没有人员。'), h('br'), t('项目团队表、人员证件都从这里取。')),
      data.people.length > 0 && !rows.length && el('div', 'bf-empty', '没有匹配的人员。'),
      rows.map(row => h('button', { key: row.name, type: 'button', className: 'bf-button bf-quiet bf-lib-nav-item' +
        (record?.name === row.name ? ' bf-tab-on' : ''), onClick: () => go('people', { record: row.name }) },
      clean([row.name, row.fields['职称']].filter(Boolean).join(' · ')),
      el('span', 'bf-small bf-muted', clean(row.roles.join('、'))))),
      btn(t('＋ 新增人员'), () => go('people', { record: '' })),
      btn(t('从花名册 Excel 导入'), () => choose('.xlsx', async upload => {
        const rows = await api('rosterPreview', { upload: upload.token });
        open({ kind: 'roster', upload, rows });
      }), { disabled: busy || !props.profile }),
      el('div', 'bf-small bf-muted', t('在项目里补填人员时勾选“存入资料库”，也会自动建到这里。'))))),
    h(PersonEditor, { ...props, record, save, cancel, remove, setReview,
      key: [record?.name ?? 'new', route.libraryRevision, editRevision, ...Object.values(record?.documents ?? {}).map(doc=>doc.status)].join(':') }));
}
