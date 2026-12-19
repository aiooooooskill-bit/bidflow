import { useId } from 'react';

function moveFocus(event) {
  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
  event.preventDefault();
  const items = [...event.currentTarget.querySelectorAll('button:enabled')];
  const next = items.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1);
  items[(next + items.length) % items.length]?.focus();
}

export function MoreMenu({ id, label, name = label, disabled, framed, children }) {
  const uid = useId();
  const target = id ?? uid;
  return <>
    <button type="button" className={'bf-button bf-more' + (framed ? '' : ' bf-quiet')}
      disabled={disabled} popoverTarget={target} aria-haspopup="menu" aria-label={label}>⋯</button>
    <div id={target} className="bf-menu" role="menu" aria-label={name} popover="auto"
      onClick={event => event.currentTarget.hidePopover()} onKeyDown={moveFocus}>
      {children}
    </div>
  </>;
}
