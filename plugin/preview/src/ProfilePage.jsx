import { useState } from 'react';
import { btn, link, pill, scanAccept } from './LibraryUI.js';
import { Representative } from './Representatives.jsx';
import { IntakeActions, ReviewEditor } from './LibraryReview.jsx';

const evidence = (row, name) => row?.recognition?.anchors?.find(a => a.name === name);
const confirmed = row => row?.recognition?.status.startsWith('已确认');

function LicenseChange({ row, review, run, api, reload, go, busy, ...props }) {
  const [accept, set] = useState([]);
  const { file, owner, comparison, recognition:rec } = row;
  const decide = cancel => run(async () => {
    const result = await api('licenseDecide', { file, owner, version:rec.version, cancel, accept, expected:comparison });
    await reload();
    if (result.subject) go('profile', { subject:result.subject });
  });
  return <section className="bf-card bf-stack bf-side-card bf-med bf-credential">
    <div className="bf-row"><strong className="bf-grow">{row.draft || '核对档案'} · {rec.files[0].name}</strong>
      <IntakeActions {...{run,api,reload,busy,rec,file}} kind="资质" review={()=>review(row)}/>
      {row.draft && link('取消'+row.draft, ()=>decide(true), {disabled:busy})}</div>
    {comparison && <>
      <span className="bf-muted">勾选要采用的新值。未勾选的差异项保留原值，手填项不受影响。</span>
      {comparison.map(d => {
        const a = evidence(row,d.field);
        return <label key={d.field} className="bf-profile-row">
          <b>{d.field} {d.manual && pill('手改')}</b><span>当前档案　{d.current || '空白'}</span>
          {a.page ? link('新证 · 第 '+a.page+' 页　'+(d.value || '未载明'),e=>{e.preventDefault();review(row,a);}) : '新证未载明'}
          <span><input type="checkbox" aria-label={'采用'+d.field} checked={accept.includes(d.field)} disabled={!d.value}
            onChange={e => set(e.target.checked ? [...accept,d.field] : accept.filter(k=>k!==d.field))}/> 采用</span>
        </label>;
      })}
      <div className="bf-row"><span className="bf-grow">采用 {accept.length} 项，保留 {comparison.length-accept.length} 项</span>
        {btn(row.draft ? '确认换照' : '确认档案',()=>decide(false),{primary:true,disabled:busy})}</div>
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
  const review = (row, citation) => show({ row, citation });
  if (viewer) {
    const { row, citation } = viewer;
    return <ReviewEditor {...props} kind={row.role?'人员证件':'资质'} name={row.role ? row.id : undefined}
      rec={row.recognition} citation={citation} close={()=>show(null)}/>;
  }
  const uploadLicense = create => choose(scanAccept, async file=>{
    const result = await api(create?'subjectAdd':'documentSave',create?{upload:file.token}:
      {kind:'资质', owner:profile.id, license:true, file:license?.file, binding:license?.binding, upload:file.token});
    if (create) setCreating(result.file);
    await reload();
  });
  const start = (key,value) => edit({key, value, original:value});
  const editor = <form className="bf-profile-edit" onSubmit={e=>{
    e.preventDefault();
    run(async()=>{
      const key = editing.key ?? editing.field.trim();
      const result = await api('profileSave',{ subject:profile.name, fields:{[key]:editing.value},
        expected:{[key]:editing.original} });
      edit(null);
      await reload();
      if (result.subject !== profile.name) go('profile',{subject:result.subject});
    });
  }}>
    {editing?.key===null && <input className="bf-input" aria-label="字段名" placeholder="字段名" required
      onChange={e=>edit({...editing,field:e.target.value})}/>}
    <textarea className="bf-input" aria-label={editing?.key || '字段值'} required value={editing?.value ?? ''}
      onChange={e=>edit({...editing,value:e.target.value})}/>
    <div className="bf-row">{btn('保存',null,{type:'submit',small:true,disabled:busy})}{link('取消',()=>edit(null))}</div>
  </form>;
  const field = key => {
    const value = profile.fields[key] ?? profile.details[key] ?? '';
    const a = evidence(license,key);
    const different = a && a.value !== value;
    return <div className="bf-profile-row" key={key}>
      <b>{key}</b>
      {editing?.key === key ? editor : <>
        <span>{value || '—'} {profile.retained.includes(key) ? pill('保留原值','bf-pill-amber') : profile.manual.includes(key) && pill('手改')}</span>
        <span className="bf-table-detail">{different && <small className="bf-warn">现证与档案不同　</small>}
          {a?.page ? link('第 '+a.page+' 页　'+a.quote,()=>review(license,a)) : data.licenseFields.includes(key)?'缺少现证出处':'手填'}</span>
        {link('编辑',()=>start(key,value),{'aria-label':'编辑'+key,disabled:busy})}
      </>}
    </div>;
  };
  return <div className="bf-lib-columns">
    <nav className="bf-stack bf-lib-nav bf-lib-subject-nav">
      <div className="bf-small bf-muted bf-lib-nav-label">投标主体</div>
      {data.profiles.map(p=><button key={p.id} className={'bf-button bf-quiet bf-lib-nav-item bf-lib-subject-item'+(p===profile?' bf-tab-on':'')}
        type="button" onClick={()=>go('profile',{subject:p.name})}>{p.name}{p.default && <small>默认主体</small>}</button>)}
      {btn('＋ 新增主体',()=>uploadLicense(true),{disabled:busy})}
      <div className="bf-small bf-muted bf-lib-subject-help">上传营业执照图片或 PDF，识别名称后建档。</div>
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
          <div className="bf-profile-row bf-small bf-muted"><span>字段</span><span>档案值</span><span>现证出处 · 点摘句预览</span><span>操作</span></div>
          {data.licenseFields.filter(k=>k!=='经营范围').map(field)}
          {field('经营范围')}
        </section>
        <section className="bf-card bf-stack bf-side-card bf-med bf-credential">
          <div className="bf-row"><h3 className="bf-h2 bf-grow">手填字段</h3>{btn('＋ 增加字段',()=>start(null,''),{small:true,disabled:busy})}</div>
          {editing?.key===null && editor}
          {Object.keys(profile.fields).filter(k=>!data.licenseFields.includes(k)).map(field)}
          {field('组织机构')}
        </section>
        <section className="bf-card bf-stack bf-side-card bf-med bf-credential">
          <div className="bf-row"><h3 className="bf-h2 bf-grow">银行信息 · 只读</h3>{link('去资质上传 ›',()=>go('docs'))}</div>
          {bank && <div className="bf-row">来源　{bank.type} · {bank.id}
            {bank.obsolete ? pill(bank.status,'bf-pill-amber') :
              <IntakeActions {...props} kind="资质" rec={bank.recognition} review={()=>review(bank)}/>}</div>}
          {confirmed(bank) ? ['户名','账号','开户银行'].map(k=>{
            const a=evidence(bank,k);
            return <div className="bf-row" key={k}>{k}　{a.value || '待补'} {a.page && link('第 '+a.page+' 页　'+a.quote,()=>review(bank,a))}</div>;
          }) : <span className="bf-warn">开户证明{bank?'待确认':'缺失'}，项目保留占位，⑤ 提醒补齐。</span>}
        </section>
        <section className="bf-card bf-stack bf-side-card bf-med bf-credential">
          <h3 className="bf-h2">法定代表人</h3>
          <span className="bf-muted">上传正反面图片或 PDF，双面合在一页时请勾选，姓名须与营业执照一致。</span>
          <Representative {...props} key={profile.legal?.id} row={profile.legal} role="法定代表人" review={review}/>
        </section>
      </>}
    </main>
  </div>;
}
