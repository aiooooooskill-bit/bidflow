import { GateBar } from './GateBar.jsx';
import { createElement as h, Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useOtherChoices, OtherChoices } from './SubjectControls.jsx';
import { SourceLocations, sourceIndex } from './SourceLocations.js';

export const organizationLocale = {
  bidderHide: '收起 ▴', agentNone: '不委托（法定代表人亲自签署）', agentSelect: '请选择授权代表',
  agentLabel: '授权代表', saveSettings: '保存项目设置', settingsSaved: '已保存',
  settingsReadOnly: '项目运行中、已归档或已确认终稿时无法修改设置。',
  settingsReset: '修改主体或代表会将已有选材及后续产出移入历史记录。保存后请从进度页继续选材。',
  pickHeading: '{body} 节正文：{absent} 节缺资料（AI 撰写），{blankBody} 节留空，{rewriteBody} 节需按本项目改写；投标人材料 {unresolved} 项没找到',
  pickCopy: '缺资料的正文默认由 AI 按招标要求撰写并加批注。也可以指定资料，或留空后在 Word 里补写。',
  pickConfirm: '确认选用，开始写作', pickWaiting: '正文分节和资料选用完成后，会在这里显示结果。',
  pickAll: '全部 {count}', pickMissing: '缺资料 {count}', pickOriginal: '原件 {count}', pickOriginalLabel: '原件',
  pickRewrite: '需改写 {count}', pickBlank: '留空 {count}',
  pickSection: '节', pickUsed: '采用的资料', pickStatus: '状态', pickSpecify: '指定资料', pickUndo: '撤销',
  pickSpecified: '✓ 已指定',
  pickSuitable: '✓ 适用', pickPartly: '{count} 份需按本项目要求改写',
  pickMissingMaterial: '没有对应资料', pickSample: '资料库为测试样例，递交前替换',
  pickMore: '另 {count} 节 ▾', pickOnlyOnce: '同一份资料全文只放一次，其余位置写“见某节”',
  pickSee: '见“{title}”', pickEmptyFilter: '没有符合筛选条件的节。',
  pickLedger: '对应台账', pickAssessed: 'AI 评估了 {count} 份资料', pickAddReplace: '从资料库添加 / 替换',
  pickPreview: '预览 {id} 原文', pickMoreUnsuitable: '另 {count} 份不适用 ▾',
  pickDialogTitle: '为“{section}”指定资料', pickSearch: '搜索资料名称或内容', pickPreviewShort: '预览',
  pickChoose: '指定 {count} 份', pickNoResults: '没有找到匹配的资料。',
};

const input = 'bf-org-input';
const block = (tag, className, ...children) => h(tag, { className }, ...children);
const button = (label, onClick, className = '', props = {}) => h('button', {
  type: 'button', className: 'bf-button ' + className, onClick, ...props,
}, label);
const textButton = (label, onClick, className = '', props) => button(label, onClick, 'bf-org-link ' + className, props);
const joined = values => values.filter(Boolean).join(' · ');
const stripUnits = text => text.replace(/U\d{4,}/gu, '');

function ledgerRef(no, ledger) {
  return h('span', { className: 'bf-org-ledger-ref', tabIndex: 0, title: stripUnits(ledger.get(no)?.summary ?? '') }, no);
}

function evidenceText(text, { t, ledger, index, preview }) {
  // 模型在评估理由和缺口里也会写引用，把段号交给共用的“位置”组件。
  const tokens = /(R\d{3,}|U\d{4,}(?:\s*[–—-]\s*U\d{4,})?(?:\s*[、，,]\s*U\d{4,})*)/gu;
  return text.split(tokens).map((part, i) => {
    if (!part || i % 2 === 0) return part;
    if (part.startsWith('R')) return h(Fragment, { key: i }, ledgerRef(part, ledger));
    const ids = part.match(/U\d{4,}/gu);
    const range = ids.length === 2 && /[–—-]/u.test(part) ? ids : undefined;
    return h(SourceLocations, { key: i, t, index, preview, refs: ids, range });
  });
}

function useEvidence(t, source, preview) {
  return useMemo(() => ({ t, preview, ledger: new Map((source?.ledger ?? []).map(row => [row.no, row])),
    index: sourceIndex(source ?? { units: [], chapters: [] }) }), [t, source, preview]);
}

function head(t, labels) {
  return h('thead', null, h('tr', null, labels.map(label => h('th', { key: label, scope: 'col' }, t(label)))));
}

