import { createElement as h, Fragment, useId, useRef, useState } from 'react';

const characters = value => Array.from(value);
const ordinal = id => Number(id.slice(1));

export function sourceChapterPath(unit, chapters) {
  const path = unit.path ?? [];
  // 解析器只把父级写入标题段的路径，并把标题的前 60 字写入子段路径。
  if (unit.level != null) return [...path, characters(unit.text).slice(0, 60).join('')];
  if (path.length) return path;
  const title = chapters.get(unit.chapter);
  return title ? [title] : [];
}

export function sourceIndex({ units, chapters }) {
  return {
    units: new Map(units.map(unit => [unit.id, unit])),
    chapters: new Map(chapters.map(chapter => [chapter.no, chapter.title])),
  };
}

export function sourceLocations(index, refs = [], range) {
  if (range) {
    const [start, end = start] = range;
    refs = index.units.has(start) && index.units.has(end)
      ? [...index.units.keys()].filter(id => ordinal(id) >= ordinal(start) && ordinal(id) <= ordinal(end))
      : [];
  }
  const order = [...new Set(refs)].filter(id => index.units.has(id));
  const byId = new Map();
  let previous;
  for (const id of [...order].sort((a, b) => ordinal(a) - ordinal(b))) {
    const unit = index.units.get(id);
    const path = sourceChapterPath(unit, index.chapters);
    const section = JSON.stringify([unit.chapter, path]);
    if (previous && (range || previous.section === section) && ordinal(id) === ordinal(previous.units.at(-1).id) + 1) {
      previous.units.push(unit);
    } else {
      previous = { units: [unit], path, section };
    }
    byId.set(id, previous);
  }
  // 同一处取最早出现的引用顺序，组内仍按原文顺序定位和高亮。
  return [...new Set(order.map(id => byId.get(id)))].map(({ units, path }) => {
    const raw = characters(units.map(unit => unit.text).join(' '));
    return { units, path, excerpt: raw.slice(0, 60).join('') + (raw.length > 60 ? '…' : '') };
  });
}

export function SourceLocation({ t, location, number, preview, autoFocus, displayText = value => value }) {
  const tip = useRef(null);
  const tipId = useId();
  const label = t('sourceLocation', { number });
  const hide = () => tip.current?.hidePopover();
  function show(event) {
    const tooltip = tip.current;
    if (!tooltip) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const viewport = tooltip.ownerDocument.documentElement;
    tooltip.showPopover();
    const left = Math.max(8, Math.min(rect.left, viewport.clientWidth - tooltip.offsetWidth - 8));
    const below = rect.bottom + 2;
    const top = below + tooltip.offsetHeight <= viewport.clientHeight - 8
      ? below : Math.max(8, rect.top - tooltip.offsetHeight - 2);
    Object.assign(tooltip.style, { left: left + 'px', top: top + 'px' });
  }
  return h(Fragment, null,
    h('button', {
      type: 'button', className: 'bf-location-link', 'aria-describedby': tipId, autoFocus,
      onPointerEnter: show, onPointerLeave: hide, onFocus: show, onBlur: hide,
      onKeyDown: event => { if (event.key === 'Escape') hide(); },
      onClick: () => {
        hide();
        if (!location.units) return preview(location);
        const [first, ...rest] = location.units;
        preview({ unit: first.id, following: rest.map(unit => unit.text), label });
      },
    }, label),
    h('span', { id: tipId, ref: tip, role: 'tooltip', popover: 'manual', className: 'bf-location-tooltip' },
      h('span', null, displayText(location.path.join(' · ')) || t('titleSource')), '“' + displayText(location.excerpt) + '”'));
}

// 台账传入 refs，目录中的模板可以直接传入起止段落 range。
export function SourceLocations({ t, index, refs, range, preview, displayText = value => value }) {
  const [expanded, setExpanded] = useState(false);
  const places = sourceLocations(index, refs, range);
  if (!places.length) return h('span', { className: 'bf-muted' }, t('fileAbsent'));
  const shown = expanded ? places : places.slice(0, 3);
  return h('span', null, shown.map((location, i) => h(Fragment, { key: location.units[0].id },
    i > 0 && '、', h(SourceLocation, { t, location, number: i + 1, preview, displayText, autoFocus: expanded === 'keyboard' && i === 3 }))),
  shown.length < places.length && h('button', { type: 'button', className: 'bf-location-link bf-location-more',
    onClick: event => setExpanded(event.detail === 0 ? 'keyboard' : 'pointer'), 'aria-expanded': false }, t('moreLocations', { count: places.length })));
}
