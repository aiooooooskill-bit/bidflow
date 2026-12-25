import { createElement as h, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { OwnerDialog, SubjectBar, SubjectSelect } from './SubjectControls.jsx';
import { ModulePage } from './LibraryModule.js';
import { DocumentsPage } from './LibraryDocuments.js';
import { CasesPage } from './LibraryCases.jsx';
import { PeoplePage } from './LibraryRecords.js';
import { ProfilePage } from './ProfilePage.jsx';
import { AgentPage } from './Representatives.jsx';
import { btn, card, checkFile, clean, defaultGroup, el, field, groupsOf, grow, head, input, LibraryDialog, link, matches,
  option, personFields, pill, select, Thumbnail, wordAccept } from './LibraryUI.js';

const labels = { profile: '公司档案', modules: '方案模块', docs: '资质证件', finance: '财务报表', people: '人员', cases: '业绩', agents: '授权代表' };
const subtitles = {
  modules: '投标人素材由所有项目共用，供项目设置、③ 资料选用、④ 补填和原件章节使用。',
  profile: '投标人素材在这里独立维护，所有项目共用。',
  docs: '按主体管理资质与财务原件，核对通过后可供项目选用。',
  people: '人员归属当前主体，证件上的持证人须与人员姓名一致。',
  agents: '所有主体共用。新建项目时选授权代表，团队人员另行登记。',
  cases: '按主体管理业绩。核对合同乙方并勾选采纳后，可用于业绩表和业绩证明。',
};
const format = value => new Intl.NumberFormat('zh-CN').format(value);
const number = value => value >= 10000 ? format(Math.round(value / 1000) / 10) + ' 万' : format(value);

function LibraryTabs({ t, data, route, go }) {
  const active = data.profiles.find(row => row.name === route.subject) ?? data.profiles[0];
  const counts = { profile: Object.keys(active?.fields ?? {}).length, modules: data.modules.length,
    docs: data.qualifications.length, finance: data.finance.length, people: data.people.length, cases: data.cases.length,
    agents: data.agents.length };
  return h('nav', { className: 'bf-flow', 'aria-label': t('资料类型') }, Object.entries(labels).map(([tab, label]) => {
    const current = tab === (route.tab === 'module' ? 'modules' : route.tab);
    return h('a', { key: tab, href: '#' + (tab === 'finance' ? 'bf-lib-finance' : 'bf-lib-' + tab),
      'aria-current': current ? 'page' : undefined,
      onClick: event => { event.preventDefault(); go(tab); } }, t(label) + ' ' + counts[tab]);
  }));
}

function ModuleList({ t, data, groups, group, go, preview, replace, removeGroup, busy }) {
  const [query, setQuery] = useState('');
  const selected = groups.find(entry => entry.name === group) ?? groups[0];
  const all = selected?.rows ?? [];
  const rows = all.filter(row => matches(query, row.title, row.usage, row.source));
  const emptyUsage = t('还没人填（填了资料选用会更准）');
  const sources = [...new Set(all.map(row => row.source).filter(Boolean))];
  const years = [...new Set(data.finance.map(row => row.year).filter(Boolean))].sort().join('、');
  const pictures = ['营业执照', 'ISO9001', 'ISO27001'].map(title =>
    data.qualifications.find(row => row.title.startsWith(title))).filter(Boolean);
  for (const row of data.qualifications) {
    if (pictures.length >= 3) break;
    if (!pictures.includes(row)) pictures.push(row);
  }
  const other = data.qualifications.filter(row => !pictures.includes(row));
  return el('div', 'bf-lib-columns',
    h('nav', { className: 'bf-stack bf-lib-nav bf-lib-groups', 'aria-label': t('模块分组') },
      groups.map(entry => h('button', { key: entry.name, type: 'button', className: 'bf-button bf-quiet bf-lib-nav-item' +
        (entry === selected ? ' bf-tab-on' : ''), onClick: () => { setQuery(''); go('modules', { group: entry.name }); } },
      clean(entry.name), el('span', entry !== selected ? 'bf-muted' : '', entry.rows.length)))),
    el('main', 'bf-card bf-lib-module-list',
      el('div', 'bf-row bf-lib-module-bar',
        el('h2', 'bf-h2', clean(selected?.name) || t('方案模块')),
        all.length > 0 && el('span', 'bf-small bf-muted',
          sources.length > 0 && t('libModuleOrigin', { sources: sources.join('、') }) + ' · ',
          t('libGroupStats', { count: all.length, words: number(all.reduce((sum, row) => sum + row.words, 0)),
            images: all.reduce((sum, row) => sum + row.images, 0) })),
        grow(),
        input(query, setQuery, { className: 'bf-search', type: 'search', 'aria-label': t('搜索模块'), placeholder: t('搜索模块') }),
        selected && el('div','bf-row',btn(t('替换 Word'), () => replace(selected.name), { disabled: busy }),
          btn(t('删除本组'), () => removeGroup(selected.name, all.length), { disabled: busy, className:'bf-danger' }))),
      el('div', 'bf-scroll',
        h('table', { className: 'bf-table bf-lib-modules-table' },
          head([t('模块'), t('字数'), t('图片'), t('适用场景')], [40, 12, 10, 38]),
          h('tbody', null, rows.map(row => {
            const show = () => go('module', { id: row.id, group: row.group });
            return h('tr', { key: row.id },
              h('th', { scope: 'row' }, link(clean(row.title), show, { className: 'bf-lib-ink' })),
              h('td', null, format(row.words)), h('td', null, row.images),
              h('td', null, el('div', row.usage ? '' : 'bf-lib-usage',
                row.usage ? clean(row.usage) : h('span', { className: 'bf-empty', title: emptyUsage }, emptyUsage),
                ' ', link(t('编辑'), show))));
          }), !rows.length && h('tr', null, h('td', { colSpan: 4, className: 'bf-empty' },
            t(query ? '没有匹配的模块。' : '还没有方案模块。'))))))),
    el('aside', 'bf-stack bf-med bf-lib-overview-side',
      card(el('div', 'bf-row', el('h3', 'bf-h3', link(t('资质证件'), () => go('docs'), { className: 'bf-lib-ink' })),
        data.qualifications.some(row => row.sample) && pill(t('测试样例'), 'bf-pill-amber')),
      el('div', 'bf-lib-mini-thumbs', pictures.map(row => h(Thumbnail, { key: row.file, t, portrait: true,
        title: clean(row.title), asset: { kind: row.kind, file: row.file, version: row.version }, preview }))),
      other.length > 0 && el('div', 'bf-small bf-muted', t('libOtherQualifications', { names: clean(other.map(row => row.title).join('、')) })),
      data.qualifications.some(row => row.sample) && el('div', 'bf-small bf-muted', t('带水印的测试图，递交前替换为真实扫描件。'))),
      card(el('div', 'bf-row', el('h3', 'bf-h3', link(t('财务报表'), () => go('finance'), { className: 'bf-lib-ink' })),
        data.finance.some(row => row.sample) && pill(t('测试样例'), 'bf-pill-amber')),
      years && el('div', '', t('libFinanceYears', { years }))),
      card(el('h3', 'bf-h3', link(t('人员'), () => go('people'), { className: 'bf-lib-ink' })),
        !data.people.length && el('div', 'bf-empty', t('还没有人员资料。在 ④ 补填时勾选“存入资料库”，项目负责人、实施团队就会存进来，下次直接选。')),
        link(t('去人员库 ›'), () => go('people')))));
}

export function DocumentDialog({ t, model, common, execute, profiles, profile }) {
  const [owner, setOwner] = useState(profile?.id);
  const { file, row } = model;
  const [kind, setKind] = useState(model.category ?? '资质');
  const [title, setTitle] = useState(row?.title ?? file.name.replace(/\.[^.]+$/u, ''));
  return h(LibraryDialog, { t, ...common, title: t(row ? '替换' : '上传证件或报表'),
    submitLabel: '上传并识别', disabled: !owner,
    submit: () => execute('documentSave', { kind, owner, file: row?.file, binding: row?.binding, upload: file.token, title }) },
  el('div', 'bf-muted', clean(file.name)),
  h(SubjectSelect, { profiles, value: owner, change: setOwner }),
  row?.owner && el('div','bf-notice','原件替换后，已选用它的项目将暂停使用，请重新选择。'),
  !model.category && field(t('类型'), select(kind, setKind, ['资质','财务'].map(value => option(value)))),
  field(t('名称'), input(title, setTitle, { required: true })));
}

function RosterDialog({ t, model, common, execute, profile }) {
  const [selected, setSelected] = useState(() => Object.fromEntries(model.rows.map(row => [row.row, row.exists ? '跳过' : '导入'])));
  const fields = personFields.filter(key => model.rows.some(row => row.fields[key]));
  return h(LibraryDialog, { t, ...common, title: t('从花名册 Excel 导入'), submitLabel: t('导入'),
    disabled: !Object.values(selected).some(value => value !== '跳过'),
    submit: () => execute('rosterImport', { owner: profile.id, upload: model.upload.token, selections: selected }) },
  profile.name && el('div', 'bf-muted', '所属主体　' + profile.name),
  el('div', 'bf-scroll', h('table', { className: 'bf-table' },
    head([t('选用'), ...fields.map(key => t(key)), t('操作')]),
    h('tbody', null, model.rows.map(row => h('tr', { key: row.row },
      h('td', null, h('input', { type: 'checkbox', 'aria-label': clean(row.fields['姓名']),
        checked: selected[row.row] !== '跳过', onChange: event => setSelected({
          ...selected, [row.row]: event.target.checked ? row.exists ? '覆盖' : '导入' : '跳过',
        }) })),
      fields.map(key => h('td', { key }, clean(row.fields[key]))),
      h('td', null, row.exists ? select(selected[row.row], value => setSelected({ ...selected, [row.row]: value }),
        [option('覆盖', t('覆盖同名人员')), option('跳过', t('跳过'))], { 'aria-label': t('同名人员处理') }) : null))))),
    !model.rows.length && el('p', 'bf-empty', t('首张工作表没有人员。'))));
}

function ProfileImportDialog({ t, model, common, execute }) {
  const [selected, setSelected] = useState(() => new Set(model.rows.map(row => row.field)));
  const rows = model.rows.filter(row => selected.has(row.field));
  return h(LibraryDialog, { t, ...common, title: t('导入 Word 资料'), submitLabel: t('save'), disabled: !rows.length,
    submit: () => execute('profileSave', { subject: model.subject,
      fields: Object.fromEntries(rows.map(row => [row.field, row.value])),
      expected: Object.fromEntries(rows.map(row => [row.field, row.current])),
    }) },
  model.rows.length > 0 ? el('div', 'bf-scroll', h('table', { className: 'bf-table' },
    head([t('选用'), t('字段'), t('新值'), t('现值')]),
    h('tbody', null, model.rows.map(row => h('tr', { key: row.field },
      h('td', null, h('input', { type: 'checkbox', 'aria-label': row.field,
        checked: selected.has(row.field), onChange: event => {
          const next = new Set(selected);
          if (event.target.checked) next.add(row.field);
          else next.delete(row.field);
          setSelected(next);
        } })),
      h('th', { scope: 'row' }, row.field), h('td', null, clean(row.value)), h('td', null, clean(row.current)))))))
    : el('p', 'bf-empty', t('没有抽取到与现值不同的档案字段。')));
}

export function LibraryPage({ t, route, navigate, request, upload, preview, reader, snapshot, initialModule, registerModal }) {
  const tab = route.tab ?? 'modules';
  const [assignment, setAssignment] = useState(null);
  const [snapshotData, setData] = useState(snapshot ?? null);
  const [record, setRecord] = useState(initialModule ?? null);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [pollFailed, setPollFailed] = useState(0);
  const inputFile = useRef(null);
  const uploadAction = useRef(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const previousTab = useRef(tab);
  const active = snapshotData?.profiles.find(row => row.name === route.subject) ?? snapshotData?.profiles[0];
  const missing = [];
  const data = snapshotData && { ...snapshotData };
  if (data) {
    data.peopleIntake = data.peopleIntake.filter(r=>r.owner===active?.id);
    data.licenseDrafts = data.licenseDrafts.filter(d=>!d.owner || d.owner===active?.id);
    const ids = new Set(data.profiles.map(p => p.id));
    for (const [key, kind] of Object.entries({qualifications:'资质', finance:'财务', cases:'业绩', people:'人员'})) {
      data[key] = data[key].filter(row => {
        if (!ids.has(row.owner)) missing.push({kind, row});
        return active && row.owner === active.id;
      });
    }
  }
  const groups = useMemo(() => groupsOf(data?.modules ?? []), [snapshotData]);
  const group = route.group ?? defaultGroup(groups);
  const onOpen = value => { if (mounted.current) { setError(''); setDialog(value); } };
  const close = () => { setError(''); setDialog(null); };
  const go = (tab, detail = {}) => {
    if (!mounted.current) return;
    close();
    setAssignment(null);
    navigate('library', undefined, { tab, subject:active?.name, libraryRevision: revision, ...detail });
  };
  const reload = async () => {
    setData(await request('snapshot', {}));
    setRevision(old => old + 1);
  };

  useEffect(() => {
    mounted.current = true;
    if (!snapshot) {
      const abort = new AbortController();
      request('snapshot', {}, abort.signal).then(setData)
        .catch(error => { if (!abort.signal.aborted) setError(error.message); });
      return () => { mounted.current = false; abort.abort(); };
    }
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    registerModal?.(Boolean(dialog));
    return () => registerModal?.(false);
  }, [dialog, registerModal]);
  useEffect(() => {
    if (previousTab.current !== tab) {
      setError('');
      setDialog(null);
      previousTab.current = tab;
    }
  }, [tab, data !== null]);
  useEffect(() => {
    if (tab !== 'module' || !route.id || initialModule?.id === route.id) return;
    const abort = new AbortController();
    request('module', { id: route.id }, abort.signal).then(setRecord)
      .catch(error => { if (!abort.signal.aborted) setError(error.message); });
    return () => abort.abort();
  }, [tab, route.id]);

  useEffect(() => {
    if (!data || busy) return;
    if (![...data.cases, ...data.qualifications, ...data.finance, ...data.licenseDrafts,
        active?.legal?.recognition, ...data.agents.map(r=>r.recognition), ...data.peopleIntake.map(r=>r.recognition),
        ...data.people.flatMap(p => Object.values(p.documents))].some(row => row?.status === '识别中')) return;
    const controller = new AbortController();
    const timer = setTimeout(() => request('snapshot', {}, controller.signal).then(fresh => {
      if (controller.signal.aborted) return;
      setData(fresh);
      if (pollFailed) { setPollFailed(0); setError(''); }
    }).catch(e => {
      if (controller.signal.aborted) return;
      setError(e.message);
      setPollFailed(old => old + 1);   // 一次失败后继续轮询，恢复后自动更新
    }), 2500);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [snapshotData, busy, active?.id, pollFailed]);

  async function run(work) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (error) {
      if (mounted.current) setError(error.message);
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function choose(accept, action, files) {
    if (inFlight.current) return;
    if (files) return sendFile(files, accept, action);
    const element = inputFile.current;
    uploadAction.current = action;
    element.accept = accept;
    element.value = '';
    element.click();
  }

  function sendFile(files, accept, next) {
    if (!files.length || !next) return;
    return run(async () => {
      if (files.length !== 1) throw Error('请一次上传一个文件。');
      const file = files[0];
      checkFile(file, accept);
      const result = await upload(file);
      if (mounted.current) await next(result, file);
    });
  }

  async function importModules(file, confirmation, importGroup) {
    const result = await request('moduleImport', { upload: file.token, group: importGroup, confirmation });
    if (result.confirmation) onOpen({ kind: 'moduleImport', file, ...result });
    else { await reload(); go('modules', { group: result.group }); }
  }

  const move = (category, row, label = '改归主体') => link(label, () => onOpen({ kind:'owner', category, row }),
    { disabled:busy || !active });
  const removeDocument = row => onOpen({kind:'delete',operation:'documentDelete',
    form:{kind:row.kind,file:row.file,binding:row.binding},title:t('libDeleteNamed',{name:row.title}),
    description:'将删除原件 '+(row.recognition?.files.length || 1)+' 个、识别全文和索引条目。'+
      (['营业执照','开户许可证 / 基本存款账户信息'].includes(row.type)?'公司档案中已写入的值保留。':'')+
      '已选用它的项目会提示“资料已删除，请重新选择”。',
    after:()=>go(tab)});
  const context = { t, data, removeDocument, profile:active, move, key:route.newSubject ? 'newSubject' : tab + active?.id, route: { ...route, tab, libraryRevision: revision }, go, open: onOpen, choose,
    preview, reader, upload, run, api: request, reload, busy };
  const heading = tab === 'module' ? 'profile' : tab === 'finance' ? 'docs' : tab;
  const common = { close, busy, error };
  const execute = (operation, form, done) => run(async () => {
    const saved = await request(operation, form);
    if (done && done(saved) === false) return;
    await reload();
    if (dialog?.after) dialog.after(saved);
    else if (operation === 'assignOwner') {
      setAssignment({ row:dialog.row, kind:form.kind, owner:form.owner });
    } else if (form.owner && !operation.endsWith('Delete')) {
      const subject = data.profiles.find(p => p.id === form.owner).name;
      go(operation === 'documentSave' ? (form.kind === '资质' ? 'docs' : 'finance') : tab, {subject, ...(operation==='documentSave' && form.kind==='财务' ? {record:saved.file} : {})});
    }
    close();
  });
  const currentModule = route.id ? record?.id === route.id ? record : null
    : { title: '', group, usage: '', body: '', words: 0, images: 0 };
  const errorMessage = error && !dialog && h('p', { className: 'bf-alert', role: 'alert' }, error);
  return h(Fragment, null,
    h('input', { ref: inputFile, type: 'file', hidden: true,
      onChange: e => sendFile(e.target.files, e.target.accept, uploadAction.current) }),
    h('div', { className: 'bf-stack bf-lib-content', inert: dialog ? true : undefined },
    el('div', 'bf-lib-heading',
      el('div', 'bf-lib-heading-copy',
        el('h1', 'bf-h1', t('library')),
        tab !== 'finance' && el('p', 'bf-med bf-muted', t(subtitles[heading]))),
      tab === 'modules' && btn(t('导入 Word 方案'), () => choose(wordAccept, file => importModules(file)), { primary: true, disabled: busy }),
      tab === 'profile' && !route.newSubject && !route.draftFile && btn(t('导入 Word 资料'), () => choose(wordAccept, async file => {
        const subject = active.name;
        const rows = await request('profileExtract', { upload: file.token, subject });
        onOpen({ kind: 'profileImport', rows, subject, after: saved => go('profile', { subject: saved.subject }) });
      }), { disabled: busy || !active }),
      tab === 'module' && btn(t('＋ 新建模块'), () => go('module', { group: currentModule?.group ?? group }))),
    data && h(LibraryTabs, { t, data, route: { ...route, tab }, go }),
    data && ['docs','finance','people','cases'].includes(tab) && h(SubjectBar, { ...context, key:'subjects', missing, assignment }),
    errorMessage,
    !data ? !error && el('p', 'bf-muted', t('loading'))
      : tab === 'profile' ? h(ProfilePage, context)
        : tab === 'agents' ? h(AgentPage, context)
        : tab === 'docs' || tab === 'finance' ? h(DocumentsPage, context)
          : tab === 'people' ? h(PeoplePage, context)
            : tab === 'cases' ? h(CasesPage, context)
              : tab === 'module' ? currentModule && h(ModulePage, { ...context, groups, record: currentModule,
                key: [currentModule.id, currentModule.revision, route.libraryRevision].join(':'),
                back: () => go('modules', { group: currentModule.group }),
                save: payload => run(async () => {
                  const saved = await request('moduleSave', payload);
                  const fresh = await request('module', saved);
                  setRecord(fresh);
                  await reload();
                  go('module', { id: fresh.id, group: fresh.group });
                }),
                remove: row => onOpen({ kind: 'delete', operation: 'moduleDelete', form: { id: row.id, revision: row.revision },
                  title: t('libDeleteNamed', { name: row.title }),
                  description: t('libDeleteModule'), after: () => go('modules', { group: row.group }) }),
              })
                : h(ModuleList, { t, data, groups, group, go, preview, busy,
                  replace: name => choose(wordAccept, file => importModules(file, undefined, name)),
                  removeGroup: (name, count) => onOpen({ kind: 'delete', operation: 'moduleGroupDelete', form: { group: name },
                    title: t('libDeleteNamed', { name }), description: t('libDeleteGroup', { count }),
                    after: () => go('modules', { group: undefined }) }) })),
    dialog?.kind === 'owner' ? h(OwnerDialog, {t, model:dialog, profiles:data.profiles, common, execute})
      : dialog?.kind === 'document' ? h(DocumentDialog, { t, model: dialog, common, execute, profile:active, profiles:data.profiles })
        : dialog?.kind === 'roster' ? h(RosterDialog, { t, model: dialog, common, execute, profile:active })
          : dialog?.kind === 'profileImport' ? h(ProfileImportDialog, { t, model: dialog, common, execute })
            : dialog?.kind === 'moduleImport' ? h(LibraryDialog, { t, ...common, title: t('覆盖导入'),
              submitLabel: t('覆盖导入'), submit: () => run(() => importModules(dialog.file, dialog.confirmation, dialog.group)) },
            t('libOverwriteGroup', { group: dialog.group, count: dialog.edited.length, names: dialog.edited.join('、') }))
              : dialog?.kind === 'delete' && h(LibraryDialog, { t, ...common, title: dialog.title, submitLabel: t('删除'), danger: true,
                submit: () => {
                  if (!dialog.confirm) return execute(dialog.operation, dialog.form);
                  dialog.confirm();
                  close();
                } }, el('div','bf-med',dialog.description),
                !dialog.confirm && el('div','bf-muted bf-small','直接从本机删除，不能恢复。')));
}
