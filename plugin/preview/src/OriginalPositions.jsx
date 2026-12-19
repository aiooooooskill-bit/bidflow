import { useState } from 'react';
import { btn, head, link, LibraryDialog, matches } from './LibraryUI.js';

function toChoice(doc) {
  return { id:doc.id, token:doc.token, pages:doc.pages, invoice:false };
}

function tablePreview(table, options, edits, position) {
  const cases = position.verdict === '随表业绩';
  const ids = new Set();
  const numbers = cases ? position.caseRows : position.personRows;
  for (const row of table.rows) for (const cell of row.cells) for (const slot of cell.slots) {
    if (numbers && !numbers.includes(row.number)) continue;
    const source = edits[slot.id] ? edits[slot.id].source : !slot.placement?.paused && slot.placement?.source;
    if (source && !source.other && source.kind === (cases?'业绩':'人员')) ids.add(source.id);
  }
  if (cases) {
    const previews = [...ids].map(id=>position.casePreviews[id]).filter(Boolean);
    return { selected:previews.map(p=>p.choice).filter(Boolean),
      warning:previews.map(p=>p.issue).filter(Boolean).join('；') };
  }
  return { selected:[...ids].flatMap(name => options.filter(doc =>
    doc.person === name && position.documents.includes(doc.id)).map(toChoice)) };
}

function ChangeOriginal({ t, pos, options, disabled, close, save }) {
  const [query, search] = useState('');
  const [chosen, set] = useState(() => pos.selected.filter(x=>options.some(d=>d.id===x.id && d.token===x.token)));
  const [pages, write] = useState(() => Object.fromEntries(options.map(d=>[d.id,
    (chosen.find(x=>x.id===d.id)?.pages ?? d.pages).join('、')])));
  const result = chosen.map(x => ({id:x.id, token:x.token, invoice:x.invoice,
    ...(x.invoice ? {invoiceToken:options.find(d=>d.id===x.id).invoiceToken} : {}),
    pages:pages[x.id].trim().split(/[，、,\s]+/u).map(Number)}));
  const valid = result.length && result.every(x=>new Set(x.pages).size===x.pages.length &&
    x.pages.every(n=>Number.isInteger(n) && n>=1 && n<=options.find(d=>d.id===x.id).count));
  return <LibraryDialog {...{t, close, busy:disabled}} title="改选原件和页码" submit={()=>save(result)}
    submitLabel={'指定 '+chosen.length+' 份'} disabled={!valid}>
    <p>{pos.title} · {pos.raw}</p>
    <p className="bf-small bf-muted">本主体已确认的原件。连续页号用逗号分隔，合同按库内页码升序插入，发票附后。双面同页请核实后再指定，不裁切。</p>
    <input type="search" className="bf-input" value={query} placeholder="搜索资料或姓名"
      aria-label="搜索资料或姓名" onChange={e=>search(e.target.value)}/>
    <div className="bf-original-options">
      {options.filter(d=>matches(query,d.title,d.line,d.kind)).map(d=>{
        const picked = chosen.find(x=>x.id===d.id);
        return <div key={d.id} className="bf-original-option">
          <label><input type="checkbox" checked={!!picked} onChange={e=>set(e.target.checked
            ? [...chosen,toChoice(d)] : chosen.filter(x=>x.id!==d.id))}/> {d.title} · 共 {d.count} 页</label>
          {d.expired && <span className="bf-warn"> {d.expiryWarning}</span>}
          {d.faces && <div className="bf-small bf-muted">{d.count===1?'正反面同页或面别待核':Object.entries(d.faces).map(([side,p])=>side+'第 '+p+' 页').join(' · ')}</div>}
          {picked && <div className="bf-row">
            <label>页码 <input className="bf-input" value={pages[d.id]} aria-label={d.title+'页码'}
              onChange={e=>write({...pages,[d.id]:e.target.value})}/></label>
            {d.kind==='业绩' && <label><input type="checkbox" checked={picked.invoice}
              onChange={e=>set(chosen.map(x=>x===picked?{...x,invoice:e.target.checked}:x))}/>
              本组要求发票，随附全部 {d.invoices.length} 份</label>}
          </div>}
        </div>;
      })}
      {!options.some(d=>matches(query,d.title,d.line,d.kind)) && <p className="bf-empty">没有符合条件的原件。</p>}
    </div>
    {!!chosen.length && !valid && <p className="bf-warn">请填写原件范围内不重复的页码。</p>}
  </LibraryDialog>;
}

// 计数和原件表使用同一份随表预览，尚未保存的改选、留空仍留在眼前。
export function originalRows(data, edits, tableEdits) {
  return data.originals.map(p => {
    const edit = edits[p.id];
    const cases = p.verdict === '随表业绩';
    const linked = cases || p.verdict === '随表人员';
    const table = linked && data.tables.find(x => x.id === p.table);
    const preview = table && tablePreview(table, data.originalOptions, tableEdits, p);
    const follow = !!table && !p.manual && !edit && Object.keys(tableEdits).some(key => key.startsWith(table.id + ':'));
    const selected = edit?.selected ?? (follow ? preview.selected : p.selected);
    const warning = follow && preview.warning;
    const current = !!edit || follow;
    const pending = current ? !!edit?.restore || (!edit && !selected.length)
      : !p.usable && !p.skip && !(p.manual && !selected.length);
    const attention = pending || current || !!p.warning || p.expired.length > 0 || p.missingInvoice;
    return { p, edit, cases, linked, preview, selected, warning, current, pending, attention };
  });
}

