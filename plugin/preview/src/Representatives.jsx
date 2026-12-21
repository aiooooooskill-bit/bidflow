import { useState } from 'react';
import { btn, matches, pill, scanAccept } from './LibraryUI.js';
import { IntakeActions, MultiUpload, ReviewEditor } from './LibraryReview.jsx';

export function Representative({role, row, review, ...props}) {
  const { profile, run, api, reload, busy, go } = props;
  const [contact, edit] = useState(row?.contact ?? {});
  const rec = row?.recognition;
  const fields = rec?.status.startsWith('已确认') && Object.fromEntries(rec.anchors.map(a=>[a.name,a.value]));
  const [samePage, setSamePage] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const save = async changes => {
    const result = await api('representativeSave', {
      role, ...(role === '法定代表人' ? {owner:profile.id} : {}),
      id:row?.id, version:rec?.version, ...changes,
    });
    await reload();
    if (!row && role === '授权代表') go('agents', {record:result.id});
  };
  return <div className="bf-stack bf-credential">
    {row && <>
      <div className="bf-row">
        <IntakeActions {...props} kind="人员证件" name={row.id} rec={rec} review={()=>review(row)}/></div>
      {row.warning && <div className="bf-notice">{row.warning}，项目保留相关占位。</div>}
      {fields && <table className="bf-table bf-rep-table"><tbody>
        <tr><th scope="row">姓名</th><td>{fields.姓名 || '未填'}</td></tr>
        {row.details.性别 && row.details.出生日期 ? <>
          <tr><th scope="row">性别</th><td>{row.details.性别}</td></tr>
          <tr><th scope="row">出生日期</th><td>{row.details.出生日期}</td></tr>
        </> : <tr><td colSpan={2} className="bf-muted">身份证号无法推算性别和出生日期，请核对号码</td></tr>}
        <tr><th scope="row">公民身份号码</th><td>{fields.公民身份号码?.replace(/^(.{4}).+(.{4})$/u,'$1**********$2') || '未填'}</td></tr>
        <tr><th scope="row">有效期至</th><td>{fields.有效期至 || '未填'}</td></tr>
      </tbody></table>}
      <div className="bf-contact">{['职务','手机','邮箱'].map(k=><label key={k}>{k}
        <input className="bf-input" value={contact[k] ?? ''} aria-label={(row.name || role)+k}
          onChange={e=>edit({...contact,[k]:e.target.value})}/></label>)}</div>
      <div>{btn('保存职务和联系方式',()=>run(()=>save({contact})),{small:true,disabled:busy})}</div>
    </>}
    <label className="bf-small"><input type="checkbox" checked={samePage} disabled={busy}
      onChange={e=>setSamePage(e.target.checked)}/> 正反面在同一页</label>
    <MultiUpload {...props} onError={setUploadError} accept={scanAccept} label={row?'重新上传身份证正反面':'上传'+role+'身份证正反面'}
      submit={async uploads=>{
        setUploadError('');
        try { await save({uploads, samePage}); } catch (error) { setUploadError(error.message.replace(/^bid library（资料库）失败：/u,'')); }
      }}/>
    {uploadError && <p className="bf-alert" role="alert">{uploadError}</p>}
  </div>;
}

export function AgentPage(props) {
  const { data, route, go, open, busy } = props;
  const [query, setQuery] = useState('');
  const [viewer, show] = useState(null);
  const agents = data.agents;
  const selected = route.record === '' ? null : agents.find(a=>a.id===route.record) ?? agents[0];
  const rows = agents.filter(a=>matches(query, a.name, ...Object.values(a.contact)));
  if (viewer) {
    const row = viewer;
    return <ReviewEditor {...props} kind="人员证件" name={row.id} rec={row.recognition}
      close={()=>show(null)}/>;
  }
  const remove = () => open({
    kind:'delete', operation:'agentDelete', form:{id:selected.id, version:selected.recognition.version},
    title:'删除'+(selected.name || '这位授权代表')+'？',
    description:'身份证原件、识别结果和联系方式会一并删除。已选用此人的项目将停用该人选，需回项目设置重新选择。',
    after:()=>go('agents'),
  });
  return <div className="bf-lib-columns">
    <aside className="bf-stack bf-med bf-lib-people-side">
      <section className="bf-card bf-stack bf-side-card bf-med">
        <input type="search" className="bf-input" aria-label="搜索授权代表" placeholder="搜索姓名、职务、手机或邮箱"
          value={query} onChange={e=>setQuery(e.target.value)}/>
        {!rows.length && <span className="bf-empty">{agents.length?'没有匹配的授权代表。':'还没有授权代表。'}</span>}
        {rows.map(row=><button key={row.id} type="button" aria-pressed={row===selected}
          className={'bf-button bf-quiet bf-lib-nav-item'+(row===selected?' bf-tab-on':'')} onClick={()=>go('agents',{record:row.id})}>
          {row.name || '姓名待核对'}
          {row.warning ? pill(row.warning, row.warning.includes('过期') ? 'bf-pill-red' : 'bf-pill-amber')
            : row.contact.职务 ? <small className="bf-muted">{row.contact.职务}</small> : pill('已确认','bf-pill-green')}
        </button>)}
        {btn('＋ 新增授权代表',()=>{setQuery('');go('agents',{record:''});},{disabled:busy})}
      </section>
    </aside>
    <main className="bf-card bf-stack bf-lib-person-editor">
      <div className="bf-row">
        <h2 className="bf-h2 bf-grow">{selected?'授权代表资料':'新增授权代表'}</h2>
        {selected && btn('删除…',remove,{className:'bf-danger',disabled:busy})}
      </div>
      <span className="bf-med bf-muted">上传身份证正反面图片或 PDF，双面合在一页时请勾选，核对通过后自动确认。{selected && '换证后，已选用此人的项目需回项目设置重新选择。'}</span>
      <Representative {...props} key={selected?.id} row={selected} role="授权代表"
        review={show}/>
    </main>
  </div>;
}
