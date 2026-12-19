import { MoreMenu } from './MoreMenu.jsx';
import { createElement as h, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { GateBar } from './GateBar.jsx';
import { SourceLocations, sourceIndex } from './SourceLocations.js';

export const outlineLocale = {
  outlineTitle: '响应文件 {volumes} 卷 {chapters} 章，按招标文件{heading}格式编排。',
  outlineCounts: '{total} 条台账：', outlinePending: '{count} 条没有去向', outlineReviewed: '，{count} 条交给逐条审查。',
  outlineConfirm: '确认目录，继续',
  outlineConfirmHint: '确认目录时，{rest}{count} 条会自动交给逐条审查。',
  outlineUnresolved: '其中 {count} 条因任务放弃待核对。未改判的条目会在⑤列为待人工核对。',
  outlineIncomplete: '任务放弃，待核对',
  outlineWaiting: '条目归章完成后可查看响应文件目录。',
  outlineLocked: '目录已锁定，正文分节已开始，仅可查看。',
  outlineVolume: '第{number}卷 {name}', outlineChapterCount: '{count} 章',
  outlineChapters: '章节', outlineForm: '写法', outlineEntries: '条目', outlineActions: '操作',
  outlineSections: '正文 · {count} 节', outlineOriginal: '附证照原件', outlineSelf: '自拟',
  outlinePrice: '按招标格式 · 报价留空', outlineFormat: '按招标格式',
  outlineAdd: '＋ 新增章节', outlineAddTitle: '新增章节', outlineNewTitle: '新章节名称', outlineAddSave: '添加',
  outlineDrag: '调整 {chapter} 的位置，可拖动或使用上下方向键',
  outlineRename: '改名…', outlineRenameTitle: '改名', outlineUp: '上移', outlineDown: '下移',
  outlineMove: '移动条目到…', outlineDelete: '删除章节…', outlineDeleteButton: '删除章节',
  outlineDeleteTitle: '删除 {chapter}？',
  outlineDeleteCopy: '这一章的 {count} 条台账{entries}会移到“没有去向”，需要你重新分配。后面的章节编号顺延前移。',
  outlineDeleteEmpty: '删除后，后面的章节编号顺延前移。',
  outlineDetails: '含 {count} 条台账条目。',
  outlineUnassigned: '没有去向的条目', outlineOther: '全文格式要求', outlineSkipped: '不响应', outlineReason: '不响应理由',
  outlineNoDestination: '没有去向', outlineReview: '交给逐条审查', outlineReviewAll: '全部交给逐条审查',
  outlineCount: '{count} 条', outlineCollapse: '收起 ▴', outlineSpecify: '指定到某一章',
  outlineDestination: '去向', outlineChooseDestination: '选择去向…', outlineReassign: '改判…',
  outlineSource: '看原文', outlineMore: '再显示 {count} 条 ▾',
  outlineMoveTitle: '移动条目 · {chapter}', outlineSelectEntries: '要移动的条目', outlineMoveTo: '移到',
  outlineMoveCount: '移动 {count} 条', outlineReviewAllTitle: '将 {count} 条全部交给逐条审查？',
  outlineReviewAllCopy: '这些条目由逐条审查核对，不写进文件。',
  outlineAdjust: '让 AI 按意见调整…', outlineAdjustTitle: '让 AI 按意见调整目录',
  outlineAdjustCopy: '只调整章节结构和条目归属，调整前的目录保留，可撤销。',
  outlineAdjustOpinion: '你的意见', outlineAdjustStart: '开始调整', outlineAdjusting: '正在按意见调整目录…',
  outlineAdjusted: '已按意见调整：{chapters}', outlineAdjustedOther: '目录与条目去向',
  outlineAdjustFailed: '目录调整未完成，已保留调整前的目录。',
  outlineAdjustResume: '继续调整', outlineUndo: '撤销这次调整',
};

const writingForms = ['正文', '模板', '报价', '原件'];
const buckets = Object.freeze({ other: 'outlineOther', skipped: 'outlineSkipped', review: 'outlineReview', unassigned: 'outlineNoDestination' });
const typeColors = { 废标: 'red', 递交: 'amber' };

function block(tag, className, ...children) {
  return h(tag, { className }, ...children);
}

function button(label, onClick, { className = '', ...props } = {}) {
  return h('button', { type: 'button', className: 'bf-button ' + className, onClick, ...props }, label);
}

function textButton(label, onClick, props = {}) {
  return button(label, onClick, { ...props, className: 'bf-outline-link' });
}

function chapterLabel(c) {
  return c.id + ' ' + c.title;
}

function entryNumber(row) {
  return h('span', { className: 'bf-outline-number', title: row.summary }, row.no);
}

function entryCopy(row) {
  return h(Fragment, null, row.types.map(type => h('span', {
    key: type, className: 'bf-pill' + (typeColors[type] ? ' bf-pill-' + typeColors[type] : ''),
  }, type)), row.summary);
}

function destinations(t, chapters, exclude, special = Object.keys(buckets)) {
  return [...chapters.filter(c => c.id !== exclude).map(c => [c.id, chapterLabel(c)]),
    ...special.map(key => [key, t(buckets[key])])];
}

function select(t, label, options, props, placeholder = 'outlineChooseDestination') {
  return h('select', { className: 'bf-input bf-outline-input', 'aria-label': t(label), ...props },
    h('option', { value: '', disabled: true }, t(placeholder)),
    options.map(([value, text]) => h('option', { key: value, value }, text)));
}

function writing(t, c, sections) {
  if (c.form === '原件') return t('outlineOriginal');
  if (c.form === '报价') return t('outlinePrice');
  if (c.form === '模板') return t('outlineFormat');
  return sections[c.id] ? t('outlineSections', { count: sections[c.id] }) : t('outlineSelf');
}

function skipReason(t, data, no, chapters) {
  const reason = data.skip_reasons[no];
  if (!reason) return null;
  const refs = new Set(reason.match(/(?<![A-Za-z0-9])R\d{3,}(?![A-Za-z0-9])/gu));
  return block('div', 'bf-outline-reason',
    block('div', '', t('outlineReason') + ' · ' + reason),
    [...refs].map(ref => {
      const actual = chapters.filter(c => c.entries.includes(ref)).map(chapterLabel);
      return h('div', { key: ref }, ref + ' 当前归章 · ' + (actual.join('、') || '未归章'));
    }));
}

export function OutlinePage({ t, data, source, item, advance, preview, busy, mutate, openOutlineModal }) {
  const index = useMemo(() => sourceIndex(source), [source]);
  const ledger = useMemo(() => new Map(data.ledger.map(row => [row.no, row])), [data.ledger]);
  const [picked, setPicked] = useState(null);
  const [cards, setCards] = useState({ unassigned: 10, skipped: 10, other: 0 });
  const [saved, setSaved] = useState(null);
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(null), 2500);
    return () => clearTimeout(timer);
  }, [saved]);
  const [drag, setDrag] = useState(null);
  const [drop, setDrop] = useState(null);
  const main = useRef(null);
  const focusChapter = useRef(null);
  useEffect(() => {
    if (!focusChapter.current) return;
    main.current?.querySelector(`button[data-chapter="${focusChapter.current}"]`)?.focus();
    focusChapter.current = null;
  }, [data.revision]);
  const columns = data.volumes.flatMap(v => v.chapters);
  const selected = columns.find(c => c.id === picked);
  const rowsFor = nos => [...new Set(nos)].map(no => ledger.get(no)).filter(Boolean);
  const review = data.adjustment;
  const adjusting = review?.status === 'running';
  const canResume = adjusting && item.run?.state !== 'running' && !item.run?.draining;
  const disabled = busy || adjusting || !data.editable || item.meta.archived;
  const send = (method, form = {}, after) => mutate(method, { ...form, revision: data.revision }, after);
  const dialog = next => openOutlineModal({ ...next, item, revision: data.revision, index, preview });
  const evidence = (refs, range) => h(SourceLocations, { t, index, refs, range, preview });

  if (!data.ready) return block('p', 'bf-empty', t('outlineWaiting'));
  const unresolved = new Set(data.unresolved);
  const unassigned = new Set(data.buckets.unassigned);
  const pending = data.ledger.filter(r => unassigned.has(r.no))
    .sort((a, b) => Number(unresolved.has(b.no)) - Number(unresolved.has(a.no)));
  const skipped = rowsFor(data.buckets.skipped);
  const other = rowsFor(data.buckets.other);
  const atGate = item.gate === 2;
  const rangeFor = c => c.template ? [c.template, c.template_end ?? c.template] : null;
  const sourceLabel = (key, args) => key === 'sourceLocation' && args.number === 1 ? t('outlineSource') : t(key, args);
  const receipt = saved?.revision === data.revision ? saved : null;

  function order(volume, from, to, after, keyboard = false) {
    const order = volume.chapters.map(c => c.id).filter(id => id !== from);
    if (from === to) return;
    const at = order.indexOf(to) + (after ? 1 : 0);
    order.splice(at, 0, from);
    if (volume.chapters.every((c, i) => c.id === order[i])) return;
    const moved = id => volume.chapters[order.indexOf(id)]?.id ?? id;
    send('orderOutlineChapters', { volume: volume.id, order }, () => {
      if (selected) setPicked(moved(selected.id));
      if (keyboard) focusChapter.current = moved(from);
    });
  }

  function chapterMenu(volume, c, i) {
    const id = 'bf-outline-menu-' + c.id;
    const action = (key, onClick, blocked, className = '') => h('button', {
      type: 'button', role: 'menuitem', className, disabled: disabled || blocked, onClick,
    }, t(key));
    return h('td', null,
      h(MoreMenu, { id, label: t('more') + ' · ' + c.title, name: c.title, disabled },
      action('outlineRename', () => dialog({ operation: 'rename', method: 'renameOutlineChapter', chapter: c })),
      action('outlineUp', () => order(volume, c.id, volume.chapters[i - 1].id, false), i === 0),
      action('outlineDown', () => order(volume, c.id, volume.chapters[i + 1].id, true), i === volume.chapters.length - 1),
      block('div', 'bf-horizontal-rule'),
      action('outlineDelete', () => {
        setPicked(null);
        dialog({ operation: 'delete', method: 'deleteOutlineChapter', chapter: c, rows: rowsFor(c.entries) });
      }, false, 'bf-danger')));
  }

  function chapterRow(volume, c, i, number) {
    const range = rangeFor(c);
    const rowClasses = [selected?.id === c.id && 'bf-outline-selected', drag?.id === c.id && 'bf-outline-dragging',
      drop?.id === c.id && 'bf-outline-drop-' + (drop.after ? 'after' : 'before')].filter(Boolean).join(' ');
    return h('tr', { key: c.id, className: rowClasses,
      onDragOver: event => {
        if (!drag || drag.volume !== volume.id || drag.id === c.id || disabled) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        const bounds = event.currentTarget.getBoundingClientRect();
        setDrop({ id: c.id, after: event.clientY > (bounds.top + bounds.bottom) / 2 });
      },
      onDrop: event => {
        if (drag?.volume !== volume.id || drag.id === c.id || disabled) return;
        event.preventDefault();
        const bounds = event.currentTarget.getBoundingClientRect();
        order(volume, drag.id, c.id, event.clientY > (bounds.top + bounds.bottom) / 2);
        setDrag(null);
        setDrop(null);
      },
    },
    h('th', { scope: 'row' }, block('div', 'bf-outline-name',
      button('⋮⋮', undefined, { className: 'bf-outline-handle', disabled,
        draggable: !disabled, 'aria-label': t('outlineDrag', { chapter: chapterLabel(c) }),
        'data-chapter': c.id,
        onDragStart: event => {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', c.id);
          setDrag({ id: c.id, volume: volume.id });
        },
        onDragEnd: () => { setDrag(null); setDrop(null); },
        onKeyDown: event => {
          if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'ArrowDown';
          const adjacent = volume.chapters[volume.chapters.indexOf(c) + (next ? 1 : -1)];
          if (adjacent) order(volume, c.id, adjacent.id, next, true);
        },
      }),
      block('span', 'bf-outline-number', number),
      button(c.title, () => setPicked(picked === c.id ? null : c.id), {
        className: 'bf-outline-chapter', 'aria-expanded': picked === c.id,
      }))),
    h('td', { className: 'bf-secondary' }, writing(t, c, data.sections), range && ' ', range && evidence(undefined, range)),
    h('td', null, t('outlineCount', { count: rowsFor(c.entries).length })),
    chapterMenu(volume, c, i));
  }

  function volumeTable(volume, i) {
    const title = data.volumes.length === 1 ? volume.name
      : t('outlineVolume', { number: '一二三四五六七八九十'[i] ?? i + 1, name: volume.name });
    return h('section', { className: 'bf-outline-volume', key: volume.id },
      block('h2', '', title + ' · ' + t('outlineChapterCount', { count: volume.chapters.length })),
      block('div', 'bf-outline-table-wrap', h('table', { className: 'bf-card bf-table bf-outline-table' },
        h('thead', null, h('tr', null, ['outlineChapters', 'outlineForm', 'outlineEntries', 'outlineActions']
          .map(key => h('th', { scope: 'col', key }, t(key))))),
        h('tbody', null, volume.chapters.map((c, j) => chapterRow(volume, c, j, columns.indexOf(c) + 1))))),
      textButton(t('outlineAdd'), () => dialog({ operation: 'add', method: 'addOutlineChapter', volume }), { disabled }));
  }

  function renderDetails() {
    if (!selected) return null;
    const rows = rowsFor(selected.entries);
    const range = rangeFor(selected);
    return h('aside', { className: 'bf-card bf-outline-details', 'aria-label': selected.title },
      block('div', 'bf-outline-bar', block('h3', 'bf-grow', chapterLabel(selected)),
        textButton('收起', () => setPicked(null))),
      block('div', 'bf-secondary', writing(t, selected, data.sections), range && ' ', range && evidence(undefined, range),
        ' · ' + t('outlineDetails', { count: rows.length })),
      button(t('outlineMove'), () => dialog({ chapter: selected, rows, chapters: columns, operation: 'move',
        method: 'moveOutlineEntries' }), { disabled: disabled || !rows.length }),
      block('div', 'bf-outline-detail-list', rows.map(row => h('div', { key: row.no, className: 'bf-outline-sub-row' },
        block('div', 'bf-outline-bar', entryNumber(row), evidence(row.refs)),
        entryCopy(row),
        selected.proofs?.[row.no] && block('div', 'bf-secondary', '证明组 · ' + selected.proofs[row.no].title)))));
  }

  function renderBucket(key, rows) {
    const pending = key === 'unassigned';
    const skipped = key === 'skipped';
    const limit = cards[key];
    const show = count => setCards(prev => ({ ...prev, [key]: count }));
    const title = t(pending ? 'outlineUnassigned' : buckets[key]) + ' ' + t('outlineCount', { count: rows.length });
    const options = destinations(t, columns, null, ['review', 'other', skipped ? 'unassigned' : 'skipped']);
    const visible = rows.slice(0, limit);
    const done = receipt?.key === key ? receipt : null;
    if (done && limit) {
      visible.splice(done.index, 0, done.row);
      visible.length = Math.min(visible.length, limit);
    }
    function assign(row, index, destination) {
      send('moveOutlineEntries', { entries: [row.no], destination }, result => {
        setSaved({ key, row, index, destination, revision: result.revision });
      });
    }
    return h('section', { className: 'bf-outline-list ' + (pending ? 'bf-outline-warm' : 'bf-card'),
      'aria-label': t(pending ? 'outlineUnassigned' : buckets[key]) },
    block('div', 'bf-outline-bar',
      pending ? block('h2', 'bf-grow', title) : button(title + (limit ? ' ▴' : ' ▾'), () => show(limit ? 0 : 10),
        { className: 'bf-outline-toggle', 'aria-expanded': !!limit }),
      pending && button(t('outlineReviewAll'), () => dialog({ operation: 'all', method: 'reviewUnassigned', count: rows.length }),
        { disabled })),
    pending && atGate && rows.length > unresolved.size && block('div', 'bf-muted bf-small',
      t('outlineConfirmHint', { rest: unresolved.size ? '其余 ' : '', count: rows.length - unresolved.size })),
    limit > 0 && visible.map((row, i) => {
      const checked = done?.row.no === row.no;
      return h('div', { key: row.no, className: 'bf-outline-entry' },
        entryNumber(row),
        block('div', 'bf-outline-copy',
          pending && unresolved.has(row.no) && block('span', 'bf-outline-incomplete', t('outlineIncomplete')),
          row.summary, skipped && skipReason(t, data, row.no, columns)),
        pending && h(SourceLocations, { t: sourceLabel, index, refs: row.refs,
          preview: location => preview({ ...location, label: row.no }) }),
        !pending && !skipped
          ? button(t('outlineSpecify'), () => dialog({ operation: 'specify', method: 'moveOutlineEntries', chapters: columns, rows: [row] }),
            { disabled: disabled || !columns.length })
          : block('div', 'bf-outline-destination',
            select(t, 'outlineDestination', options, { 'aria-label': row.no + (skipped ? ' 改判' : ' 去向'),
              disabled, value: checked ? done.destination : '', onChange: e => assign(row, i, e.target.value) },
            skipped ? 'outlineReassign' : 'outlineChooseDestination'),
            checked && h('span', { role: 'status', className: 'bf-green', 'aria-label': '已保存' }, '✓')));
    }),
    limit > 0 && rows.length > 10 && block('div', 'bf-outline-bar',
      limit < rows.length && textButton(t('outlineMore', { count: Math.min(rows.length - limit, 10) }), () => show(limit + 10)),
      limit > 10 && textButton(t('outlineCollapse'), () => show(10))));
  }

  const summary = h(Fragment, null,
    t('outlineTitle', { volumes: data.volumes.length, chapters: columns.length, heading: data.format_heading ?? '' }),
    t('outlineCounts', { total: ledger.size }),
    block('span', 'bf-weight', t('outlinePending', { count: pending.length })),
    t('outlineReviewed', { count: rowsFor(data.buckets.review).length }));
  const detail = (unresolved.size > 0 || !data.editable || review || (receipt && !pending.length)) && h(Fragment, null,
    unresolved.size > 0 && block('div', 'bf-warn', t('outlineUnresolved', { count: unresolved.size })),
    !data.editable && block('div', 'bf-muted', t('outlineLocked')),
    review && h('div', { role: 'status' },
      adjusting ? t('outlineAdjusting') : review.status === 'failed' ? t('outlineAdjustFailed')
        : t('outlineAdjusted', { chapters: review.changed.join('、') || t('outlineAdjustedOther') }),
      adjusting && item.run?.recentError && ' ' + item.run.recentError,
      review.status === 'done' && review.undoable !== false && textButton(t('outlineUndo'), () => send('undoOutline'), { disabled })),
    receipt?.key === 'unassigned' && !pending.length && h('div', { role: 'status', className: 'bf-green' }, '✓ ' + receipt.row.no + ' 已指定去向'));
  return block('div', 'bf-outline' + (data.editable ? '' : ' bf-outline-locked'),
    h(GateBar, { item, number: 2, summary, detail }, (atGate || data.editable) && h(Fragment, null,
      button(t(canResume ? 'outlineAdjustResume' : 'outlineAdjust'),
        () => canResume ? send('adjustOutline') : dialog({ operation: 'adjust', method: 'adjustOutline' }),
        { className: 'bf-quiet', disabled: canResume ? busy : disabled }),
      atGate && button(t('outlineConfirm'), () => advance(item, 2), { className: 'bf-primary', disabled }))),
    pending.length > 0 && renderBucket('unassigned', pending),
    renderBucket('skipped', skipped),
    block('div', 'bf-outline-columns',
      h('main', { className: 'bf-outline-main', ref: main }, data.volumes.map(volumeTable), renderBucket('other', other)),
      renderDetails()));
}

