import { useState } from 'react';
import { btn, idSides, sideLabels, link, matches, pill, scanAccept, Thumbnail } from './LibraryUI.js';
import { IntakeActions, ReviewEditor, UploadButton } from './LibraryReview.jsx';

export function IdentityScans({rec, name, review, pending={}, sameImage, toggle, pick, remove, person, ...props}) {
  const {busy, choose} = props;
  const controls = side => rec && <IntakeActions {...props} kind="人员证件" name={name} rec={rec} review={review} side={side}/>;
  const back = idSides[1];
  const hasBack = rec?.files.some(f=>f.side===back);
  const changeMode = value => {
    if (value && hasBack && !person) return remove(back,true);
    if (value && (pending[back] || hasBack)) {
      props.open({kind:'delete',title:'切换为正反面合图？',
        description:hasBack?'保存人员时将删除单独的反面原件和整份识别结果，只识别正面栏的合图。':'将撤销反面选择，只使用正面栏的合图。',
        confirm:()=>{pick(back,undefined); toggle(true);}});
    } else toggle(value);
  };
  return <>
    {!person && controls()}
    <div className={person ? 'bf-stack bf-person-id' : 'bf-id-sides'}>
      {idSides.map((side,i)=>{
        if (i && sameImage) return null;
        const file = rec?.files.find(f=>f.side===side);
        const label = (person ? '身份证 · ' : '')+sideLabels[i];
        const selected = pending[side];
        const action = file || selected ? '替换' : '上传';
        const select = files => choose(scanAccept,upload=>pick(side,upload.token),files);
        const browse = () => select();
        return <div className={person ? 'bf-row bf-scan-row' : 'bf-soft bf-stack bf-id-side'} key={side}>
          <b className={person?'bf-grow':''}>{label}</b>
          {!person && <>
            <span className="bf-small bf-muted">{sameImage?'正反面合图':i?'签发机关、有效期限':'姓名、性别、民族、出生、住址、公民身份号码'}</span>
            {file ? <Thumbnail t={props.t} preview={props.preview} title={file.name}
              asset={{kind:rec.representative,name,file:file.file}}/>
              : <UploadButton className="bf-empty bf-dashed" disabled={busy} aria-label={'上传'+side}
                onClick={browse} onFiles={select}>点击或拖入{i?'反面':'正面'}图片 / 单页 PDF</UploadButton>}
          </>}
          <div className="bf-row bf-small">
            {selected ? <span className="bf-muted">待保存</span> : person && file && controls(side)}
            {link(action,browse,{disabled:busy,'aria-label':action+label})}
            {selected ? link('撤销选择',()=>pick(side,undefined)) :
              file && link('删除',()=>remove(side),{className:'bf-danger',disabled:busy,'aria-label':'删除'+label})}
          </div>
        </div>;
      })}
    </div>
    <label className="bf-small"><input type="checkbox" checked={sameImage} disabled={busy}
      onChange={e=>changeMode(e.target.checked)}/> 正反面在同一张图片上（只传正面栏）
    </label>
  </>;
}

export function Representative({role, row, review, ...props}) {
  const { profile, run, api, reload, busy, go, open } = props;
  const [contact, edit] = useState(row?.contact ?? {});
  const rec = row?.recognition;
  const fields = rec?.status.startsWith('已确认') && Object.fromEntries(rec.anchors.map(a=>[a.name,a.value]));
  const [combined, setCombined] = useState(false);
  const sameImage = rec?.files.length ? rec.sameImage : combined;
  const [uploadError, setUploadError] = useState('');
  const form = {role, ...(role === '法定代表人' ? {owner:profile.id} : {}), id:row?.id, version:rec?.version};
  const save = async changes => {
    const result = await api('representativeSave', {...form,...changes});
    await reload();
    if (!row && role === '授权代表') go('agents', {record:result.id});
  };
  const pick = async (side,token) => {
    setUploadError('');
    try { await save({scans:{[side]:token},sameImage}); }
    catch (error) { setUploadError(error.message.replace(/^bid library（资料库）失败：/u,'')); }
  };
  const remove = (side,combine=false) => open({
    kind:'delete',operation:'representativeSave',form:{...form,removeSide:side,sameImage:combine},
    title:combine?'删除单独的反面并切换为合图？':'删除'+side+'？',
    description:combine?'将删除反面原件和识别全文，整份识别作废。正面栏已有图片时，将按合图重新识别。':
      '将删除该面原件、识别全文和整份身份证识别结果。另一面原件和联系方式保留。',
    after:()=>{setCombined(combine);setUploadError('');},
  });
  return <div className="bf-stack bf-credential">
    <IdentityScans {...props} rec={rec} name={row?.id} review={()=>review(row)} sameImage={sameImage}
      toggle={value=>rec?.files.length ? run(()=>save({sameImage:value})) : setCombined(value)}
      pick={pick} remove={remove}/>
    {uploadError && <p className="bf-alert" role="alert">{uploadError}</p>}
    {row && <>
      {row.warning && !rec.status.startsWith('待上传') && <div className="bf-notice">{row.warning}，项目保留相关占位。</div>}
      {fields && <table className="bf-table bf-rep-table"><tbody>
        {['姓名','性别','民族','出生','住址','公民身份号码','签发机关','有效期限'].map(key=>{
          const value = key==='有效期限' ? [fields.有效期自,fields.有效期至].filter(Boolean).join(' 至 ') :
            key==='公民身份号码' ? fields[key]?.replace(/^(.{4}).+(.{4})$/u,'$1**********$2') : fields[key];
          return <tr key={key}><th scope="row">{key}</th><td>{value || '未填'}</td></tr>;
        })}
      </tbody></table>}
      <div className="bf-contact">{['职务','手机','邮箱'].map(k=><label key={k}>{k}
        <input className="bf-input" value={contact[k] ?? ''} aria-label={(row.name || role)+k}
          onChange={e=>edit({...contact,[k]:e.target.value})}/></label>)}</div>
      <div>{btn('保存职务和联系方式',()=>run(()=>save({contact})),{small:true,disabled:busy})}</div>
    </>}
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
      <span className="bf-med bf-muted">正反面传齐后一起识别，核对通过后自动确认。{selected && '换证后，已选用此人的项目需回项目设置重新选择。'}</span>
      <Representative {...props} key={selected?.id} row={selected} role="授权代表"
        review={show}/>
    </main>
  </div>;
}