export function ProjectFields({ t, subjects, representatives, subject, representative, bidDate, patch, disabled, dateDisabled }) {
  const select = (label, value, update, children) => h('label', { className: 'bf-labeled' }, label,
    h('select', { className: 'bf-input', value, required: true, disabled, onChange: e => update(e.target.value) }, children));
  return h(Fragment, null,
    select('投标主体', subject, subject => patch({ subject }), subjects.length
      ? [!subject && h('option',{key:'',value:'',disabled:true},'请选择投标主体'),...subjects.map(name => h('option', { key: name }, name))] : h('option', { value: '' }, t('noBidder'))),
    select(t('agentLabel'), representative, representative => patch({ representative }), [
      h('option', { key: '', value: '', disabled: true }, t('agentSelect')),
      h('option', { key: 'self', value: '不委托' }, t('agentNone')),
      ...representatives.map(row => h('option', { key: row.id, value: row.id, disabled: !!row.warning },
        joined([row.name || '待核对', row.warning]))),
    ]),
    h('label', { className: 'bf-labeled' }, t('creationDate'), h('input', { className: 'bf-input', type: 'date',
      value: bidDate, disabled: disabled || dateDisabled, onChange: event => patch({ bidDate: event.target.value }) })));
}

export function ProjectSettings({ t, data, busy, mutate }) {
  const [draft, setDraft] = useState({});
  const [saved, setSaved] = useState(false);
  const fields = { subject: data.warnings.投标主体 ? '' : data.subject, representative: data.representative ?? '', bidDate: data.values.日期 ?? '', ...draft };
  const reselect = fields.subject !== data.subject || fields.representative !== data.representative;
  const disabled = !data.editable || busy;
  return h('form', { className: 'bf-card bf-stack bf-new-card bf-settings', onSubmit: e => {
    e.preventDefault();
    const version = data.representatives.find(a => a.id === fields.representative)?.version;
    mutate('chooseBidder', { ...fields, version, revision: data.revision }, () => { setDraft({}); setSaved(true); });
  } },
  h('h2', { className: 'bf-h3' }, t('bidder')),
  h(ProjectFields, { t, ...data, ...fields, disabled, patch: changes => {
    setDraft(old => ({ ...old, ...changes })); setSaved(false);
  } }),
  data.warnings.投标主体 && block('p', 'bf-warn bf-med', data.warnings.投标主体),
  data.warnings.授权代表 && block('p', 'bf-warn bf-med', data.warnings.授权代表),
  !data.editable && block('p', 'bf-muted bf-med', t('settingsReadOnly')),
  data.reselect && reselect && block('p', 'bf-warn bf-med', t('settingsReset')),
  block('div', 'bf-row', h('button', { type: 'submit', className: 'bf-button bf-primary',
    disabled: disabled || !fields.subject || !fields.representative }, t('saveSettings')),
  saved && h('span', { role: 'status', className: 'bf-green' }, t('settingsSaved'))));
}

const blank = row => row.mode === '留空';
const missing = row => !row.no_originals && !row.use.length && !row.refs.length && !blank(row);
const partial = row => row.assess.filter(a => a.verdict === '部分适用' && row.use.includes(a.id));
const rewrite = row => partial(row).length > 0;
const order = row => missing(row) ? 0 : rewrite(row) ? 1 : 2;
const original = row => row.kind === '材料';
const canPreview = kind => kind !== '人员' && kind !== '业绩';
const filters = { all: () => true, missing, rewrite, original, blank };
const sourceRef = ({ id, kind, owner, binding, token }) => ({ id, kind, owner, binding, token });

export function pickCounts(rows) {
  const body = rows.filter(row => !original(row));
  return { ...Object.fromEntries(Object.entries(filters).map(([key, test]) => [key, rows.filter(test).length])),
    body: body.length, absent: body.filter(missing).length, blankBody: body.filter(blank).length,
    rewriteBody: body.filter(rewrite).length };
}

