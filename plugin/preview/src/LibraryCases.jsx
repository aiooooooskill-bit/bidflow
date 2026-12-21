import { SubjectSelect } from './SubjectControls.jsx';
import { useState } from 'react';
import { btn, link, matches } from './LibraryUI.js';
import { ContractFiles, IntakeActions, MultiUpload, ReviewEditor, searchable, statusPill } from './LibraryReview.jsx';

export function CasesPage(props) {
  const { data, route, run, reload, api, busy, open, t } = props;
  const [owner, setOwner] = useState(props.profile?.id);
  const [selected,set] = useState(route.record);
  const [detail,show] = useState(true);
  const [recent,track] = useState([]);
  const [query,search] = useState('');
  const [year,setYear] = useState('');
  const [orderState,remember] = useState(null);
  const row = data.cases.find(c=>c.name===selected);
  const view = (name,detail) => { remember(null); set(name); show(detail); };
  const close = () => view(null,false);
  const save = async (uploads,name) => {
    const result = await api('caseSave',{uploads,name,owner:name ? row.owner : owner});
    track(previous=>[result.name,...previous.filter(id=>id!==result.name)]);
    await reload();
    if (!name && owner !== props.profile.id) props.go('cases', {subject:data.profiles.find(p=>p.id===owner).name});
    close();
  };
  const remove = row => open({kind:'delete',operation:'caseDelete',form:{name:row.name},
    title:t('libDeleteNamed',{name:row.fields.项目名称 || row.recognition.files[0].name}),
    description:'合同、全文和发票附件将一起删除。',after:close});
  if (row?.recognition.anchors) return <>
    <div className="bf-row"><span className="bf-grow">合同文件按顺序连续编页，调序后请重新确认。</span>
      <MultiUpload {...props} label="替换合同" accept=".pdf" submit={tokens=>save(tokens,row.name)}/>
      {link('删除…',()=>remove(row),{className:'bf-danger'})}</div>
    <ReviewEditor {...props} key={row.recognition.version+detail} kind="业绩" row={row} name={row.name}
      rec={row.recognition} close={close} detail={detail && row.status.startsWith('已确认')} edit={()=>show(false)}
      orderState={orderState} remember={remember} />
  </>;
  const years = [...new Set(data.cases.map(c=>c.status.startsWith('已确认') && c.fields.签订日期?.slice(0,4)).filter(Boolean))].sort().reverse();
  const queue = data.cases.filter(c=>!c.recognition.anchors || recent.includes(c.name) || c.status==='待确认')
    .sort((a,b)=>(recent.indexOf(a.name)+1||Infinity)-(recent.indexOf(b.name)+1||Infinity));
  const rows = data.cases.filter(c=>c.status.startsWith('已确认') && matches(query,...Object.values(c.fields),searchable(c.recognition),...c.recognition.files.map(f=>f.name))
    && (!year || c.fields.签订日期?.startsWith(year)));
  return <>
    <section className="bf-card bf-stack bf-side-card bf-med">
      <h2 className="bf-h2">新增业绩</h2>
      <div className="bf-muted">一次上传一条业绩，可多选 PDF。按上传顺序连续编页。</div>
      <SubjectSelect profiles={data.profiles} value={owner} change={setOwner}/>
      <MultiUpload {...props} label="选择文件" accept=".pdf" drop submit={tokens=>save(tokens)}/>
      {queue.length>0 && <div className="bf-scroll"><table className="bf-table bf-lib-queue">
        <thead><tr>{['业绩','合同文件','状态','操作'].map(v=><th key={v}>{v}</th>)}</tr></thead>
        <tbody>{queue.map(c=><tr key={c.name}>
          <td>{c.status.startsWith('已确认') ? c.fields.项目名称 : c.recognition.files[0].name}<div className="bf-table-detail">{c.recognition.files.length} 份 PDF</div></td>
          <td><ContractFiles {...props} row={c} queue/></td>
          <td><IntakeActions {...props} kind="业绩" name={c.name} rec={c.recognition}
            review={()=>view(c.name,false)}/></td>
          <td>{!c.recognition.anchors && props.move('业绩',c)}{c.status.startsWith('已确认') && link('查看详情 ›',()=>view(c.name,true))}
            {link('删除…',()=>remove(c),{className:'bf-danger',disabled:busy})}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>
    <div className="bf-row"><h2 className="bf-h2 bf-grow">业绩 · {data.cases.length}</h2>
      <input className="bf-input" type="search" value={query} placeholder="搜索业绩" aria-label="搜索业绩" onChange={e=>search(e.target.value)}/>
      <select className="bf-input" aria-label="签订年份" value={year} onChange={e=>setYear(e.target.value)}>
        <option value="">全部年份</option>{years.map(y=><option key={y}>{y}</option>)}</select></div>
    <div className="bf-card bf-table-card bf-scroll"><table className="bf-table bf-lib-case-list">
      <thead><tr>{['项目名称','甲方全称','合同金额（元）','签订日期','服务期','状态','操作'].map(v=><th key={v}>{v}</th>)}</tr></thead>
      <tbody>{rows.map(c=>{
        const r=c.recognition;
        return <tr key={c.name}><td>{link(c.fields.项目名称||r.files[0].name,()=>view(c.name,true))}</td>
          <td>{c.fields.甲方全称}</td>
          <td>{c.fields.合同金额 && Number(c.fields.合同金额).toLocaleString('zh-CN',{minimumFractionDigits:2})}</td>
          <td>{c.fields.签订日期}</td><td>{[c.fields.服务期开始,c.fields.服务期结束].filter(Boolean).join(' 至 ')}</td>
          <td>{statusPill(r.status)}</td>
          <td>{props.move('业绩',c)}{btn('删除…',()=>remove(c),{disabled:busy,small:true,className:'bf-danger'})}</td></tr>;
      })}</tbody></table>
      {!rows.length && <p className="bf-side-card bf-empty">{data.cases.length?'没有符合条件的业绩。':'还没有业绩记录。'}</p>}</div>
  </>;
}