export function OutlineDialog({ t, model, close, submit, busy, error }) {
  const { operation, chapter, rows = [], chapters = [] } = model;
  const [picked, setPicked] = useState([]);
  const [destination, setDestination] = useState('');
  const [opinion, setOpinion] = useState('');
  const [name, setName] = useState(chapter?.title ?? '');
  const [form, setForm] = useState(writingForms[0]);
  const ref = useRef(null);
  const move = operation === 'move' || operation === 'specify';
  const deleting = operation === 'delete';
  const adjust = operation === 'adjust';
  const adding = operation === 'add';
  const naming = adding || operation === 'rename';
  const options = move && destinations(t, chapters, chapter?.id, operation === 'specify' ? [] : Object.keys(buckets));
  const selected = operation === 'specify' ? rows.map(r => r.no) : picked;
  const title = t(({ move: 'outlineMoveTitle', specify: 'outlineSpecify', delete: 'outlineDeleteTitle',
    rename: 'outlineRenameTitle', add: 'outlineAddTitle', adjust: 'outlineAdjustTitle', all: 'outlineReviewAllTitle' })[operation],
  { chapter: chapter && chapterLabel(chapter), count: model.count });
  const disabled = busy || (naming && !name.trim()) || (adjust && !opinion.trim()) || (move && (!selected.length || !destination));
  const action = t(({ move: 'outlineMoveCount', specify: 'outlineMoveCount', delete: 'outlineDeleteButton',
    rename: 'save', add: 'outlineAddSave', adjust: 'outlineAdjustStart', all: 'outlineReviewAll' })[operation], { count: selected.length });

  useEffect(() => {
    const last = document.activeElement;
    const dialog = ref.current;
    (dialog?.querySelector('textarea, select, input') ?? dialog)?.focus();
    return () => last?.focus();
  }, []);

  return h('div', { className: 'bf-overlay bf-outline-overlay', onClick: event => {
    if (!busy && event.target === event.currentTarget) close();
  } }, h('form', { className: 'bf-dialog bf-outline-dialog', ref, tabIndex: -1, role: 'dialog', 'aria-modal': !model.showingPreview,
    'aria-labelledby': 'bf-outline-dialog-title',
    onKeyDown: event => { if (event.key === 'Escape' && !busy) { event.preventDefault(); close(); } },
    onSubmit: event => {
      event.preventDefault();
      if (disabled) return;
      if (naming) submit(adding ? { volume: model.volume.id, title: name.trim(), form } : { chapter: chapter.id, title: name.trim() });
      else submit(adjust ? { opinion } : deleting ? { chapter: chapter.id } : move ? { entries: selected, destination } : {});
    },
  },
  h('h3', { id: 'bf-outline-dialog-title' }, title),
  naming && h(Fragment, null,
    h('label', { htmlFor: 'bf-outline-name' }, t('outlineNewTitle')),
    h('input', { className: 'bf-input bf-outline-input', id: 'bf-outline-name', value: name, maxLength: 200,
      required: true, disabled: busy, onChange: e => setName(e.target.value) })),
  adding && h(Fragment, null,
    h('label', { htmlFor: 'bf-outline-form' }, t('outlineForm')),
    h('select', { className: 'bf-input bf-outline-input', id: 'bf-outline-form', value: form,
      disabled: busy, onChange: e => setForm(e.target.value) }, writingForms.map(f => h('option', { key: f }, f)))),
  deleting && block('div', 'bf-secondary', rows.length ? t('outlineDeleteCopy',
    { count: rows.length, entries: '（' + rows.slice(0, 6).map(row => row.no).join('、') + (rows.length > 6 ? '…' : '') + '）' })
    : t('outlineDeleteEmpty')),
  operation === 'all' && block('div', 'bf-secondary', t('outlineReviewAllCopy')),
  adjust && h(Fragment, null,
    block('div', 'bf-muted', t('outlineAdjustCopy')),
    h('label', { htmlFor: 'bf-outline-opinion' }, t('outlineAdjustOpinion')),
    h('textarea', { className: 'bf-input bf-outline-input', id: 'bf-outline-opinion', value: opinion, maxLength: 4000,
      placeholder: '如：把应急预案并入服务方案',
      required: true, disabled: busy, onChange: event => setOpinion(event.target.value) })),
  move && h(Fragment, null,
    operation === 'move' && block('div', 'bf-outline-dialog-label', t('outlineSelectEntries')),
    block('div', 'bf-outline-dialog-list', rows.map(row => h('div', { key: row.no },
      h('label', { className: 'bf-outline-check-entry' },
        operation === 'move' && h('input', { type: 'checkbox', checked: picked.includes(row.no), disabled: busy,
          onChange: event => setPicked(event.target.checked ? [...picked, row.no] : picked.filter(no => no !== row.no)) }),
        entryNumber(row), row.summary),
      h(SourceLocations, { t, index: model.index, refs: row.refs, preview: model.preview })))),
    h('label', { htmlFor: 'bf-outline-destination' }, t('outlineMoveTo')),
    select(t, 'outlineMoveTo', options, { id: 'bf-outline-destination', required: true, disabled: busy,
      value: destination, onChange: event => setDestination(event.target.value) })),
  error && h('p', { className: 'bf-alert', role: 'alert' }, error),
  block('div', 'bf-dialog-actions',
    button(t('cancel'), close, { className: 'bf-quiet', disabled: busy }),
    h('button', { className: 'bf-button ' + (deleting ? 'bf-danger' : 'bf-primary'),
      type: 'submit', disabled }, action))));
}
