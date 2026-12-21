import { useEffect, useMemo, useState } from 'react';
import { btn, field, input, link, option, pill, scanAccept, select } from './LibraryUI.js';
import { IntakeActions, Reader, statusPill } from './LibraryReview.jsx';

const metrics = '常用指标';
const pending = cell => cell.state === '待核对';
const filled = value => value != null && String(value).trim() !== '';
const display = cell => 'confirmed' in cell ? cell.confirmed : cell.text;
const hasValue = row => row.cells.some(c => filled(display(c)) || pending(c));
const tabNames = row => [...row.main, ...row.recognition.statements.map(t => t.kind).filter(k => !row.main.includes(k))];
const pageLabel = pages => !pages.length ? '' : '第 ' + (pages.length > 1 && pages.at(-1)-pages[0] === pages.length-1 ?
  pages[0]+'–'+pages.at(-1) : pages.join('、')) + ' 页';
const find = (rec, kind) => rec.statements.find(t => t.kind === kind);

export function financeStatus(row) {
  const rec = row.recognition;
  if (rec?.anchors && !rec.statements) return pill('请重新识别','bf-pill-amber');
  if (!rec?.statements || rec.status === '识别中') return statusPill(rec?.status,rec?.files);
  const done = rec.status.startsWith('已确认');
  return <>{statusPill(done ? '已确认' : rec.status,rec.files)}
    {!done && rec.pendingCells > 0 && <span className="bf-warn bf-small bf-fin-page"> · {rec.pendingCells} 项要核对</span>}</>;
}

export function MainTables({row, supplement}) {
  const rec = row.recognition;
  if (!rec?.statements || (rec.status==='识别中' && !rec.statements.length)) return null;
  const kinds = row.main.filter(kind=>rec.missing.includes(kind) || find(rec,kind));
  return kinds.map((kind,i) => <span key={kind}>{!!i && ' · '}
    {rec.missing.includes(kind) ? <span className="bf-warn">缺{kind} {link('补传',()=>supplement(kind))}</span> :
      <span className="bf-fin-page">{kind+' '+pageLabel(find(rec,kind).pages)}</span>}</span>);
}

function Fields({rec,profile,save,busy}) {
  const [values,setValues] = useState(Object.fromEntries(rec.anchors.map(a=>[a.name,a.value])));
  const mismatch = !values.持有单位 || ![profile.name,...profile.aliases].includes(values.持有单位.trim());
  const edit = name => v => setValues({...values,[name]:v});
  return <div className="bf-row bf-fin-fields">
    {field('年度',input(values.年度,edit('年度'),{inputMode:'numeric',maxLength:4}))}
    {field('是否审计报告',select(values.是否审计报告,edit('是否审计报告'),[option('','请选择'),option('是'),option('否')]))}
    {field('持有单位（原件编制单位）',input(values.持有单位,edit('持有单位'),
      {'aria-invalid':mismatch,placeholder:'待核对原件'}))}
    {filled(profile.name) && <span className="bf-med bf-grow">所属主体：{profile.name}</span>}
    {btn('确认基本信息',()=>save('fields',{fields:values}),{disabled:busy||Object.values(values).some(v=>!v.trim())})}
  </div>;
}

function PagePicker({row, save, choose, busy, upload, close}) {
  const rec = row.recognition;
  const kinds = upload ? rec.missing : tabNames(row);
  const [kind,setKind] = useState(kinds[0]);
  const initial = k => find(rec,k)?.pages.join('、') ?? '';
  const [pages,setPages] = useState(initial(kind));
  return <div className="bf-row bf-soft bf-fin-picker">
    {select(kind,k=>{setKind(k); setPages(initial(k));},kinds.map(k=>option(k)),{'aria-label':'报表'})}
    {upload ? btn('选择补传文件',()=>choose(scanAccept,file=>save('read',{statement:kind,upload:file.token})),{disabled:busy}) :
      <>{input(pages,setPages,{'aria-label':'页码',placeholder:'多个页码用逗号分隔'})}
        {btn('重新识别本表',()=>save('read',{statement:kind,pages:pages.trim().split(/[,，、\s]+/u).map(Number)}),
          {disabled:busy||!pages.trim(),primary:true})}</>}
    {link('取消',close)}
  </div>;
}

