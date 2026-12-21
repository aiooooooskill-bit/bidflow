import { useEffect, useMemo, useRef, useState } from 'react';
import { PreviewFile } from './PreviewPanel.tsx';
import { localMinute } from './ScanOverlay.jsx';
import { btn, checkFile, link, pill, scanAccept, sideLabels, thumbnailUrl } from './LibraryUI.js';

const compact = s => s.normalize('NFKC').replace(/\s/gu,'');
export const searchable = rec => rec ? [rec.type, ...[...rec.anchors ?? [], ...rec.extra ?? []]
  .flatMap(a => [a.name, a.value])].join(' ') : '';
const total = rec => rec.files.reduce((sum,f) => sum+f.count,0);
const refOf = (kind, name, rec, file) => ({kind, name, file:file || rec.files[0].file, version:rec?.version, representative:rec?.representative});
const assetOf = (kind,name,file,rec) => ({kind:rec?.representative ?? (kind === '人员证件' ? '人员' : kind), ...(name ? {name} : {}),file});

function quoteLocation(number, page, quote = '') {
  const location = { page:number, text:quote, boxes:[] };
  if (!page || !quote) return location;
  const needle = compact(quote);
  const start = compact(page.B).indexOf(needle);
  if (start < 0 && page.A && compact(page.A).includes(needle)) {
    // 扫描页只有系统识别带行框，也无需再搜索 PDF 文字层。
    return { ...location, text:'', modelOnly:true };
  }
  if (start < 0 || !page.boxes) return location;
  const lines = page.B.split('\n');
  let end = 0;
  location.boxes = page.boxes.filter((_,i) => {
    const from = end;
    end += compact(lines[i]).length;
    return end > start && from < start + needle.length;
  });
  return location;
}

export function Reader({ t, reader, kind, name, rec, page, turn, pages, focus, detail, back, side }) {
  const [stamp] = useState(localMinute);
  const box = useRef(null);
  const [source,setSource] = useState(null);
  let number = page;
  const file = rec.files.find(item => {
    if (number <= item.count) return true;
    number -= item.count;
    return false;
  });
  const current = pages?.[page-1];
  const location = useMemo(() => {
    if (focus?.line != null && current?.boxes) {
      const rect = current.boxes[focus.line-1];
      return {page:number,text:'',boxes:rect ? [rect] : []};
    }
    return quoteLocation(number,current,focus?.quote);
  },[number,current,focus?.line,focus?.quote]);
  useEffect(() => {
    const controller = new AbortController();
    reader.readLibrary(assetOf(kind,name,file.file,rec),controller.signal)
      .then(value => { if (!controller.signal.aborted) setSource({ ...value, file:file.file }); })
      .catch(error => { if (!controller.signal.aborted) setSource({ error:error.message, file:file.file }); });
    return () => controller.abort();
  }, [file.file, kind, name, rec.version]);
  useEffect(() => {
    if (focus && box.current?.closest('.bf-lib-review-grid')?.clientWidth < 930) box.current.scrollIntoView({block:'start'});
  },[focus]);
  return <aside ref={box} className="bf-soft bf-stack bf-lib-reader" aria-current={!!side && !!focus}>
    {detail && <div className="bf-chips">{rec.keys.map(key =>
      btn(key.name, () => turn(key.page), {
        key:key.name, className:'bf-quiet', disabled:!key.page, 'aria-pressed':key.page===page }))}</div>}
    {side ? <div className="bf-row"><b className="bf-grow">{side}</b>
      <FileDownload asset={assetOf(kind,name,file.file,rec)} title={file.name}/></div> :
    <div className="bf-row"><span className="bf-small bf-muted bf-grow">{file.name}</span>
      {btn('上一页', () => turn(page-1), {small:true,disabled:page<=1})}
      <b>{page} / {total(rec)}</b>{btn('下一页', () => turn(page+1), {small:true,disabled:page>=total(rec)})}</div>}
    <div className="bf-lib-original">
      {source?.file === file.file && (source.error ? <p role="alert">{source.error}</p> :
        <PreviewFile key={file.file} t={t} api={reader.api} lifetime={reader.lifetime}
          tab={{ ...source, name:file.name, protected:true, version:rec.version, stamp, location }} />)}
    </div>
    {!detail && kind!=='财务' && focus && <div className="bf-small"><b>{focus.name} · {side || '第 '+page+' 页'}</b>　<mark>{focus.quote}</mark>
      {location.modelOnly && <span className="bf-warn">　系统识别未读到此处</span>}
      {back && link('返回核对项',back)}</div>}
  </aside>;
}

