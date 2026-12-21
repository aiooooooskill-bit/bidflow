import { createElement as h, useEffect, useId, useRef } from 'react';

export const wordAccept = '.docx';
export const excelAccept = '.xlsx';
export const imageAccept = '.png,.jpg,.jpeg,.gif,.bmp';
export const scanAccept = imageAccept + ',.pdf';
export function checkFile(file, accept) {
  if (!accept.split(',').some(ext => file.name.toLowerCase().endsWith(ext))) throw Error('文件格式不支持。');
}
export const personFields = ['姓名', '性别', '出生年月', '从业年限', '学历', '毕业学校', '毕业年份', '专业', '职称', '职务'];
export const idSides = ['身份证正面', '身份证反面'];
export const sideLabels = ['正面（人像面）', '反面（国徽面）'];
export const personScans = [ '学历证书', '职称证书', '社保证明'];
export const clean = value => typeof value === 'string' ? value.replace(/\bU\d{4,}\b/gu, '') : value;
export const matches = (query, ...values) => clean(values.filter(Boolean).join(' ')).toLocaleLowerCase()
  .includes(query.trim().toLocaleLowerCase());
export const el = (tag, className, ...children) => h(tag, { className }, ...children);
export const grow = () => el('span', 'bf-grow');
export const btn = (label, onClick, props = {}) => {
  const { primary, small, className = '', ...rest } = props;
  return h('button', { type: 'button', onClick,
    className: 'bf-button ' + (primary ? 'bf-primary ' : '') + (small ? 'bf-compact ' : '') + className, ...rest }, label);
};
export const link = (label, onClick, props = {}) => h('button', {
  type: 'button', onClick, ...props, className: 'bf-link ' + (props.className ?? ''),
}, label);
export const pill = (label, tone = '') => el('span', 'bf-pill ' + tone, label);
export const option = (value, label = value) => h('option', { key: value, value }, label);
export const input = (value, onChange, props = {}) => h('input', {
  ...props, className: 'bf-input ' + (props.className ?? ''), value, onChange: event => onChange(event.target.value),
});
export const select = (value, onChange, choices, props = {}) => h('select', {
  ...props, className: 'bf-input ' + (props.className ?? ''), value, onChange: event => onChange(event.target.value),
}, choices);
export const field = (label, control) => el('label', 'bf-labeled', label, control);
export const card = (...children) => el('section', 'bf-card bf-stack bf-side-card bf-med', ...children);
export const head = (labels, widths = []) => h('thead', null, h('tr', null, labels.map((label, i) =>
  h('th', { key: i, scope: 'col', style: widths[i] ? { width: widths[i] + '%' } : undefined }, label))));
export const defaultGroup = groups => groups[0]?.name ?? '服务方案';

export function groupsOf(modules) {
  const groups = new Map();
  for (const item of modules) {
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group).push(item);
  }
  return [...groups.entries()].sort(([an, a], [bn, b]) => b.length - a.length || an.localeCompare(bn, 'zh-CN'))
    .map(([name, rows]) => ({ name, rows }));
}

export const thumbnailUrl = asset => 'api/bidflow/download?' + new URLSearchParams({ library: 'thumbnail', ...asset });
export const imageFile = name => /\.(?:png|jpe?g|gif|bmp)$/iu.test(name);
export function Thumbnail({ t, asset, title, preview, portrait = false }) {
  return h('button', { type: 'button', className: 'bf-lib-thumb' + (portrait ? ' bf-lib-portrait' : ''),
    onClick: () => preview(asset, title), 'aria-label': t('libPreviewNamed', { name: title }) },
  h('img', { src: thumbnailUrl(asset), alt: title, loading: 'lazy' }));
}

export function LibraryDialog({ t, title, children, close, busy, error, submit, submitLabel, cancelLabel, disabled, danger }) {
  const id = useId();
  const body = useRef(null);
  useEffect(() => { body.current?.focus(); }, []);
  return h('div', { className: 'bf-overlay', onClick: event => {
    if (event.target === event.currentTarget && !busy) close();
  } }, h('form', { ref: body, tabIndex: -1, className: 'bf-dialog bf-stack bf-modal', role: 'dialog', 'aria-modal': true,
    'aria-labelledby': id, onSubmit: event => { event.preventDefault(); if (!busy && !disabled) submit(); },
    onKeyDown: event => { if (event.key === 'Escape' && !busy) close(); } },
  h('h3', { id }, title), children,
  error && h('p', { role: 'alert', className: 'bf-alert' }, error),
  el('div', 'bf-dialog-actions', btn(cancelLabel ?? t('cancel'), close, { className: 'bf-quiet', disabled: busy }),
    btn(submitLabel ?? t('confirm'), null, { type: 'submit', primary: !danger, className: danger ? 'bf-danger' : '',
      disabled: busy || disabled }))));
}