function TableBar({row,selectTab,save,busy}) {
  const rec = row.recognition;
  const notes = rec.pageKinds.附注;
  return <div className="bf-fin-strip">
    {tabNames(row).map(kind=>{
      const table = find(rec,kind);
      const count = table?.rows.flatMap(r=>r.cells).filter(pending).length;
      const rows = table?.rows.filter(hasValue).length;
      const detail = table && [pageLabel(table.pages),rows && rows+' 行有金额'].filter(Boolean).join(' · ');
      const optional = rec.optional.includes(kind);
      return <div className="bf-card" key={kind}>
        <strong>{optional ? kind+' · 可选' : link(kind,()=>selectTab(kind))}</strong>
        {table ? <>
          {detail && <span>{detail}</span>}
          {optional ? link('启用',()=>save('enable',{statement:kind}),{disabled:busy}) :
            count ? <span className="bf-warn">{count} 项待核对</span> : rows > 0 && <span className="bf-fin-ok">全部一致</span>}
        </> : <span className="bf-warn">缺{kind}</span>}
      </div>;
    })}
    {!!notes.length && <div className="bf-card"><strong>附注</strong><span>{pageLabel(notes)}</span><span>只用来分页，不取数</span></div>}
  </div>;
}

function CellEditor({row,table,column,save,busy,index}) {
  const cell = row.cells[column];
  const [value,setValue] = useState(cell.value == null ? '' : display(cell));
  const confirm = change => save('cell',{statement:table.kind,row:index,column,...change});
  const system = filled(cell.system);
  const model = filled(cell.text);
  return <section className="bf-card bf-fin-cell">
    <strong>核对：{[row.name,table.columns[column]].filter(filled).join(' · ')}</strong>
    {(system || model) && <div className="bf-row">
      {system && <><span>系统识别</span><b>{cell.system}</b></>}
      {model && <><span>模型读图</span><b>{cell.text}</b></>}
    </div>}
    {filled(cell.reason) && <span className="bf-warn">{cell.reason}</span>}
    <div className="bf-row"><label className="bf-grow">确认值 {input(value,setValue,{'aria-label':'确认值'})}</label>
      {btn('原表此格空白',()=>confirm({blank:true}),{small:true,disabled:busy})}
      {btn('按此值确认',()=>confirm({value}),{primary:true,small:true,disabled:busy||!value.trim()})}</div>
  </section>;
}

// 原表保留列序。指标页按期间取列，防止把先列的期初数当成本期数。
function periodColumns(columns) {
  const now = columns.findIndex(c=>/期末|本期|本年|本年度/u.test(c));
  const past = columns.findIndex(c=>/期初|年初|上期|上年|去年/u.test(c));
  if (now >= 0 || past >= 0) {
    return [now >= 0 ? now : past===0 ? 1 : 0, past >= 0 ? past : now===0 ? 1 : 0];
  }
  const years = columns.map(c=>Number(c.match(/(?:19|20)\d{2}/u)?.[0]));
  return years[0] < years[1] ? [1,0] : [0,1];
}

