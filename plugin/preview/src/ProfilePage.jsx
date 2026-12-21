import { useState } from 'react';
import { btn, link, pill, scanAccept } from './LibraryUI.js';
import { Representative } from './Representatives.jsx';
import { IntakeActions, ReviewEditor } from './LibraryReview.jsx';

const confirmed = row => row?.recognition?.status.startsWith('已确认');

function LicenseChange({ row, review, run, api, reload, go, busy, ...props }) {
  const [accept, set] = useState([]);
  const { file, owner, comparison, recognition:rec } = row;
  const decide = () => run(async () => {
    const result = await api('licenseDecide', { file, owner, version:rec.version, accept, expected:comparison });
    await reload();
    if (result.subject) go('profile', { subject:result.subject });
  });
  return <section className="bf-card bf-stack bf-side-card bf-med bf-credential">
    <div className="bf-row"><strong className="bf-grow">{row.draft || '核对档案'} · {rec.files[0].name}</strong>
      <IntakeActions {...{run,api,reload,busy,rec,file}} kind="资质" review={()=>review(row)}/>
      {row.draft && link('取消'+row.draft, ()=>props.open({
        kind:'delete',operation:'licenseDecide',form:{file,owner,version:rec.version,cancel:true},
        after:()=>go('profile'), title:'取消'+row.draft+'？',description:'将删除本次上传的执照原件、识别全文和索引条目。已保存的档案不变。',
      }), {disabled:busy})}</div>
    {comparison && <>
      <span className="bf-muted">勾选要采用的新值。未勾选的字段沿用当前档案。</span>
      {comparison.map(d => {
        return <label key={d.field} className="bf-profile-row bf-change-row">
          <b>{d.field}</b><span>当前档案　{d.current || '空白'}</span>
          <span>新证　{d.value || '未载明'}</span>
          <span><input type="checkbox" aria-label={'采用'+d.field} checked={accept.includes(d.field)} disabled={!d.value}
            onChange={e => set(e.target.checked ? [...accept,d.field] : accept.filter(k=>k!==d.field))}/> 采用</span>
        </label>;
      })}
      <div className="bf-row"><span className="bf-grow">采用 {accept.length} 项，保留 {comparison.length-accept.length} 项</span>
        {btn(row.draft ? '确认换照' : '确认档案',decide,{primary:true,disabled:busy})}</div>
    </>}
  </section>;
}

export function LicenseQueue(props) {
  return [...props.data.licenseDrafts,...props.data.qualifications.filter(r=>r.comparison)]
    .map(row=><LicenseChange {...props} key={row.recognition.version+JSON.stringify(row.comparison)} row={row}/>);
}

