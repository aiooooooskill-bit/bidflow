export const gateList = [
  ['①', 'interpret', 'views', 'titleInterpret', 'goInterpret', 'shortInterpret'],
  ['②', 'outline', 'assign', 'titleOutline', 'goOutline', 'shortOutline'],
  ['③', 'pick', 'pick', 'titlePick', 'goPick', 'shortPick'],
  ['④', 'fill', 'holes', 'titleFill', 'goFill', 'shortFill'],
  ['⑤', 'review', 'group', 'titleReview', 'goReview', 'shortReview'],
  ['⑥', 'assemble', 'assemble', 'titleAssemble', 'goAssemble', 'shortAssemble'],
];
export const gateAt = n => gateList[n - 1];

export function GateBar({ item, number, summary, detail, children }) {
  const symbol = gateAt(number)?.[0];
  const active = number != null && item.gate === number;
  const state = item.gates?.[number];
  if (!active && state === 'skipped') {
    return <section className="bf-card bf-gate-card bf-small bf-muted">关口 {symbol} · 本轮已跳过</section>;
  }
  const confirmed = !active && (state === 'confirmed' || state === 'automatic');
  return <section className={'bf-row bf-gate-card ' + (active ? 'bf-warm' : 'bf-card')}>
    <div className="bf-stack bf-gate-text">
      {active && <div className="bf-small bf-warn">人工关口 {symbol} · 等你处理</div>}
      {confirmed && <div className="bf-small bf-green">✓ 人工关口 {symbol} · 已确认</div>}
      <div className="bf-gate-title">{summary}</div>
      {detail && <div className="bf-gate-note">{detail}</div>}
      {confirmed && number < gateList.length && <p className="bf-gate-note">确认过的内容仍可修改，改动会让下游步骤重跑</p>}
    </div>
    {children && <div className="bf-row">{children}</div>}
  </section>;
}