export function OriginalPositions({ t, positions, options, onEdit, disabled, focus, searching }) {
  const [changing, setChanging] = useState(null);
  const [expanded, setExpanded] = useState(false);
  function update(pos, fields) {
    onEdit(pos.id, {signature:pos.signature, expected:pos.manual ? pos.selected : null, ...fields});
    setChanging(null);
  }
  if (!positions.length) return null;
  const review = positions.filter(row => row.attention || row.p.id === focus);
  const done = positions.filter(row => !row.attention && row.p.id !== focus);
  const visible = expanded || searching ? [...review, ...done] : review;
  return <section className="bf-card bf-written-card bf-originals">
    <div className="bf-written-heading"><h2>原件</h2><span className="bf-small bf-muted">{positions.length} 处 · 与文字一起保存</span>
      {!!done.length && !searching && link(expanded ? '收起已处理' : '展开已处理 ' + done.length + ' 处',
        () => setExpanded(!expanded), {'aria-expanded':expanded})}</div>
    <p className="bf-small bf-muted">按原文位置插入，未匹配或留空的保留占位并在⑥终稿时提醒。随表证明按本表选定的人员和业绩展开。</p>
    {!!visible.length && <div className="bf-written-table-scroll"><table className="bf-table bf-written-table">
      {head(['章节与位置','占位原文','建议与选用页','核对状态','操作'],[18,25,26,18,13])}
      <tbody>{visible.map(({ p, edit, cases, linked, preview, selected, warning, current })=>{
        const label=!current ? p.warning || p.status
          : edit?.restore ? '保存后按建议重核'
          : warning || (selected.length ? '已选 · 待保存' : edit ? '已留空' : cases ? '待选业绩' : '待选人员');
        const issue=current ? warning : !p.skip && (!p.usable || p.warning);
        const location = p.tableName || p.heading;
        const rows = p.caseRows || p.personRows;
        return <tr key={p.id} id={focus===p.id?'bf-fill-source':undefined}>
          <td>{p.title}<div className="bf-muted bf-small">第 {p.line} 行</div>
            {location && location !== p.title && !location.includes('|') &&
              <div className="bf-muted bf-small">{location}</div>}</td>
          <td>{p.raw}</td>
          <td>{!current && !p.manual && p.prefilled && <b className="bf-green">③ 同名预填</b>}
            {linked && !p.manual && !edit && <div className="bf-muted">{p.verdict}
              {rows && ' · 第 ' + rows.join('、') + ' 行'}
              {p.documentTypes && ' · ' + p.documentTypes.join('、')}</div>}
            {!current && p.manual && selected.length>0 && <div className="bf-muted bf-small">手选</div>}
            {selected.map((x,i)=>{
              const doc=options.find(d=>d.id===x.id && d.token===x.token);
              return <div key={i}>{doc?doc.title+' · 第 '+x.pages.join('、')+' 页':'原件已失效'}
                {x.invoice && (doc?.invoices?.length?' · 附发票':' · 缺发票')}
                {doc?.expired && <div className="bf-warn">{doc.expiryWarning} · 请核对</div>}</div>;
            })}
            {!selected.length && '—'}
            {(edit || p.manual) && <div className="bf-muted bf-small">原建议 · {p.suggestion || p.verdict}</div>}
          </td>
          <td className={issue?'bf-warn':!current && p.usable?'bf-green':''}>{label}
            <details><summary>查看依据</summary>
              <div className="bf-small bf-muted">位置　{p.id}</div>
              {p.tableName?.includes('|') && <div className="bf-small bf-muted">表头　{p.tableName.split('|').filter(s=>s.trim()).join(' · ')}</div>}
              {p.caseAnchors && <div className="bf-small bf-muted">合同页依据　{p.caseAnchors.join('、')}</div>}
              {p.template && <div className="bf-small bf-muted">模板原文　{p.template}</div>}
              {p.answerLine && <div className="bf-small bf-muted bf-answer">模型原答　{p.answerLine}</div>}
            </details>
          </td>
          <td>{btn('改选',()=>setChanging({...p,selected,options:cases?options.filter(d=>preview?.selected.some(x=>x.id===d.id)):options}),{small:true,disabled})}
            {(selected.length>0 || edit?.restore || !(edit || p.manual)) && link('留空',()=>update(p,{selected:[]}),{disabled})}
            {(edit || p.manual) && link('恢复建议',()=>update(p,{restore:true}),{disabled})}</td>
        </tr>;
      })}</tbody>
    </table></div>}
    {changing && <ChangeOriginal {...{t,disabled}} options={changing.options} pos={changing} close={()=>setChanging(null)}
      save={selected=>update(positions.find(row=>row.p.id===changing.id).p,{selected})}/>}
  </section>;
}