export function PickPage({ t, data, item, route, source, preview, advance, busy, mutate, navigate, openOrganizationModal }) {
  const [filter, setFilter] = useState(data.rows?.some(row => row.id === route?.chapter && original(row)) ? 'original' : 'all');
  const [expanded, setExpanded] = useState(Boolean(route?.chapter || data.rows?.some(row => row.subjectWarnings?.length)));
  const [picked, setPicked] = useState(route?.chapter);
  const [choices, setChoices] = useState({});
  useEffect(()=>{
    if (route?.chapter && data.ready) {
      const target = document.getElementById('bf-pick-source') ?? document.getElementById('bf-picked-row');
      target?.scrollIntoView({block:'center'});
    }
  },[route?.chapter, route?.focusSource, data.ready]);
  const evidence = useEvidence(t, source, preview);
  if (!data.ready) return h('p', { className: 'bf-empty', role: 'status' }, t('pickWaiting'));
  const catalog = new Map(data.catalog.map(item => [item.id, item]));
  const rows = data.rows.filter(filters[filter]).sort((a, b) => order(a) - order(b));
  const shown = expanded ? rows : rows.slice(0, 10);
  const selected = shown.find(row => row.id === picked)
    ?? shown.find(row => !original(row) && rewrite(row)) ?? shown[0];
  const counts = pickCounts(data.rows);
  const edit = (row, mode, extra) => mutate('setPick', { section: row.id, mode, revision: data.revision, ...extra });
  const editable = row => original(row) ? data.editOriginals : data.editable;
  const specify = (row, other = false) => openOrganizationModal({ kind: 'specifyPick', item, method: 'setPick', row,
    other, others:data.others, bidder:data.bidder,
    catalog: data.catalog.filter(item => (item.kind !== '模块') === original(row)), revision: data.revision });
  const title = id => joined([id, catalog.get(id)?.title ?? selected?.placements?.find(p => p.material === id)?.title]).replace(' · ', ' ');
  const open = id => preview({ library: { material: id } });
  const gaps = new Map(data.missingMaterials.map(entry => [entry.id, entry]));
  const proofs = data.rows.filter(row => gaps.has(row.id) || row.resolved);
  function proofCard(row) {
    const entry = gaps.get(row.id) ?? row.resolved;
    const receipt = route?.receipt?.id === row.id ? route.receipt : null;
    const category = receipt?.category ?? entry.category;
    const newlyConfirmed = doc => receipt && !receipt.existing.includes(doc.token);
    const options = data.catalog.filter(doc => doc.kind === category && !row.use.includes(doc.id)
      && (newlyConfirmed(doc) || ((!entry.materialType || !doc.type || doc.type === entry.materialType)
        && !row.assess.some(a => a.id === doc.id && a.verdict === '不适用'))));
    const chosen = options.find(doc => doc.id === choices[row.id])
      ?? options.find(newlyConfirmed) ?? options[0];
    const select = () => {
      const own = row.use.map(id => catalog.get(id)).filter(Boolean);
      edit(row, '指定', { sources: [...own, chosen].map(sourceRef) });
    };
    const upload = () => openOrganizationModal({ kind: 'pickUpload', bidder: data.bidder,
      entry: { ...entry, category }, existing: data.catalog.filter(doc => doc.kind !== '模块').map(doc => doc.token) });
    const canEdit = data.editOriginals && !busy;
    return h('div', { key: row.id, className: 'bf-row bf-proof-card ' + (row.resolved ? 'bf-card' : 'bf-warm') },
      block('div', 'bf-proof-info', block('strong', '', entry.title),
        block('div', 'bf-small bf-secondary', evidenceText(entry.gap, evidence), ' · ',
          textButton('看原文', () => entry.refs.length ? preview({ unit: entry.refs[0], label: entry.title }) : preview()))),
      row.resolved ? h(Fragment, null,
        block('span', 'bf-small bf-green', blank(row) ? '✓ 已留空并批注'
          : '✓ 已选用 ' + row.placements.filter(p => !p.paused).map(p => p.title).join('、')),
        data.editOriginals && textButton('撤销', () => edit(row, '撤销'), '', { disabled: busy }))
        : h(Fragment, null,
          chosen && block('div', 'bf-row bf-proof-choice', '资料库已有：',
            options.length === 1 ? chosen.title : h('select', { className: 'bf-input', value: chosen.id,
              'aria-label': entry.title + '可选材料', disabled: !canEdit,
              onChange: e => setChoices({ ...choices, [row.id]: e.target.value }) },
            options.map(doc => h('option', { key: doc.id, value: doc.id }, doc.title))),
            chosen.expired && block('span', 'bf-source-warning', chosen.expiryWarning),
            chosen.sample && block('span', 'bf-source-warning', t('pickSample')),
            ' · ', textButton('选用', select, '', { disabled: !canEdit })),
          data.editOriginals && h(Fragment, null,
            button('上传到资料库…', upload, '', { disabled: busy || !data.bidder }),
            button('留空并批注', () => edit(row, '留空'), '', { disabled: busy }))));
  }
  function status(row) {
    if (row.no_originals) return block('div', 'bf-org-pick-status',
      block('span', 'bf-pill bf-pill-green', '本组无需原件'), block('div', 'bf-muted', evidenceText(row.no_originals, evidence)));
    if (blank(row)) return block('div', 'bf-org-pick-status', block('span', 'bf-pill bf-pill-amber', '留空并批注'),
      editable(row) && block('div', 'bf-org-status-actions', button(t('pickUndo'), () => edit(row, '撤销'), '', { disabled: busy })));
    const sample = row.use.some(id => catalog.get(id)?.sample);
    if (row.placements?.some(p => p.paused)) return block('span', 'bf-pill bf-pill-amber', '暂停使用，请重新选择');
    if (row.mode === '指定' && row.use.length) return h(Fragment, null, block('div', 'bf-pill bf-pill-green', t('pickSpecified')),
      sample && block('div', 'bf-warn', t('pickSample')));
    if (missing(row)) return block('div', 'bf-org-pick-status',
      !original(row) && block('span', 'bf-pill bf-pill-amber', '缺资料 · AI 撰写'),
      (original(row) || row.gap) && block('span', 'bf-red', row.gap ? evidenceText(row.gap, evidence) : t('pickMissingMaterial')),
      editable(row) && block('div', 'bf-org-status-actions',
        button(t('pickSpecify'), () => specify(row), '', { disabled: busy }),
        !original(row) && button('改为留空并批注', () => edit(row, '留空'), '', { disabled: busy })));
    if (sample) return block('span', 'bf-warn', t('pickSample'));
    const count = partial(row).length;
    return count ? block('span', 'bf-pill bf-pill-amber', t('pickPartly', { count }))
      : block('span', 'bf-pill bf-pill-green', t('pickSuitable'));
  }
  return block('div', 'bf-org',
    h(GateBar, { item, number: 3, detail: t('pickCopy'),
      summary: t('pickHeading', { ...counts, unresolved: gaps.size }) },
    item.gate === 3 && button(t('pickConfirm'), () => advance(item, 3), 'bf-primary', { disabled: busy })),
    block('div', 'bf-row bf-med bf-secondary bf-pick-bidder',
      data.bidder ? h(Fragment, null, block('span', '', '投标人：', block('strong', '', data.bidder.name),
        ' · ', data.representative === '不委托' ? '法定代表人亲自签署' : '授权代表 ' + (data.representative || '待确认'),
        ' · 投标日期 ' + (data.bidDate || '—')),
      block('span', 'bf-small bf-green', '✓ 基本信息已从资料库填入全文')) : '请在项目设置中确认投标主体。',
      textButton('修改…', () => navigate('bidder', item.name), '', { disabled: busy })),
    proofs.length > 0 && block('section', 'bf-stack bf-pick-proofs',
      block('h2', '', '没找到的材料 ', block('span', 'bf-warn', gaps.size)), proofs.map(proofCard)),
    block('div', 'bf-row', block('h2', '', '每节选用的资料'),
    block('div', 'bf-chips', Object.keys(filters).map(key =>
      h('button', { type: 'button', key, 'aria-pressed': filter === key, onClick: () => {
        setExpanded(false); setFilter(key);
      } }, t('pick' + key[0].toUpperCase() + key.slice(1), { count: counts[key] }))))),
    block('div', 'bf-org-columns',
      block('main', 'bf-card bf-pick-list',
        block('div', 'bf-pick-scroll', h('table', { className: 'bf-table' }, head(t, ['pickSection', 'pickUsed', 'pickStatus']),
          h('tbody', null, shown.map(row => h('tr', { key: row.id, id: row === selected ? 'bf-picked-row' : undefined, className: row === selected ? 'bf-org-selected' : '',
            onClick: () => setPicked(row.id) },
          h('th', { scope: 'row' }, button(row.section_title, () => setPicked(row.id), 'bf-org-section-name', { 'aria-pressed': row === selected }),
            block('div', 'bf-table-detail', original(row) ? joined([row.chapter, t('pickOriginalLabel')]) : row.chapter + ' ' + row.chapter_title)),
          h('td', { className: missing(row) || blank(row) ? 'bf-muted' : '' },
            row.placements?.length ? row.placements.map(p => h('div',{key:p.material, id:row === selected && p.material === route?.focusSource ? 'bf-pick-source' : undefined},
              p.title, block('span',p.other || p.paused ? 'bf-source-warning' : 'bf-small bf-muted',' ' + p.label),
              p.expired && block('span','bf-source-warning',p.expiryWarning))) :
            joined([...row.use.map(id => original(row) ? catalog.get(id)?.title ?? id : title(id)),
              ...row.refs.map(ref => title(ref.id) + ' ' + t('pickSee', { title: ref.title.split(' / ').at(-1) }))]) || '—'),
          h('td', null, status(row), subjectWarnings(row))))))),
        !shown.length && block('p', 'bf-org-footer bf-empty', t('pickEmptyFilter')),
        block('div', 'bf-org-footer',
          rows.length > 10 && h(Fragment, null, textButton(expanded ? t('bidderHide') : t('pickMore', { count: rows.length - 10 }),
            () => setExpanded(!expanded), 'bf-org-muted-link', { 'aria-expanded': expanded }), ' · '),
          t('pickOnlyOnce'),
          block('div', 'bf-pick-hint', '缺资料的排在最前；已选好的也请扫一眼，尤其“需按本项目改写”的节。'))),
      selected && h(PickDetails, { key: selected.id, t, row: selected, title, open, catalog, editable: editable(selected),
        evidence, busy, specify: () => specify(selected),
        addOther: data.others?.length && original(selected) ? () => specify(selected,true) : null,
        remove: id => mutate('setPick', { section:selected.id, revision:data.revision, mode:'移除', id }) })));
}