export function ProfilePage(props) {
  const {data, profile, run, api, reload, busy, go, choose, route} = props;
  const creating = route.newSubject;
  const [draft, setDraft] = useState({});
  const fields = creating ? draft : {...profile?.fields,...profile?.details};
  const manual = Object.keys(fields).filter(k=>!data.reservedFields.includes(k));
  const [editing, edit] = useState(null);
  const [viewer, show] = useState(null);
  const license = data.qualifications.find(r=>r.type==='营业执照');
  const bank = data.qualifications.findLast(r=>profile?.bank ? r.file===profile.bank :
    r.type==='开户许可证 / 基本存款账户信息');
  const review = row => show(row);
  const pending = data.licenseDrafts.find(r=>r.file===route.draftFile);
  if (viewer || pending?.recognition.anchors) {
    const row = viewer || pending;
    return <ReviewEditor {...props} kind={row.role?'人员证件':'资质'} name={row.role ? row.id : undefined}
      rec={row.recognition} close={()=>viewer ? show(null) : go('profile')}/>;
  }
  const uploadLicense = create => choose(scanAccept, async file=>{
    const result = await api(create?'subjectAdd':'documentSave',create?{upload:file.token,fields:draft}:
      {kind:'资质', owner:profile.id, license:true, file:license?.file, binding:license?.binding, upload:file.token});
    await reload();
    if (create) go('profile',{draftFile:result.file});
  });
  const saveSubject = () => run(async()=>{
    const {subject} = await api('subjectCreate',{fields:draft});
    await reload();
    go('profile',{subject});
  });
  const start = (key,value='') => edit({key, value, original:value, field:'', adding:key===null || !Object.hasOwn(fields,key)});
  const custom = editing?.key===null;
  const fieldName = editing?.key ?? editing?.field.trim();
  const reserved = custom && data.reservedFields.includes(fieldName);
  const duplicate = custom && Object.hasOwn(fields,fieldName);
  const editor = editing && <form className="bf-profile-edit" onSubmit={e=>{
    e.preventDefault();
    if (reserved || duplicate || !fieldName || !editing.value.trim()) return;
    if (creating) {
      setDraft({...draft,[fieldName]:editing.value.trim()});
      edit(null);
      return;
    }
    run(async()=>{
      const result = await api('profileSave',{subject:profile.name,adding:editing.adding && !data.licenseFields.includes(fieldName),
        fields:{[fieldName]:editing.value},expected:{[fieldName]:editing.original}});
      edit(null);
      await reload();
      if (result.subject !== profile.name) go('profile',{subject:result.subject});
    });
  }}>
    {custom && <input className="bf-input" aria-label="字段名" placeholder="字段名" required autoFocus
      onChange={e=>edit({...editing,field:e.target.value})}/>}
    {reserved && <span className="bf-alert" role="alert">{['地址','联系地址'].includes(fieldName)
      ? '请在通讯地址中修改标书地址。' : '该字段来自营业执照或开户证明，请在上面修改。'}</span>}
    {duplicate && <span className="bf-alert" role="alert">该字段已存在，请直接编辑。</span>}
    <textarea className="bf-input" aria-label={editing.key || '字段值'} required autoFocus={!custom} value={editing.value}
      onChange={e=>edit({...editing,value:e.target.value})}/>
    <div className="bf-row">{btn('保存',null,{type:'submit',small:true,disabled:busy||reserved||duplicate})}{link('取消',()=>edit(null))}</div>
  </form>;
  const removeSubject = p => props.open({
    kind:'delete', operation:'subjectDelete', form:{owner:p.id,counts:p.counts},
    title:'删除主体“'+p.name+'”？',
    description:'将删除主体档案、'+Object.entries(p.counts).map(([name,n])=>name+' '+n+(name==='人员'||name==='法定代表人'?' 人':' 份')).join('、')+
      '，包括原件、识别全文、发票和索引条目。共用授权代表和方案模块保留。',
    after:()=>go('profile',{subject:profile===p ? data.profiles.find(r=>r.default)?.name : profile.name}),
  });
  const header = <div className="bf-profile-row bf-small bf-muted"><span>字段</span><span>档案值</span><span>操作</span></div>;
  const field = key => {
    const value = fields[key] ?? '';
    const removable = !data.licenseFields.includes(key);
    const remove = () => props.open({
      kind:'delete', title:'删除字段“'+key+'”？', description:'字段名和值一起删除。',
      ...(creating ? {confirm:()=>{
        const next = {...draft};
        delete next[key];
        setDraft(next);
      }} : {operation:'profileFieldDelete', form:{subject:profile.name,field:key,expected:{[key]:value}},after:()=>edit(null)}),
    });
    return <div className="bf-profile-row" key={key}>
      <b>{key}{key==='通讯地址' && <small className="bf-muted">（标书默认）</small>}</b>
      {editing?.key === key ? editor : <>
        <span>{value || <span className="bf-muted">未填</span>}</span>
        <div className="bf-row">{link('编辑',()=>start(key,value),{'aria-label':'编辑'+key,disabled:busy})}
          {removable && link('删除字段',remove,{'aria-label':'删除字段'+key,className:'bf-danger',disabled:busy})}</div>
      </>}
    </div>;
  };
  return <div className="bf-lib-columns">
    <nav className="bf-stack bf-lib-nav bf-lib-subject-nav">
      <div className="bf-small bf-muted bf-lib-nav-label">投标主体</div>
      {data.profiles.map(p=><div key={p.id} className="bf-subject-item"><button className={'bf-button bf-quiet bf-lib-nav-item bf-lib-subject-item'+(!creating && !pending && p===profile?' bf-tab-on':'')}
        type="button" onClick={()=>go('profile',{subject:p.name})}>{p.name}{p.default && <small>默认主体</small>}</button>
        {!p.default && link('删除…',()=>removeSubject(p),{className:'bf-danger',disabled:busy,'aria-label':'删除主体'+p.name})}</div>)}
      {(creating || pending) && <div className="bf-button bf-lib-nav-item bf-lib-subject-item bf-tab-on">新主体（未保存）
        <small>{pending?'等待执照核对':'填好名称后保存'}</small></div>}
      {btn('＋ 新增主体',()=>go('profile',{newSubject:true}),{disabled:busy||creating})}
      <div className="bf-small bf-muted bf-lib-subject-help">新增后在右侧手填，或上传营业执照识别填充。默认主体不能删除。</div>
    </nav>
    <main className="bf-stack bf-lib-profile-main">
      {!creating && <LicenseQueue {...props} review={review}/>}
      {!pending && (creating || profile) && <>
        {creating ? <section className="bf-card bf-stack bf-side-card bf-med bf-credential">
          <div className="bf-row"><h3 className="bf-h2 bf-grow">基本信息 · 新主体</h3>
            {btn('上传营业执照识别填充',()=>uploadLicense(true),{disabled:busy||!!editing,primary:true})}</div>
          <p className="bf-muted">可以直接填写，也可以上传营业执照图片或 PDF。核对确认后只补空白字段，保留手填值。</p>
          <div className="bf-profile-row bf-small bf-muted"><span>字段</span><span>档案值</span></div>
          {data.licenseFields.map(key=>{
            const required = key==='投标人名称';
            return <label key={key} className="bf-profile-row bf-new-subject">
              <b>{key}{required && <span className="bf-danger"> *</span>}</b>
              <input className="bf-input" aria-label={key} required={required} placeholder={required?'必填':'可留空'}
                value={draft[key]??''} onChange={e=>setDraft({...draft,[key]:e.target.value})}/>
            </label>;
          })}
        </section> : <section className="bf-card bf-stack bf-side-card bf-med bf-credential">
          <div className="bf-row"><h3 className="bf-h2 bf-grow">基本信息</h3>
            {btn(license?'重新上传营业执照':'上传营业执照',()=>uploadLicense(false),{disabled:busy,primary:true})}</div>
          {license && <div className="bf-row">{link('资质 / 营业执照 · '+license.id,()=>go('docs'))}
            {license.obsolete ? pill(license.status,'bf-pill-amber') :
              <IntakeActions {...props} kind="资质" rec={license.recognition} review={()=>review(license)}/>}</div>}
          {header}
          {data.licenseFields.map(field)}
        </section>}
        <section className="bf-card bf-stack bf-side-card bf-med bf-credential">
          <div className="bf-row"><h3 className="bf-h2 bf-grow">手填字段</h3>{btn('＋ 增加字段',()=>start(null,''),{small:true,disabled:busy})}</div>
          {custom && editor}
          {manual.length || editing?.adding && !custom ? header : <span className="bf-muted">还没有手填字段。</span>}
          {manual.map(field)}
          {editing?.adding && !custom && !data.licenseFields.includes(fieldName) && field(fieldName)}
          <div className="bf-row bf-profile-quick"><span className="bf-muted">＋ 常用字段</span>
            {data.profileFields.filter(key=>!Object.hasOwn(fields,key) && key!==editing?.key).map(key=>
              btn(key,()=>start(key),{key,small:true,disabled:busy}))}
            {btn('自定义…',()=>start(null),{small:true,disabled:busy})}
          </div>
        </section>
        {creating ? <div className="bf-row">
          <span className="bf-muted bf-grow">银行信息、法定代表人在保存主体后出现。</span>
          {btn('取消',()=>go('profile'),{disabled:busy})}
          {btn('保存主体',saveSubject,{primary:true,disabled:busy||!!editing||!draft.投标人名称?.trim()})}
        </div> : <>
        <section className="bf-card bf-stack bf-side-card bf-med bf-credential">
          <div className="bf-row"><h3 className="bf-h2 bf-grow">银行信息 · 只读</h3>{link('去资质上传 ›',()=>go('docs'))}</div>
          {bank && <div className="bf-row">来源　{bank.type} · {bank.id}
            {bank.obsolete ? pill(bank.status,'bf-pill-amber') :
              <IntakeActions {...props} kind="资质" rec={bank.recognition} review={()=>review(bank)}/>}</div>}
          {confirmed(bank) ? ['户名','账号','开户银行'].map(k=>{
            const a=bank.recognition.anchors.find(item=>item.name===k);
            return <div className="bf-profile-row" key={k}><b>{k}</b><span>{a.value || '待补'}</span></div>;
          }) : <span className="bf-warn">开户证明{bank?'待确认':'缺失'}，项目保留占位，⑤ 提醒补齐。</span>}
        </section>
        <section className="bf-card bf-stack bf-side-card bf-med bf-credential">
          <div className="bf-row"><h3 className="bf-h2 bf-grow">法定代表人</h3>
            {profile.legal && btn('删除…',()=>props.open({
              kind:'delete', operation:'legalDelete', form:{id:profile.legal.id,version:profile.legal.recognition.version},
              title:'删除法定代表人资料？', description:'身份证原件、识别全文、识别结果和联系方式将一起删除。营业执照和基本信息中的姓名保留。',
            }),{className:'bf-danger',disabled:busy})}</div>
          <span className="bf-muted">正反面传齐后一起识别，姓名须与营业执照一致。</span>
          <Representative {...props} key={profile.legal?.id} row={profile.legal} role="法定代表人" review={review}/>
        </section>
        </>}
      </>}
    </main>
  </div>;
}