function AmountTable({columns,items,summary,focus,pick,unit}) {
  return <div className="bf-card bf-fin-scroll">
    <table className="bf-table bf-fin-amounts">
      <thead><tr>{summary && <th>指标</th>}<th>{summary ? '对应原表科目' : '原表科目'}{filled(unit) && '（'+unit+'）'}</th>
        {columns.map((c,i)=><th className="bf-fin-num" key={i}>{c}</th>)}<th>核对</th></tr></thead>
      <tbody>{items.map(({row,kind,index,metric,periods},i)=>{
        const current = focus?.kind===kind && focus.index===index;
        const doubts = row?.cells.filter(pending) ?? [];
        const reason = [...new Set(doubts.map(c=>c.reason).filter(filled))].join(' · ');
        const empty = !row || !hasValue(row);
        if (row?.section) return <tr className="bf-fin-section" key={i}>
          <th colSpan={columns.length+2}>{link(row.name,()=>pick(kind,index))}</th></tr>;
        return <tr key={i} className={doubts.length ? 'bf-fin-warn' : ''} aria-current={current}
          onClick={()=>pick(kind,index)}>
          {summary && <th scope="row">{metric.name}</th>}
          <th scope="row">{link(row?.name ?? metric.source,()=>pick(kind,index))}</th>
          {columns.map((col,j)=>{
            const source = periods?.[j] ?? j;
            const cell = row?.cells[source];
            return <td key={j} className="bf-fin-num">{cell && !empty &&
              link(display(cell),e=>{e.stopPropagation();pick(kind,index,source);},
                {'aria-label':row.name+' '+col, 'aria-pressed':current&&focus.column===source,
                 className:pending(cell)?'bf-fin-doubt':''})}</td>;
          })}
          <td>{empty ? '原表无金额' : doubts.length ? reason && <span className="bf-warn">{reason}</span> :
            row.cells.some(c=>c.state==='一致') ? '两份一致' : '已确认'}</td>
        </tr>;
      })}</tbody>
    </table>
    {!items.length && <div className="bf-side-card bf-empty">没有匹配的科目</div>}
  </div>;
}

