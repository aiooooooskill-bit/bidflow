export function FinanceCell({ ui, table, slot, selected, select, label }) {
  const edit = ui.edits[slot.id];
  const value = edit?.value ?? slot.value;
  const manual = edit ? !!value : slot.finance.manual;
  const source = value ? (manual ? '手填' : '财务报表') : '';
  const reason = edit ? '' : slot.finance.reason;
  return <label className={'bf-fin-fill-cell' + (selected ? ' is-selected' : '')} title={reason}>
    <input name={slot.id} className="bf-written-input" aria-label={label} readOnly={ui.disabled}
      value={value} onFocus={select} onClick={select}
      onChange={event => ui.update(table, slot, { value: event.target.value, blank: false })}/>
    {source && <span className={manual ? 'bf-secondary' : 'bf-green'}>{source}</span>}
  </label>;
}

export function FinanceEvidence({ ui, table, slot }) {
  const edit = ui.edits[slot.id];
  const { metric, year, record, sources, formula, reason, note, manual } = slot.finance;
  const blank = edit?.blank ?? slot.blank;
  const overridden = edit ? !!edit.value || blank : manual;
  const why = blank ? '手动留空' : !overridden && reason;
  const open = () => ui.navigate('library', undefined, { tab: 'finance', subject: ui.subject, record });
  return <div className="bf-fin-fill-detail" aria-live="polite">
    <div className="bf-row">
      <strong>{[metric, year && year + ' 年'].filter(Boolean).join(' · ')}</strong>
      {overridden && !blank && <span className="bf-small">手填</span>}
      <span className="bf-grow"/>
      {overridden && <button className="bf-link" disabled={ui.disabled}
        onClick={() => ui.update(table, slot, { value: '', blank: false })}>恢复自动填写</button>}
      {!blank && <button className="bf-link" disabled={ui.disabled}
        onClick={() => ui.update(table, slot, { value: '', blank: true })}>留空</button>}
    </div>
    {!overridden && record && <div className="bf-fin-fill-line"><span>出处</span>
      <button className="bf-link" onClick={open}>
        {sources?.length ? sources.map((text, i) => <span key={i}>{text}</span>) : record}
      </button>
    </div>}
    {!overridden && formula && <div className="bf-fin-fill-line"><span>算式</span><strong>{formula}</strong></div>}
    {why && <div className="bf-fin-fill-line"><span>留空原因</span><span className="bf-warn">{why}</span></div>}
    {!overridden && note && <div className="bf-small bf-secondary">{note}</div>}
  </div>;
}
