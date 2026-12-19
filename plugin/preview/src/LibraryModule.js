import { createElement as h, Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { parseGfm } from './markdown/parse.ts';
import { btn, card, clean, el, field, grow, imageAccept, imageFile, input, link, option, select, thumbnailUrl } from './LibraryUI.js';

function renderNode(node, options, key) {
  const children = () => node.children?.map((child, i) => renderNode(child, options, i));
  switch (node.type) {
    case 'text': return clean(node.value);
    case 'strong': return h('strong', { key }, children());
    case 'emphasis': return h('em', { key }, children());
    case 'delete': return h('del', { key }, children());
    case 'break': return h('br', { key });
    case 'heading': return h('h' + node.depth, { key }, children());
    case 'paragraph': return h('p', { key }, children());
    case 'list': return h(node.ordered ? 'ol' : 'ul', { key, start: node.ordered ? node.start : undefined }, children());
    case 'listItem': return h('li', { key }, children());
    case 'blockquote': return h('blockquote', { key }, children());
    case 'thematicBreak': return h('hr', { key });
    case 'inlineCode': return h('code', { key }, clean(node.value));
    case 'code': return h('pre', { key, 'data-lang': node.lang }, h('code', null, clean(node.value)));
    case 'link': return h('span', { key, 'data-md-link': node.url }, children());
    case 'image': {
      const local = node.url.startsWith('图片/') && imageFile(node.url);
      const asset = { kind: '模块', group: options.group, file: node.url };
      const alt = clean(node.alt) || node.url.split('/').at(-1);
      return h('span', { key, className: 'bf-lib-editor-image', contentEditable: false,
        'data-md-image': node.url, 'data-md-alt': node.alt ?? '' },
      local ? h('button', { type: 'button', onClick: () => options.preview(asset, alt), tabIndex: 0,
        'aria-label': options.t('libPreviewNamed', { name: alt }) },
      h('img', { src: thumbnailUrl(asset), alt, loading: 'lazy' })) : alt);
    }
    case 'table': return h('table', { key, className: 'bf-table', 'data-folded': node.children.length > 4,
      'data-md-align': node.align.join(',') },
      h('thead', null, h('tr', null, node.children[0].children.map((cell, i) =>
        h('th', { key: i, scope: 'col' }, cell.children.map((child, j) => renderNode(child, options, j)))))),
      h('tbody', null, node.children.slice(1).map((row, i) => h('tr', { key: i }, row.children.map((cell, j) =>
        h('td', { key: j }, cell.children.map((child, k) => renderNode(child, options, k))))))));
    default: {
      const { start, end } = node.position;
      return h('span', { key, 'data-md-raw': options.body.slice(start.offset, end.offset), contentEditable: false },
        clean(node.value ?? options.body.slice(start.offset, end.offset)));
    }
  }
}

// 未编辑的块直接保存原片段，避免在保存时重排原有 Markdown、图片和表格。
function serialize(node) {
  if (node.nodeType === 3) return node.data;
  if (node.nodeType !== 1 || node.dataset.foldControl !== undefined) return '';
  const tag = node.tagName.toLowerCase();
  if (node.dataset.mdRaw !== undefined) return node.dataset.mdRaw;
  if (node.dataset.mdImage !== undefined) return '![' + (node.dataset.mdAlt ?? '') + '](' + node.dataset.mdImage + ')';
  const content = () => Array.from(node.childNodes).map(serialize).join('');
  if (tag === 'table') {
    const values = Array.from(node.rows).map(row => Array.from(row.cells).map(cell => serialize(cell).trim()
      .replace(/(?<!\\)\|/gu, '\\|').replace(/\n/gu, ' ')));
    if (!values.length) return '';
    const width = Math.max(...values.map(row => row.length));
    const cells = row => '| ' + [...row, ...Array(width - row.length).fill('')].join(' | ') + ' |';
    const aligns = (node.dataset.mdAlign ?? '').split(',');
    const markers = Array.from({ length: width }, (_, i) => ({ left: ':---', right: '---:', center: ':---:' })[aligns[i]] ?? '---');
    return [cells(values[0]), cells(markers), ...values.slice(1).map(cells)].join('\n');
  }
  if (tag === 'ul' || tag === 'ol') {
    return Array.from(node.children).map((li, i) => {
      const prefix = tag === 'ul' ? '- ' : ((node.start || 1) + i) + '. ';
      return prefix + serialize(li).trim().replace(/\n/gu, '\n' + ' '.repeat(prefix.length));
    }).join('\n') + '\n';
  }
  const marks = { b: '**', strong: '**', em: '*', i: '*', del: '~~', s: '~~', strike: '~~', code: '`' };
  if (marks[tag]) return marks[tag] + content() + marks[tag];
  if (node.dataset.mdLink !== undefined) return '[' + content() + '](' + node.dataset.mdLink + ')';
  if (/^h[1-6]$/u.test(tag)) return '#'.repeat(Number(tag[1])) + ' ' + content() + '\n';
  if (tag === 'blockquote') return content().trim().split('\n').map(line => '> ' + line).join('\n');
  if (tag === 'pre') return '```' + (node.dataset.lang ?? '') + '\n' + node.textContent + '\n```';
  if (tag === 'hr') return '---';
  if (tag === 'br') return '\n';
  if (tag === 'div' || tag === 'p') return content() + '\n';
  return content();
}

function semanticMarkup(element) {
  const copy = element.cloneNode(true);
  for (const child of copy.querySelectorAll('[data-fold-control]')) child.remove();
  for (const table of copy.querySelectorAll('[data-folded]')) table.removeAttribute('data-folded');
  return copy.innerHTML;
}

function ModuleEditor({ t, record, choose, preview, editor, onDirty, saved }) {
  const area = useRef(null);
  const snapshot = useRef(new Map());
  const trailer = useRef('');
  const savedRange = useRef(null);
  const [counts, setCounts] = useState({ words: record.words, images: record.images });
  const nodes = useMemo(() => parseGfm(record.body).children, [record.body]);

  useLayoutEffect(() => {
    let from = 0;
    snapshot.current = new Map(Array.from(area.current.children).filter(node => node.dataset.editorBlock !== undefined)
      .map((element, i) => {
        const end = nodes[i].position.end.offset;
        const entry = { original: record.body.slice(from, end), markup: semanticMarkup(element),
          lead: record.body.slice(from, nodes[i].position.start.offset) };
        from = end;
        return [element, entry];
      }));
    trailer.current = record.body.slice(from);
    editor.current = () => Array.from(area.current.childNodes).reduce((result, node) => {
      const entry = snapshot.current.get(node);
      if (entry && entry.markup === semanticMarkup(node)) return result + entry.original;
      const value = (entry && node.childNodes.length === 1 ? serialize(node.firstChild) : serialize(node)).trim();
      if (!value) return result;
      const gap = entry?.lead ?? (result && !result.endsWith('\n\n') ? '\n\n' : '');
      return result + gap + value;
    }, '') + trailer.current;
    return () => { editor.current = null; };
  }, [record.body, nodes, editor]);

  function changed() {
    const body = editor.current();
    setCounts({ words: body.replace(/!\[[^\]]*\]\([^)]*\)|[\s|#*]/gu, '').length,
      images: (body.match(/!\[[^\]]*\]\(/gu) ?? []).length });
    onDirty(body !== record.body);
  }

  function selection() {
    const value = area.current.ownerDocument.getSelection();
    const current = value?.rangeCount ? value.getRangeAt(0) : null;
    if (current && area.current.contains(current.commonAncestorContainer)) return current;
    return null;
  }

  function apply(command, value) {
    if (!selection() && savedRange.current) {
      const selected = area.current.ownerDocument.getSelection();
      if (area.current.contains(savedRange.current.commonAncestorContainer)) {
        selected.removeAllRanges();
        selected.addRange(savedRange.current);
      }
    }
    if (!selection()) area.current.focus();
    area.current.ownerDocument.execCommand(command, false, value);
    changed();
  }

  function append(node, range = selection()) {
    let anchor = range?.commonAncestorContainer;
    while (anchor && anchor !== area.current && anchor.parentNode !== area.current) anchor = anchor.parentNode;
    if (anchor && anchor !== area.current) anchor.after(node);
    else area.current.append(node);
    changed();
  }

  function table() {
    const document = area.current.ownerDocument;
    const node = document.createElement('table');
    node.className = 'bf-table';
    for (const [index, values] of [[t('列标题'), t('列标题')], ['', '']].entries()) {
      const row = node.createTBody().insertRow();
      for (const value of values) {
        const cell = document.createElement(index === 0 ? 'th' : 'td');
        cell.textContent = value;
        row.append(cell);
      }
    }
    append(node);
  }

  function picture() {
    const range = selection()?.cloneRange();
    choose(imageAccept, (upload, local) => {
      if (!area.current) return;
      const document = area.current.ownerDocument;
      const node = document.createElement('span');
      node.className = 'bf-lib-editor-image';
      node.contentEditable = 'false';
      node.dataset.mdImage = '上传/' + upload.token;
      node.dataset.mdAlt = upload.name.replace(/[\[\]]/gu, '');
      const img = document.createElement('img');
      const url = URL.createObjectURL(local);
      img.src = url;
      img.alt = upload.name;
      img.onload = img.onerror = () => URL.revokeObjectURL(url);
      node.append(img);
      append(node, range);
    });
  }

  const tool = (label, action, aria) => btn(label, action, { small: true, className: 'bf-quiet', 'aria-label': aria,
    onMouseDown: event => { savedRange.current = selection()?.cloneRange(); event.preventDefault(); } });
  return h('main', { className: 'bf-card bf-lib-editor' },
    el('div', 'bf-row bf-lib-toolbar', tool('B', () => apply('bold'), t('加粗')),
      tool(t('标题'), () => apply('formatBlock', 'h2')), tool(t('列表'), () => apply('insertUnorderedList')),
      tool(t('表格'), table), tool(t('插入图片'), picture), grow(),
      el('span', 'bf-muted bf-small', t('libModuleCounter', counts), saved && ' · ' + t('已保存'))),
    h('article', { className: 'bf-lib-prose', ref: area, contentEditable: true, suppressContentEditableWarning: true,
      'aria-label': t('模块正文'), role: 'textbox', 'aria-multiline': true,
      onInput: changed, onPaste: event => {
        event.preventDefault();
        apply('insertText', event.clipboardData.getData('text/plain'));
      } },
    nodes.map((node, index) => h('div', { key: index, 'data-editor-block': '' },
      renderNode(node, { t, preview, group: record.group, body: record.body }, index),
      node.type === 'table' && node.children.length > 4 && h('button', {
        type: 'button', contentEditable: false, 'data-fold-control': '', className: 'bf-button bf-quiet bf-compact', 'aria-expanded': false,
        onClick: event => {
          const button = event.currentTarget;
          const expanded = button.getAttribute('aria-expanded') === 'true';
          button.setAttribute('aria-expanded', String(!expanded));
          button.previousElementSibling.dataset.folded = String(expanded);
          button.textContent = t(expanded ? 'libRowsMore' : '收起 ▴', { count: node.children.length - 4 });
        },
      }, t('libRowsMore', { count: node.children.length - 4 }))))));
}

export function ModulePage({ t, record, groups, choose, preview, save, remove, back, busy }) {
  const [values, setValues] = useState({ title: record.title, group: record.group, usage: record.usage });
  const [bodyDirty, setBodyDirty] = useState(false);
  const editor = useRef(null);
  const dirty = bodyDirty || Object.keys(values).some(key => values[key] !== record[key]);
  const put = (key, value) => setValues(old => ({ ...old, [key]: value }));
  const options = groups.length ? groups.map(group => option(group.name)) : [option(record.group)];
  const send = copy => save({ ...values, body: editor.current(), id: record.id, revision: record.revision, copy });
  return h(Fragment, null,
    el('div', 'bf-row bf-med bf-muted', link(t('方案模块'), back), '/', record.group, '/',
      el('span', 'bf-lib-ink', clean(record.title) || t('新建模块'))),
    el('div', 'bf-lib-columns',
      h(ModuleEditor, { t, record, choose, preview, editor, onDirty: setBodyDirty, saved: Boolean(record.id) && !dirty }),
      el('aside', 'bf-stack bf-med bf-lib-module-side',
        card(el('h3', 'bf-h2', t('模块信息')),
          field(t('标题'), input(values.title, value => put('title', value))),
          field(t('分组'), select(values.group, value => put('group', value), options)),
          field(t('适用场景'), input(values.usage, value => put('usage', value), { placeholder: t('例如：数据采购项目的数据来源说明') })),
          !values.usage && el('div', 'bf-empty', t('还没人填（填了资料选用会更准）')),
          record.source && el('div', 'bf-secondary', t('libFrom', { name: record.source }))),
        card(el('div', 'bf-row',
          record.id && btn(t('删除…'), () => remove(record), { className: 'bf-danger', disabled: busy }), grow(),
          record.id && btn(t('另存为新模块'), () => send(true), { disabled: busy || !values.title.trim() }),
          btn(t('save'), () => send(false), { primary: true, disabled: busy || !values.title.trim() })),
        el('div', 'bf-muted bf-small',
          t('修改只影响以后的项目；已经写进正文的内容不会自动变。重新导入同一份 Word 会整组覆盖，手改过的模块会先提示。'))))));
}