function Review({row,api,reader,t,profile,choose,busy,save,reference}) {
  const rec = row.recognition;
  const [tab,setTab] = useState(metrics);
  const [query,setQuery] = useState('');
  const [only,setOnly] = useState(false);
  const [focus,setFocus] = useState(null);
  const [page,turn] = useState(rec.statements[0]?.pages[0] ?? 1);
  const [pages,setPages] = useState([]);
  const [error,setError] = useState('');
  const [picker,setPicker] = useState('');
  useEffect(()=>{
    const abort = new AbortController();
    api('reviewRead',reference,abort.signal).then(data=>{if(!abort.signal.aborted)setPages(data.pages);})
      .catch(e=>{if(!abort.signal.aborted)setError(e.message);});
    return ()=>abort.abort();
  },[rec.version]);
  const summary = tab===metrics;
  const table = find(rec,tab);
  const selected = focus && find(rec,focus.kind);
  const current = selected?.rows[focus.index];
  const cell = current?.cells[focus.column];
  const location = useMemo(()=>current && {name:current.name, line:cell?.line, quote:current.name},[current,cell]);
  function pick(kind,index,column) {
    const source = find(rec,kind);
    const line = source?.rows[index];
    turn(line?.page ?? source?.pages[0] ?? 1);
    setFocus(line ? {kind,index,column:column ?? Math.max(0,line.cells.findIndex(pending))} : null);
  }
  function selectTab(kind) {
    setTab(kind);
    setQuery('');
    const source = find(rec,kind);
    pick(kind,source?.rows.findIndex(r=>r.cells.some(pending)));
  }
  const items = (summary ? row.metrics.map(metric=>{
    const source = find(rec,metric.kind);
    return {metric,kind:metric.kind,index:metric.row,row:source?.rows[metric.row],
      periods:source && periodColumns(source.columns)};
  }) :
    (table?.rows ?? []).map((row,index)=>({row,kind:tab,index})).filter(({row})=>row.section||hasValue(row)))
    .filter(({row,metric})=>(!only||row?.cells.some(pending)) &&
      [row?.name,metric?.name,metric?.source].join(' ').includes(query.trim()));
  const targets = summary ? rec.statements.filter(s=>!rec.optional.includes(s.kind)) : table ? [table] : [];
  const count = targets.flatMap(t=>t.rows).filter(r=>r.cells.some(c=>c.state==='一致')).length;
  return <>
    <Fields {...{rec,profile,save,busy}}/>
    <TableBar {...{row,selectTab,save,busy}}/>
    <div className="bf-row bf-fin-tools">
      <div className="bf-chips bf-grow">{[metrics,...tabNames(row).filter(k=>!rec.optional.includes(k))].map(k=>
        btn(k,()=>selectTab(k),{key:k,'aria-pressed':tab===k}))}</div>
      {link('调整页码',()=>setPicker('pages'))}
      {link('补传缺的表',()=>setPicker('upload'),{disabled:!rec.missing.length})}
      {input(query,setQuery,{type:'search',placeholder:'搜索原表科目','aria-label':'搜索原表科目'})}
      <label><input type="checkbox" checked={only} onChange={e=>setOnly(e.target.checked)}/> 只看待核对</label>
    </div>
    {picker && <PagePicker key={picker} {...{row,save,choose,busy}} upload={picker==='upload'} close={()=>setPicker('')}/>}
    {error && <div role="alert">{error}</div>}
    <div className="bf-lib-review-grid bf-fin-grid">
      <div className="bf-stack">
        {summary || table ? <AmountTable key={tab} {...{items,summary,focus,pick}} unit={table?.unit}
          columns={summary ? ['本期','上期'] : table.columns}/> : <strong>缺{tab}</strong>}
        {rec.checks.length > 0 && <div className="bf-row bf-fin-checks"><b>勾稽校验</b>{rec.checks.map(c=>
          <span key={c.kind} className={c.state==='✓'?'bf-fin-ok':'bf-warn'}>{c.state} {c.formula}</span>)}</div>}
        {btn('确认全部一致的行（'+count+' 行）',()=>save('confirm',{statement:summary?null:tab}),
          {primary:true,disabled:busy||!count})}
        {btn('一键核准（含待核对）',()=>save('confirm',{statement:summary?null:tab,all:true}),{disabled:busy})}
      </div>
      <div className="bf-stack bf-fin-source">
        <Reader {...{reader,t,rec,page,pages}} kind="财务" turn={n=>{setFocus(null);turn(n);}}
          focus={location}/>
        {cell && <CellEditor key={[focus.kind,focus.index,focus.column,rec.version].join('/')}
          row={current} table={selected} column={focus.column} index={focus.index} save={save} busy={busy}/>}
      </div>
    </div>
  </>;
}

export function FinanceDetail(props) {
  const {row,api,run,reload,go,busy,controls,move} = props;
  const rec = row.recognition;
  const reference = {kind:'财务',file:row.file,version:rec?.version};
  const request = async (operation,params={})=>{await api(operation,{...reference,...params});await reload();};
  const save = (action,params)=>run(()=>request('reviewSave',{action,...params}));
  const back = link('‹ 返回列表',()=>go('finance'));
  if (rec?.anchors && !rec.statements) return <section className="bf-stack">{back}
    <div className="bf-row">这份报表是旧版识别结果，请重新识别
      {btn('重新识别',()=>run(()=>request('recognizeStart')),{primary:true,disabled:busy})}</div></section>;
  return <section className="bf-stack bf-lib-review bf-fin">
    <div className="bf-row">{back}<h2 className="bf-h2">{row.year ? row.year+' 年度' : row.file}</h2>
      {row.type} {financeStatus(row)}<span className="bf-grow"/>{controls(row)}{move(row.kind,row)}</div>
    {rec?.error && rec.statements && <div role="alert">{rec.error}</div>}
    {!rec?.statements || rec.status==='识别中' ?
      <IntakeActions {...{api,run,reload,busy,rec}} kind="财务" file={row.file} hideStatus/> :
      <Review {...props} {...{save,reference}}/>}
  </section>;
}
