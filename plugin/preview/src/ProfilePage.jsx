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
        title:'取消'+row.draft+'？',description:'将删除本次上传的执照原件、识别全文和索引条目。已保存的档案不变。',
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
  const {data, profile, run, api, reload, busy, go, choose, setCreating} = props;
  const [editing, edit] = useState(null);
  const [viewer, show] = useState(null);
  const license = data.qualifications.find(r=>r.type==='营业执照');
  const bank = data.qualifications.findLast(r=>profile?.bank ? r.file===profile.bank :
    r.type==='开户许可证 / 基本存款账户信息');
  const review = row => show(row);
  if (viewer) {
    const row = viewer;
    return <ReviewEditor {...props} kind={row.role?'人员证件':'资质'} name={row.role ? row.id : undefined}
      rec={row.recognition} close={()=>show(null)}/>;
  }
  const uploadLicense = create => choose(scanAccept, async file=>{
    const result = await api(create?'subjectAdd':'documentSave',create?{upload:file.token}:
      {kind:'资质', owner:profile.id, license:true, file:license?.file, binding:license?.binding, upload:file.token});
    if (create) setCreating(result.file);
    await reload();
  });
  const start = (key,value) => edit({key, value, original:value, field:''});
  const reserved = editing?.key===null && data.reservedFields.includes(editing.field.trim());
  const editor = <form className="bf-profile-edit" onSubmit={e=>{
    e.preventDefault();
    if (reserved) return;
    run(async()=>{
      const key = editing.key ?? editing.field.trim();
      const result = await api('profileSave',{ subject:profile.name, adding:editing.key===null, fields:{[key]:editing.value},
        expected:{[key]:editing.original} });
      edit(null);
      await reload();
      if (result.subject !== profile.name) go('profile',{subject:result.subject});
    });
  }}>
    {editing?.key===null && <input className="bf-input" aria-label="字段名" placeholder="字段名" required
      onChange={e=>edit({...editing,field:e.target.value})}/>}
    {reserved && <span className="bf-alert" role="alert">{['地址','联系地址'].includes(editing.field.trim())
      ? '请在通讯地址中修改标书地址。' : '该字段来自营业执照或开户证明，请在上面修改。'}</span>}
    <textarea className="bf-input" aria-label={editing?.key || '字段值'} required value={editing?.value ?? ''}
      onChange={e=>edit({...editing,value:e.target.value})}/>
    <div className="bf-row">{btn('保存',null,{type:'submit',small:true,disabled:busy||reserved})}{link('取消',()=>edit(null))}</div>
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
    const value = profile.fields[key] ?? profile.details[key] ?? '';
    const removable = !data.licenseFields.includes(key) && (key in profile.fields || key in profile.details);
    const remove = () => props.open({
      kind:'delete', operation:'profileFieldDelete', form:{subject:profile.name,field:key,expected:{[key]:value}},
      title:'删除“'+key+'”？', description:'将删除此字段的档案值。'+(data.profileFields.includes(key)?'常用字段会保留空行。':''),
      after:()=>edit(null),
    });
    return <div className="bf-profile-row" key={key}>
      <b>{key}{key==='通讯地址' && <small className="bf-muted">（标书默认）</small>}</b>
      {editing?.key === key ? editor : <>
        <span>{value || <span className="bf-muted">未填</span>}</span>
        <div className="bf-row">{link('编辑',()=>start(key,value),{'aria-label':'编辑'+key,disabled:busy})}
          {removable && link('删除',remove,{'aria-label':'删除'+key,className:'bf-danger',disabled:busy})}</div>
      </>}
    </div>;
  };
  return <div className="bf-lib-columns">
    <nav className="bf-stack bf-lib-nav bf-lib-subject-nav">
      <div className="bf-small bf-muted bf-lib-nav-label">投标主体</div>
      {data.profiles.map(p=><div key={p.id} className="bf-subject-item"><button className={'bf-button bf-quiet bf-lib-nav-item bf-lib-subject-item'+(p===profile?' bf-tab-on':'')}
        type="button" onClick={()=>go('profile',{subject:p.name})}>{p.name}{p.default && <small>默认主体</small>}</button>
        {!p.default && link('删除…',()=>removeSubject(p),{className:'bf-danger',disabled:busy,'aria-label':'删除主体'+p.name})}</div>)}
      {btn('＋ 新增主体',()=>uploadLicense(true),{disabled:busy})}
      <div className="bf-small bf-muted bf-lib-subject-help">上传营业执照图片或 PDF，识别名称后建档。默认主体不能删除。</div>
    </nav>
    <main className="bf-stack bf-lib-profile-main">
      <LicenseQueue {...props} review={review}/>
      {profile && <>
        <section className="bf-card bf-stack bf-side-card bf-med bf-credential">
          <div className="bf-row"><h3 className="bf-h2 bf-grow">基本信息</h3>
            {btn(license?'重新上传营业执照':'上传营业执照',()=>uploadLicense(false),{disabled:busy,primary:true})}</div>
          {license && <div className="bf-row">{link('资质 / 营业执照 · '+license.id,()=>go('docs'))}
            {license.obsolete ? pill(license.status,'bf-pill-amber') :
              <IntakeActions {...props} kind="资质" rec={license.recognition} review={()=>review(license)}/>}</div>}
          {header}
          {data.licenseFields.map(field)}
        </section>
        <section className="bf-card bf-stack bf-side-card bf-med bf-credential">
          <div className="bf-row"><h3 className="bf-h2 bf-grow">手填字段</h3>{btn('＋ 增加字段',()=>start(null,''),{small:true,disabled:busy})}</div>
          {editing?.key===null && editor}
          {header}
          {[...new Set([...data.profileFields,...Object.keys(profile.fields),...Object.keys(profile.details)])]
            .filter(k=>!data.reservedFields.includes(k)).map(field)}
        </section>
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
          <span className="bf-muted">上传正反面图片或 PDF，双面合在一页时请勾选，姓名须与营业执照一致。</span>
          <Representative {...props} key={profile.legal?.id} row={profile.legal} role="法定代表人" review={review}/>
        </section>
      </>}
    </main>
  </div>;
}
