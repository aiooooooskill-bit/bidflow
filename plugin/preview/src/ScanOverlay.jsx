import { useEffect, useRef } from 'react';

export function localMinute(date = new Date()) {
  const two = value => String(value).padStart(2, '0');
  return date.getFullYear() + '-' + two(date.getMonth()+1) + '-' + two(date.getDate()) + ' ' +
    two(date.getHours()) + ':' + two(date.getMinutes());
}

export function ScanOverlay({ stamp, boxes }) {
  const target = useRef(null);
  useEffect(() => {
    if (!boxes?.length) return;
    const node = target.current;
    if (!node) return;
    const observer = new ResizeObserver(() => {
      if (node.offsetHeight) {
        node.scrollIntoView({ block: 'nearest' });
        observer.disconnect();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [boxes]);
  if (!stamp) return null;
  const line = ('仅限招投标使用 ' + stamp + '　　 ').repeat(12);
  return <div className="bf-scan-overlay" aria-hidden="true">
    {boxes?.map(([x,y,w,h],i) => <mark key={i} ref={i === 0 ? target : null}
      style={{ left:x*100+'%', top:y*100+'%', width:w*100+'%', height:h*100+'%' }} />)}
    <div>{Array.from({length:30}, (_,i) => <span key={i}>{line}</span>)}</div>
  </div>;
}
