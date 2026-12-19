import { createElement as h, useId, useState } from 'react';

export const pageSizes = [10, 20, 30, 40];

export function paginate(rows, page, size) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const selected = Math.min(pages, Math.max(1, page));
  const first = Math.max(1, Math.min(selected - 2, pages - 4));
  return { pages, page: selected, items: rows.slice((selected - 1) * size, selected * size),
    numbers: Array.from({ length: Math.min(5, pages) }, (_, i) => first + i) };
}

export function Pagination({ t, label, paging, size, change }) {
  const sizeId = useId();
  const [jump, setJump] = useState('');
  const pageButton = (name, page, props) => h('button', { type: 'button', className: 'bf-page-button',
    onClick: () => change({ page }), ...props }, name);
  return h('div', { className: 'bf-row bf-pagination' },
    h('span', null, label), h('span', { className: 'bf-grow' }),
    h('label', { htmlFor: sizeId }, t('perPage')), h('select', { id: sizeId, className: 'bf-input', value: size,
      onChange: event => change({ size: Number(event.target.value), page: 1 }) },
    pageSizes.map(value => h('option', { key: value, value }, value))), h('span', null, t('rowsUnit')),
    h('nav', { 'aria-label': t('pager') },
      pageButton('‹', paging.page - 1, { disabled: paging.page === 1, 'aria-label': t('previous') }),
      paging.numbers.map(page => pageButton(page, page, { key: page, 'aria-current': page === paging.page ? 'page' : undefined })),
      pageButton('›', paging.page + 1, { disabled: paging.page === paging.pages, 'aria-label': t('next') })),
    h('span', null, t('pageOf', paging)),
    h('form', { onSubmit: event => {
      event.preventDefault();
      if (/^[1-9]\d*$/u.test(jump)) change({ page: Math.min(Number(jump), paging.pages) });
      setJump('');
    } }, h('label', { className: 'bf-jump' }, t('jumpTo'),
    h('input', { className: 'bf-input', 'aria-label': t('jumpPage'), inputMode: 'numeric', value: jump,
      onChange: event => setJump(event.target.value) }), t('pageUnit'))));
}