function subjectWarnings(row) {
  return row.subjectWarnings?.map(w => h('div', { key: w.message, className: 'bf-source-warning' },
    w.title + ' · ' + w.message));
}

function PickDetails({ t, row, title, open, catalog, evidence, editable, busy, specify, addOther, remove }) {
  const [unfold, setUnfold] = useState(false);
  const [chosen, setChosen] = useState(null);
  const target = chosen && (row.use.includes(chosen) || row.assess.some(a => a.id === chosen)) ? chosen
    : row.assess.find(a => a.verdict === '部分适用' && row.use.includes(a.id))?.id ?? row.use[0] ?? row.refs[0]?.id
      ?? row.assess.find(a => catalog.has(a.id))?.id;
  const suitable = row.assess.filter(a => a.verdict !== '不适用');
  const unsuitable = row.assess.filter(a => a.verdict === '不适用');
  const reason = row.entries.flatMap(no => evidence.ledger.get(no)?.refs ?? []);
  const ids = row.entries.map((no, i) => h(Fragment, { key: no }, i > 0 && '、', ledgerRef(no, evidence.ledger)));
  const choices = row.use.filter(id => !original(row) && !row.assess.some(a => a.id === id));
  return block('aside', 'bf-card bf-pick-detail',
    block('h3', '', row.section_title),
    subjectWarnings(row),
    block('div', 'bf-muted', ids.length > 0 && h(Fragment, null, t('pickLedger') + ' ', ids, ' · '),
      t('pickAssessed', { count: row.assess.length })),
    reason.length > 0 && h(SourceLocations, { ...evidence, refs: reason }),
    row.placements?.map(p => h('div',{key:p.material,className:'bf-owner-item'},
      p.paused || !canPreview(p.source.kind) ? p.title : textButton(p.title,()=>open(p.material)),
      block('span',p.paused || p.other ? 'bf-source-warning' : 'bf-small bf-muted',p.label),
      p.pages?.length > 0 && block('span','bf-muted bf-small','第 '+p.pages.join('、')+' 页'),
      p.expired && block('span','bf-source-warning',p.expiryWarning),
      editable && textButton('移除',()=>remove(p.material),'',{disabled:busy}))),
    choices.length > 0 && block('div', 'bf-org-judge bf-org-judge-yes',
      choices.map(id => h(Fragment, { key: id },
        button(title(id), () => setChosen(id), 'bf-org-material-title', { 'aria-pressed': target === id }), ' '))),
    (row.gap && !missing(row)) && block('div', 'bf-org-judge bf-org-judge-some', evidenceText(row.gap, evidence)),
    [...suitable, ...unsuitable.slice(0, unfold ? undefined : 1)].map((a, i) =>
      h('div', { key: a.id + ':' + i, className: 'bf-org-judge bf-org-judge-' +
        (a.verdict === '适用' ? 'yes' : a.verdict === '部分适用' ? 'some' : 'no') },
      catalog.has(a.id) ? button(title(a.id), () => setChosen(a.id), 'bf-org-material-title', { 'aria-pressed': a.id === target }) : title(a.id),
      ' · ' + a.verdict,
      catalog.get(a.id)?.expired && block('span','bf-source-warning',catalog.get(a.id).expiryWarning),
      a.reason && block('div', 'bf-org-reason', evidenceText(a.reason, evidence)))),
    unsuitable.length > 1 && textButton(unfold ? t('bidderHide') : t('pickMoreUnsuitable', { count: unsuitable.length - 1 }),
      () => setUnfold(!unfold), 'bf-org-muted-link', { 'aria-expanded': unfold }),
    block('div', 'bf-org-detail-actions',
      editable && addOther && button('添加其他主体的资料',addOther,'',{disabled:busy}),
      editable && button(t('pickAddReplace'), specify, '', { disabled: busy }),
      target && catalog.has(target) && canPreview(catalog.get(target).kind) && button(t('pickPreview', { id: target }), () => open(target), '', { disabled: busy })));
}