export function FileDownload({ asset, title }) {
  return <a className="bf-link" href={'api/bidflow/download?'+new URLSearchParams({library:'download', ...asset})}
    download={title.replace(/\.[^.]+$/u, '') + (/\.pdf$/iu.test(asset.file) ? '.pdf' : '.png')}>下载</a>;
}

export function statusPill(status = '未识别', files) {
  const tone = status.startsWith('已确认') ? 'bf-pill-green'
    : status === '识别中' ? 'bf-pill-blue'
    : status === '识别失败' || status === '已过期' ? 'bf-pill-red'
    : status === '待确认' ? 'bf-pill-amber' : '';
  return <>{pill(status, tone)}{files?.map(file => file.resolutionWarning &&
    <small key={file.file} className="bf-warn">{files.length > 1 && file.side && file.side+'　'}{file.resolutionWarning}</small>)}</>;
}

export function IntakeActions({ kind, name, file, rec, run, reload, api, review, busy, hideStatus, side }) {
  const status = statusPill(rec?.status, side ? rec.files.filter(f=>f.side===side) : rec?.files);
  if (rec?.status.startsWith('待上传')) return status;
  const ref = refOf(kind,name,rec,file);
  function request(operation) {
    return run(async () => { await api(operation,ref); await reload(); });
  }
  return <div className="bf-row">
    {!hideStatus && status}
    {rec?.status === '识别中' ? link('取消识别',() => request('recognizeCancel'),{disabled:busy}) :
      rec?.anchors ? link('核对字段 ›',review,{disabled:busy}) :
        link(rec ? '重试识别' : '开始识别',() => request('recognizeStart'),{disabled:busy})}
    {rec?.error && <span className="bf-alert bf-small">{rec.error}</span>}
  </div>;
}

export function UploadButton({ className, disabled, onFiles, ...props }) {
  const [over,setOver] = useState(false);
  const highlight = e => { e.preventDefault(); if (!disabled) setOver(true); };
  return <button {...props} type="button" disabled={disabled} className={className+(over ? ' bf-lib-over':'')}
    onDragEnter={highlight} onDragOver={highlight}
    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
    onDrop={e => { e.preventDefault(); setOver(false); if (!disabled) return onFiles(e.dataTransfer.files); }}/>;
}

export function MultiUpload({ accept, label, submit, upload, run, busy, drop=false, onError }) {
  const input = useRef(null);
  const send = list => {
    const files = Array.from(list);
    if (!files.length || busy) return;
    run(async () => {
      onError?.('');
      const tokens = [];
      for (const file of files) {
        checkFile(file, accept);
        try {
          tokens.push((await upload(file)).token);
        } catch (error) {
          if (!onError) throw error;
          onError(error.message);
          return;
        }
      }
      await submit(tokens);
    });
  };
  return <>
    <UploadButton className={drop ? 'bf-soft bf-dashed bf-lib-drop' : 'bf-button bf-compact'}
      disabled={busy} onClick={() => input.current.click()} onFiles={send}>
      {drop ? <><b>把同一条业绩的合同 PDF 拖到这里　</b><span className="bf-button">{label}</span></> : label}
    </UploadButton>
    <input hidden type="file" multiple accept={accept} ref={input} aria-label={label}
      onChange={e => { send(e.target.files); e.target.value=''; }} />
  </>;
}

