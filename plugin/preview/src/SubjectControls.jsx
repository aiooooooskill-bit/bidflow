import { useEffect, useState } from 'react';
import { LibraryDialog, link, scanAccept } from './LibraryUI.js';

export function SubjectSelect({ profiles, value, change, label = '所属主体', disabled }) {
  return <label className="bf-subject-select">{label}
    <select className="bf-input" value={value ?? ''} disabled={disabled} required
      onChange={event => change(event.target.value)}>
      {!value && <option value="">请选择主体</option>}
      {profiles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  </label>;
}

const title = row => row.title || row.fields?.项目名称 || row.recognition?.files[0].name || row.name;
const compare = (a, b) => a.normalize('NFKC').replace(/\s/gu, '') === b.normalize('NFKC').replace(/\s/gu, '');

export function Identity({ rec, profile, person, preview }) {
  const field = rec?.anchors?.find(a => a.name === rec.identity);
  if (!field || !profile) return null;
  const { name, value } = field;
  const hint = !value ? '未识别到' + name + '，请人工核对' : person ?
    (compare(value, person) ? '与人员姓名一致' : '与人员姓名不一致') :
    compare(value, profile.name) ? '与当前名称一致' : profile.aliases.some(s => compare(value, s)) ?
      '与曾用名一致' : '与所属主体不一致';
  const warn = preview ? !value || hint.includes('不一致') : field.reason;
  return <div className={'bf-small bf-identity ' + (warn ? 'bf-notice' : 'bf-muted')}>
    {name}　{value || '原件未列明'}<br/>{preview ? hint : field.reason || hint}
  </div>;
}

export function OwnerDialog({ t, model, profiles, common, execute }) {
  const [owner, setOwner] = useState('');
  const { row, category } = model;
  const current = profiles.find(p => p.id === row.owner);
  const target = profiles.find(p => p.id === owner);
  return <LibraryDialog t={t} {...common} title={current ? '改归主体' : '指定主体'}
    submitLabel={current ? '确认改归' : '确认指定'} disabled={!owner}
    submit={() => execute('assignOwner', { kind:category, name:row.name, file:row.file, binding:row.binding, owner })}>
    <strong>{title(row)}</strong>
    <div className="bf-muted">{current ? '当前所属主体　' + current.name : '缺少所属主体，不能使用'}</div>
    <SubjectSelect profiles={profiles.filter(p => p !== current)} value={owner} change={setOwner}
      label={current ? '改归至' : '所属主体'}/>
    {target && <Identity profile={target} rec={row.recognition} preview/>}
    {current && <div className="bf-notice">已选用这条资料的项目将保留原位置并暂停使用，请在项目中重新选择。
      {category === '业绩' && '业绩需要重新核对并勾选采纳。'}</div>}
    {row.sample && <div className="bf-muted">指定后仍需核对原件。正式投标前请替换测试样例。</div>}
  </LibraryDialog>;
}

export function SubjectBar({ data, profile, missing, assignment, go, route, choose, open, busy, move }) {
  const [expanded, expand] = useState(false);
  const assigned = assignment && data.profiles.find(p => p.id === assignment.owner);
  const samples = missing.filter((item, i) => missing.findIndex(m => m.kind === item.kind) === i);
  return <section className="bf-card bf-owner bf-med">
    <div className="bf-row">
      <SubjectSelect profiles={data.profiles} label="当前主体" value={profile?.id} disabled={busy}
        change={id => go(route.tab, { subject:data.profiles.find(p => p.id === id).name })}/>
      <span className="bf-muted bf-grow bf-small">{profile?.aliases.length ? '曾用名　' + profile.aliases.join('、') : ''}
        {!profile && link('请先新增投标主体', () => go('profile'))}</span>
      {missing.length > 0 && link('待指定主体 ' + missing.length, () => expand(!expanded), {'aria-expanded':expanded})}
    </div>
    {assigned && <div role="status" className="bf-owner-item">
      <span>{title(assignment.row)} 已{assignment.row.owner ? '改归' : '指定给'}{assigned.name}。</span>
      {link('查看该主体的' + assignment.kind + ' ›', () => go(
        {资质:'docs', 财务:'finance', 业绩:'cases', 人员:'people'}[assignment.kind],
        {subject:assigned.name, record:assignment.row.name}))}
    </div>}
    {missing.length > 0 && <div className="bf-stack bf-soft">
      <div className="bf-notice">缺少所属主体，不能使用　<span className="bf-small">不进入 ③④ 候选。正式投标前请替换测试样例。</span></div>
      {(expanded ? missing : samples)
        .map(({ row, kind }) => <div key={kind + (row.name || row.file)} className="bf-owner-item">
          <span className="bf-grow">{kind} · {title(row)} {row.sample && ' · 测试样例'}</span>
          {move(kind, row, '指定主体')}
          {row.file && link('替换扫描件', () => choose(scanAccept, file =>
            open({kind:'document', category:kind, row, file})), {disabled:busy})}
        </div>)}
      {missing.length > samples.length && link(expanded ? '收起列表' : '展开全部 ' + missing.length + ' 份', () => expand(!expanded))}
    </div>}
  </section>;
}

// ③④ 共用。只在用户选定另一家主体后才请求其资料，切换时丢弃旧请求。
export function useOtherChoices(kind, request) {
  const [owner, set] = useState(null);
  const [result, show] = useState({});
  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    request('subjectChoices', { kind, owner }, controller.signal)
      .then(rows => { if (!controller.signal.aborted) show({ rows }); })
      .catch(error => { if (!controller.signal.aborted) show({ error:error.message }); });
    return () => controller.abort();
  }, [kind, owner, request]);
  return { owner, ...result, change: id => { show({}); set(id); } };
}

export function OtherChoices({ others, choices, change }) {
  const { owner, rows, error } = choices;
  const selected = others.find(p => p.id === owner);
  return <>
    <SubjectSelect profiles={others} value={owner} label="1　选主体" change={change}/>
    {selected && <div className="bf-small">
      <b>2　选资料</b>　仅列已确认资料。加入后标注“其他主体：{selected.name}”，请确认招标文件允许。
      {error ? <p role="alert">{error}</p> : !rows ? <p>正在读取…</p> : !rows.length && <p>该主体暂无可用资料。</p>}
    </div>}
  </>;
}