export function OrganizationDialog({ t, model, libraryRequest, close, submit, preview, busy, error }) {
  const [query, setQuery] = useState('');
  const choices = useOtherChoices('材料',libraryRequest);
  const catalog = model.other ? choices.rows ?? [] : model.catalog ?? [];
  const [ids, setIds] = useState(() => model.other ? [] :
    [...(model.row?.use ?? []), ...(model.row?.refs.map(ref => ref.id) ?? [])].filter(id=>catalog.some(r=>r.id===id)));
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => { ref.current?.focus(); }, []);
  const title = model.other ? '添加其他主体的资料' : t('pickDialogTitle', { section: model.row.section_title });
  const groups = new Map();
  const term = query.trim().toLocaleLowerCase();
  for (const item of catalog) {
    if (!`${item.id} ${item.category} ${item.title} ${item.search}`.toLocaleLowerCase().includes(term)) continue;
    if (!groups.has(item.category)) groups.set(item.category, []);
    groups.get(item.category).push(item);
  }

  function save(event) {
    event.preventDefault();
    if (original(model.row)) {
      const sources = ids.map(id => sourceRef(catalog.find(r => r.id === id)));
      return submit({ section:model.row.id, mode:model.other ? '添加其他主体' : '指定', sources });
    }
    return submit({ section: model.row.id, mode: '指定', ids });
  }

  return h('div', { className: 'bf-overlay bf-org-overlay', onClick: event => {
    if (event.target === event.currentTarget && !busy) close();
  } }, h('form', { ref, tabIndex: -1, className: 'bf-dialog bf-org-dialog', role: 'dialog', 'aria-modal': !model.showingPreview,
    'aria-labelledby': titleId, onKeyDown: event => {
      if (event.key === 'Escape' && !busy) { event.stopPropagation(); close(); }
    }, onSubmit: save },
  h('h3', { id: titleId }, title),
  h(Fragment, null,
      original(model.row) && block('p','bf-muted', '投标人　' + (model.bidder?.name ?? '未确认')),
      model.other && h(OtherChoices,{others:model.others,choices,change:id=>{setIds([]);setQuery('');choices.change(id);}}),
      h('input', { className: input, value: query, 'aria-label': t('pickSearch'), placeholder: t('pickSearch'),
        onChange: event => setQuery(event.target.value) }),
      block('div', 'bf-org-dialog-label', t('library')),
      block('div', 'bf-org-dialog-list', groups.size ? [...groups].map(([group, items]) =>
        h('section', { key: group, 'aria-label': group },
          block('h4', '', group),
          items.map(item => h('div', { className: 'bf-org-dialog-item', key: item.id },
            h('label', null, h('input', { type: 'checkbox', checked: ids.includes(item.id), disabled: busy || model.other && model.row.use.includes(item.id),
              onChange: event => setIds(event.target.checked ? [...ids, item.id] : ids.filter(id => id !== item.id)) }),
            item.id + ' ' + (item.title.startsWith(group + ' / ') ? item.title.slice(group.length + 3) : item.title)),
            item.expired && block('span','bf-source-warning',item.expiryWarning),
            canPreview(item.kind) && textButton(t('pickPreviewShort'), () => preview({ library: { material: item.id } }), '', { disabled: busy })))))
        : !model.other && block('p', 'bf-muted', t('pickNoResults')))),
  error && h('p', { className: 'bf-alert', role: 'alert' }, error),
  block('div', 'bf-dialog-actions',
    button(t('cancel'), close, 'bf-quiet', { disabled: busy }),
    h('button', { type: 'submit', className: 'bf-button bf-primary',
      disabled: busy || !ids.length },
    model.other ? '加入本项目' : t('pickChoose', { count: ids.length })))));
}