export function ContractFiles(props) {
  const {row,api,reload,run,busy,preview,queue,move} = props;
  const {name,recognition:rec,invoices} = row;
  let end=0;
  const change = async (op,form) => { await api(op,{name,...form}); await reload(); };
  const reorder = (i,delta) => run(async () => {
    const order = rec.files.map(f => f.file);
    order.splice(i+delta,0,...order.splice(i,1));
    if (move) return move(order);
    await change('caseOrder',{order,version:rec.version});
  });
  return <div className={queue ? 'bf-stack bf-lib-files' : 'bf-card bf-stack bf-lib-files'}>
    {!queue && <b>合同文件　{rec.files.length} 份 · 共 {total(rec)} 页</b>}
    {rec.files.map((f,i) => {
      const start = end+1;
      end+=f.count;
      return <div key={f.file} className="bf-row"><span className="bf-grow">{f.name}</span>
        {!queue && !props.detail && <small className="bf-small bf-muted">第 {start}{end>start ? '–'+end : ''} 页</small>}
        <FileDownload asset={assetOf('业绩',name,f.file)} title={f.name}/>
        {rec.files.length>1 && <>
          {btn('上移',()=>reorder(i,-1),{className:'bf-quiet',small:true,disabled:busy||!i,'aria-label':'上移 '+f.name})}
          {btn('下移',()=>reorder(i,1),{className:'bf-quiet',small:true,disabled:busy||i===rec.files.length-1,'aria-label':'下移 '+f.name})}
        </>}</div>;
    })}
    {!queue && <>
      <div className="bf-row"><b className="bf-grow">发票（附件）</b>
        <MultiUpload {...props} label="＋ 上传发票" accept={scanAccept} submit={uploads=>change('invoiceSave',{uploads})} /></div>
      {invoices.map(f => {
        const asset = assetOf('业绩',name,f.file);
        return <div className="bf-row" key={f.file}>
          <button type="button" className="bf-lib-invoice" onClick={()=>preview(asset,f.name)}>
            <img src={thumbnailUrl(asset)} alt={f.name}/></button>
          <span className="bf-grow">{f.name}　<small>上传于 {f.time}</small></span>
          <FileDownload asset={asset} title={f.name}/>
          {link('删除',()=>props.open({kind:'delete',operation:'invoiceDelete',form:{name,file:f.file},
            title:'删除“'+f.name+'”？',description:'将删除发票原件和附件记录，保留合同。'}),{className:'bf-danger',disabled:busy})}</div>;
      })}
      <small className="bf-muted">可选，支持多张。只保存原件，不识别、不核对，随业绩删除。</small>
    </>}
  </div>;
}

function Relations({row, data, run, api, reload, busy, go}) {
  const [links,set] = useState({manager:row.manager,people:row.people,contact:row.contact,phone:row.phone});
  const put = (k,v) => set({...links,[k]:v});
  const people = data.people;
  return <>
    <h3>人员关联</h3>
    <label>项目经理　<select className="bf-input" value={links.manager} onChange={e=>put('manager',e.target.value)}>
      <option value="">从人员库选择</option>{people.map(p=><option key={p.name}>{p.name}</option>)}</select></label>
    <div className="bf-row">参与人员　{people.map(p=><label key={p.name}>
      <input type="checkbox" checked={links.people.includes(p.name)} onChange={e=>put('people',
        e.target.checked ? [...links.people,p.name] : links.people.filter(n=>n!==p.name))}/>{p.name}</label>)}
      {link('人员库 ›',()=>go('people'))}</div>
    {['contact','phone'].map((k,i)=><label key={k}>{i?'甲方电话':'甲方联系人'}　
      <input className="bf-input" value={links[k]} placeholder="选填" onChange={e=>put(k,e.target.value)}/></label>)}
    {btn('保存关联',()=>run(async()=>{await api('caseLinks',{name:row.name,...links}); await reload();}),{disabled:busy})}
    <h3>程序推算 · 只读</h3>{Object.entries(row.facts).map(([k,v])=><div key={k}>{k}　{v}</div>)}
  </>;
}

export function ReviewEditor(props) {
  const { kind, name, row, t, api, reader, rec, busy, run, reload, close, detail, edit } = props;
  const [info,setInfo] = useState(null);
  const restored = props.orderState?.version === rec.version ? props.orderState : null;
  const [draft,setDraft] = useState(restored ? {...restored.draft,version:rec.version,files:rec.files} : rec);
  const [dirty,setDirty] = useState(!!restored?.dirty);
  const [approved,approve] = useState(false);
  const [page,turn] = useState(restored?.page ?? 1);
  const [focus,setFocus] = useState(null);
  const [origin,rememberOrigin] = useState(null);
  const [checking,setChecking] = useState(false);
  const [error,setError] = useState('');
  const isCase = kind==='业绩';
  const ref = refOf(kind,name,rec);
  const id = draft.type==='身份证件';
  const backFields = ['签发机关','有效期自','有效期至'];
  const sideOf = a => rec.sameImage ? (backFields.includes(a.name)?'反面':'正面') : a.page===2?'反面':'正面';
  const creating = kind==='资质' && props.data.licenseDrafts.find(r=>r.file===ref.file && r.draft==='建档');
  const manual = creating?.manual?.投标人名称;
  const licenseName = draft.anchors.find(a=>a.name==='投标人名称')?.value;
  const mismatch = manual && licenseName && compact(manual)!==compact(licenseName);
  const [useLicenseName, selectName] = useState(false);
  const locate = a => {
    if (!a?.page) return;
    turn(a.page);
    setFocus(a);
  };
  const move = async order => {
    const before = rec.files.flatMap(f => Array.from({length:f.count}, (_,i) => f.file + ':' + i));
    const after = order.flatMap(file => before.filter(id=>id.startsWith(file+':')));
    const map = n => n && after.indexOf(before[n-1])+1;
    const next = {...draft,status:'待确认'};
    for (const key of ['anchors','keys']) {
      next[key] = draft[key].map(a => ({...a,page:map(a.page),...(key==='keys'?{value:String(map(a.page)||'')}: {})}));
    }
    const result = await api('caseOrder',{name,version:rec.version,order});
    props.remember({version:result.version,page:map(page),draft:next,dirty});
    approve(false);
    await reload();
  };
  useEffect(()=>{
    if (detail) return;
    const controller = new AbortController();
    api('reviewRead',ref,controller.signal).then(value=>{
      if (controller.signal.aborted) return;
      setInfo(value);
      if (!restored) locate(isCase ? rec.anchors.find(a=>a.name==='合同金额') : rec.anchors.find(a=>a.reason && a.page) || (id && rec.anchors.find(a=>a.name==='姓名')) || rec.anchors[0]);
    }).catch(e=>{ if (!controller.signal.aborted) setError(e.message); });
    return ()=>controller.abort();
  },[rec.version,detail]);
  // 用户改动锚点后，按原件实时复核。只更新提示，不把未保存的草稿写进资料库。
  useEffect(()=>{
    if (!checking) return;
    const controller = new AbortController();
    const timer = setTimeout(()=>{
      api('reviewSave',{...ref,changes:draft,preview:true},controller.signal)
        .then(result=>{
          if (controller.signal.aborted) return;
          setDraft(old=>({...old,anchors:result.anchors,extra:result.extra,reason:result.reason,idIssue:result.idIssue}));
          setError('');
        }).catch(e=>{if (!controller.signal.aborted) setError(e.message);})
        .finally(()=>{if (!controller.signal.aborted) setChecking(false);});
    },350);
    return ()=>{ clearTimeout(timer); controller.abort(); };
  },[checking,draft.type,draft.anchors,draft.extra]);
  const change = next => {
    if (next.anchors !== draft.anchors || next.extra !== draft.extra) {
      setChecking(!next.extra?.some(a=>!a.name.trim() || !a.value.trim()));
    }
    setDirty(true);
    approve(false);
    setDraft(next);
  };
  const changeType = type => {
    const anchors = Object.keys(info.fields).filter(name=>!info.only[name] || info.only[name].includes(type))
      .map(name=>draft.anchors.find(a=>a.name===name) || rec.anchors.find(a=>a.name===name)
        || {name,value:'',page:null,quote:''});
    change({...draft,type,anchors});
  };
  const put = (group,i,patch) => change({...draft, [group]:draft[group].map((a,j)=>i===j?{...a,...patch}:a)});
  const update = (group,i,a,value) => {
    const source = id ? (!rec.sameImage && backFields.includes(a.name) ? 2 : 1) : page;
    if (a.name==='投标人名称') selectName(false);
    put(group,i,{value, page:a.page || source, quote:a.quote || value});
  };
  const recheck = () => run(async()=>{
    const result = await api('reviewSave',{...ref,...(dirty?{changes:draft,preview:true}:{})});
    setDraft(result);
    if (!dirty) await reload();
  });
  const save = () => run(async()=>{
    await api('reviewSave',{...ref,changes:draft,adopt:approved,...(mismatch && useLicenseName && {useLicenseName:true})});
    await reload();
    close();
    if (creating) props.go('profile',{subject:useLicenseName ? licenseName : manual || licenseName});
  });
  const idCheck = checking ? '核对中…' : error ? '请重新核对' : draft.idIssue;
  const issues = [draft,...draft.anchors,...draft.keys ?? [],...draft.extra ?? []].filter(a=>a.reason).length;
  const adopt = isCase || issues>0;
  const saveVisible = creating || isCase || dirty || draft.status==='待确认';
  const cite = a => <button type="button" className={a.page ? 'bf-location-link' : 'bf-button bf-compact'}
    disabled={!a.page || (id && !info)} onClick={e=>{rememberOrigin(e.currentTarget);locate(a);}}>
    {a.page ? id ? sideOf(a) : '第 '+a.page+' 页' : '未找到依据'}
  </button>;
  const fields = group => draft[group].map((a,i)=>{
    if (id && a.name==='持证人' && !a.reason && a.value===draft.anchors.find(r=>r.name==='姓名')?.value) return null;
    const extra = group==='extra';
    const mode = !extra && !(id && a.name==='有效期至') && info?.fields[a.name];
    const attrs = {'aria-label':a.name, 'aria-invalid':!!a.reason, value:a.value, className:'bf-input',
      onChange:e=>update(group,i,a,e.target.value)};
    return <div key={i} style={id && a.name==='有效期至'?{order:1}:undefined} className={'bf-lib-evidence'+(extra && !detail?' bf-lib-extra':'')}
      aria-current={!!focus && (id ? focus.name===a.name : focus===a)}>
      {extra && !detail ? <textarea rows={1} className="bf-input" required aria-label="字段名" value={a.name} placeholder="字段名"
        onChange={e=>put(group,i,{name:e.target.value})}/> : <span>{a.name}{a.name==='合同金额'?'（元）':''}</span>}
      {detail ? <span>{a.value||'未提供'}</span> : mode==='审计' ? <select {...attrs}><option value="">未提供</option>
        <option>是</option><option>否</option></select> : extra ?
        <textarea {...attrs} rows={1} required /> : <input {...attrs} type={mode==='日期'?'date':'text'} placeholder="可留空" />}
      {!detail && (a.value || a.reason) && (id ? <div className="bf-id-cite">{cite(a)}
        <div className="bf-muted bf-small">{a.quote}</div></div> : cite(a))}
      {extra && !detail && link('删除',()=>props.open({
        kind:'delete',title:'删除“'+(a.name || '关键属性')+'”？',
        description:'将从本次核对中移除该属性及其摘句，保存确认后生效。原件保留。',
        confirm:()=>change({...draft,extra:draft.extra.filter((_,j)=>i!==j)}),
      }),{className:'bf-danger'})}
      {!detail && a.reason && <small className="bf-warn">{a.reason}</small>}
    </div>;
  });
  const actions = !detail && saveVisible && <div className="bf-row">
    {adopt && <label><input type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/> 我已核对{id?'原图':'原页'}，采纳以上内容</label>}
    <span className="bf-grow bf-muted">{dirty && '有修改尚未保存'}</span>
    {btn('保存并确认',save,{primary:true,disabled:busy||checking||!info||adopt&&!approved})}</div>;
  return <section className="bf-stack bf-med bf-lib-review">
    <div className="bf-row"><h2 className="bf-grow bf-h2">{detail ? row.fields.项目名称 : '核对识别结果'}
      {id && ' · '+(rec.representative==='代表证件'?'法定代表人':rec.representative || '人员')+' '+(draft.anchors.find(a=>a.name==='姓名')?.value || '')}</h2>
      {id && pill('身份证件')}
      {!creating && rec.representative !== '授权代表' && <span className="bf-muted">所属主体　{props.profile?.name}</span>}
      {statusPill((isCase || id) && dirty?'待确认':draft.status,rec.files)}
      {detail && link('核对字段 ›',edit)}{btn('返回列表',close,{small:true})}</div>
    {!detail && <div className="bf-row">
      {!isCase && !rec.representative && <label>识别类型　<select value={draft.type} className="bf-input" disabled={!info} onChange={e=>changeType(e.target.value)}>
        {(info?.types || [draft.type]).map(v=><option key={v}>{v}</option>)}</select></label>}
      {draft.reason && <span className="bf-warn">{draft.reason}，上传栏位要求{draft.expected.join('或')}。请修改类型或核对后采纳。</span>}
      {draft.unclear>0 && <span className="bf-warn">原文有 {draft.unclear} 处看不清</span>}
      <span className={issues?'bf-warn':'bf-green'}>{checking ? '核对中…' : issues ? issues+' 项需核对' : '全部核对通过'}</span>
      {id && dirty ? '请核对后重新确认。' : creating ? '确认后只补空白字段，已手填的值保留。' : isCase ? '业绩涉及金额，一律人工确认' : draft.status==='已确认（自动）' && !dirty ? '无需勾选，项目可直接使用。' : '重新核对保留人工确认结果。'}
      {btn('重新核对',recheck,{small:true,disabled:busy||checking||!info})}</div>}
    {error && <p role="alert" className="bf-alert">{error}</p>}
    {mismatch && <div className="bf-notice">执照上的投标人名称“{licenseName}”与手填名称不一致。默认保留“{manual}”。　
      <label><input type="checkbox" checked={useLicenseName} onChange={e=>selectName(e.target.checked)}/> 改用执照名称建档</label>
    </div>}
    {isCase ? <ContractFiles {...props} move={move}/> : !id && <div className="bf-row bf-small bf-muted">{
      rec.files.map(f=><span key={f.file}>{f.name}　<FileDownload asset={assetOf(kind,name,f.file,rec)} title={f.name}/></span>)}</div>}
    <div className={'bf-lib-review-grid'+(id?' bf-id-review':'')}>
      <div className="bf-stack">
        {id ? <>
          <div className="bf-lib-evidence bf-muted bf-small"><span>字段</span><span>识别值（可改）</span><span>出处</span></div>
          <div className="bf-stack bf-id-fields">{fields('anchors')}</div>
          <p className={idCheck===''?'bf-green':'bf-warn'}>号码校验　{idCheck===''?'出生、性别与身份证号一致':idCheck}</p>
          {actions}
        </> : <>{!isCase && <h3>固定锚点</h3>}{fields('anchors')}</>}
        {draft.extra && <>
          <h3>关键属性</h3>{fields('extra')}
          {link('＋ 添加字段',()=>change({...draft,extra:[...draft.extra,{name:'',value:'',page,quote:''}]}))}
          <small className="bf-small bf-muted">　以当前预览页为出处</small>
        </>}
        {detail && <Relations {...props}/>}
      </div>
      {id ? <div className="bf-stack bf-id-originals">{rec.files.map((file,i)=>
        <Reader key={file.file} {...{t,reader,kind,name,rec}} pages={info?.pages} page={i+1}
          side={rec.sameImage?'正反面合图':sideLabels[i]} focus={focus?.page===i+1 ? focus : null}
          back={origin && (()=>{origin.focus();origin.scrollIntoView({block:'center'});})}/>)}</div> :
      <Reader {...{t,reader,kind,name,rec,page,focus,detail}} pages={info?.pages}
        back={origin && (()=>{ origin.focus(); origin.scrollIntoView({block:'center'}); })}
        turn={p=>{ turn(p); setFocus(null); rememberOrigin(null); }}/>}
    </div>
    {!detail && isCase && <div className="bf-row"><b>证明页</b>{draft.keys.map((a,i)=><label key={a.name}>
      {a.name}　{a.page>0 && a.page<=total(rec) && cite(a)} <input aria-label={a.name} className="bf-input" type="number" min="1" max={total(rec)} required value={a.page??''}
        onChange={e=>{ const n=e.target.valueAsNumber; put('keys',i,{page:n||null,value:e.target.value,quote:''}); }}/>
      {!detail && a.reason && <small className="bf-warn">{a.reason}</small>}</label>)}</div>}
    {!id && actions}
  </section>;
}
