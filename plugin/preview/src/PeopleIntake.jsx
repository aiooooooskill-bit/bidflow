import { useRef, useState } from 'react';
import { IntakeActions, UploadButton } from './LibraryReview.jsx';
import { btn, checkFile, link, scanAccept } from './LibraryUI.js';

// 逐个上传，单个失败不影响其余。
export async function uploadEach(files, { upload, add, step }) {
  const failed = [];
  for (const [i, file] of files.entries()) {
    step(i + 1, files.length);
    try {
      checkFile(file, scanAccept);
      await add((await upload(file)).token);
    } catch (error) {
      failed.push(file.name + '：' + error.message);
    }
  }
  return failed;
}

export function CardUpload({ profile, busy, run, upload, api, reload }) {
  const input = useRef(null);
  const [step, setStep] = useState('');
  const [failed, setFailed] = useState([]);
  const send = list => {
    const files = Array.from(list);
    if (!files.length || busy || !profile) return;
    run(async () => {
      try {
        setFailed(await uploadEach(files, { upload, step: (i, n) => setStep('上传中 ' + i + '/' + n),
          add: token => api('personIntakeAdd', { owner: profile.id, upload: token }) }));
        await reload();
      } finally {
        setStep('');
      }
    });
  };
  return <>
    <UploadButton className="bf-button bf-primary" disabled={busy || !profile} onClick={() => input.current.click()}
      onFiles={send}>{step || '＋ 传证件'}</UploadButton>
    <input hidden type="file" multiple accept={scanAccept} ref={input} aria-label="传证件"
      onChange={e => { send(e.target.files); e.target.value = ''; }}/>
    <div className="bf-small bf-muted">一个文件放一个人的一种证件；身份证正反面可以是两张图，也可以在同一张图上。</div>
    {failed.map(text => <div key={text} role="alert" className="bf-alert bf-small">{text}</div>)}
  </>;
}

const typeOf = row => row.type === '身份证件' && row.side ? '身份证' + row.side : row.type;
const keyOf = row => (row.create ? 'new:' : 'old:') + row.person;

function IntakeRow({ row, names, props }) {
  const { api, reload, run, busy, preview, open } = props;
  const [name, setName] = useState(null);
  const rec = row.recognition;
  const file = rec.files[0];
  const ref = { id: row.id, version: rec.version };
  const choose = choice => run(async () => {
    await api('personIntakeChoose', { ...ref, choice });
    await reload();
  });
  const pick = value => {
    setName(value === 'name' ? '' : null);
    if (value === 'later') choose({ later: true });
    else if (/^(?:old|new):/u.test(value)) choose({ person: value.slice(4), create: value.startsWith('new:') });
  };
  const chosen = row.person ? keyOf(row) : '';
  const waiting = row.state === 'busy' || row.state === 'failed';
  return <div className="bf-row bf-intake-row">
    <div className="bf-grow">
      {link(file.name, () => preview({ kind: rec.representative, name: row.id, file: file.file }, file.name))}
      <span className="bf-small bf-muted">{[typeOf(row), row.holder && '持证人 ' + row.holder].filter(Boolean).join(' · ')}</span>
      {row.reason && !waiting && <span className="bf-warn bf-small">{row.reason}</span>}
    </div>
    {waiting && <IntakeActions {...props} kind="人员证件" name={row.id} file={file.file} rec={rec}/>}
    {row.state === 'conflict' && <>
      {btn(row.replace ? '替换' : '用这份', () => choose({ use: true }), { small: true, disabled: busy })}
      {btn('不归入', () => choose({ later: true }), { small: true, disabled: busy, className: 'bf-quiet' })}</>}
    {row.state === 'choose' && row.type === '身份证件' && !row.side && ['正面', '反面', '合图'].map(side =>
      btn(side, () => choose({ side }), { key: side, small: true, disabled: busy }))}
    {row.suggest && btn('归入 ' + row.suggest.person, () => choose(row.suggest), { small: true, disabled: busy })}
    {(row.state === 'choose' || row.state === 'ready') && (name === null ?
      <select className="bf-input" aria-label={file.name + ' 归给谁'} value={chosen} disabled={busy} onChange={e => pick(e.target.value)}>
        <option value="" disabled>需要你选</option>
        {names.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        <option value="name">新建，填写姓名…</option>
        <option value="later">暂不处理</option>
      </select> :
      <form className="bf-row" onSubmit={e => { e.preventDefault(); if (name.trim()) pick('new:' + name.trim()); }}>
        <input className="bf-input" autoFocus aria-label="新人员姓名" placeholder="姓名" value={name} onChange={e => setName(e.target.value)}/>
        {btn('确定', null, { type: 'submit', small: true, disabled: busy || !name.trim() })}
        {link('取消', () => setName(null))}</form>)}
    {link('删除', () => open({ kind: 'delete', operation: 'personIntakeDelete', form: ref, title: '删除“' + file.name + '”？',
      description: '将删除这份待归证件的原件和识别结果，人员档案不受影响。' }), { className: 'bf-danger', disabled: busy })}
  </div>;
}

export function PeopleIntake(props) {
  const { data, profile, run, api, reload, busy } = props;
  const [result, setResult] = useState(null);
  const rows = data.peopleIntake;
  const reading = rows.filter(r => r.state === 'busy').length;
  const ready = rows.filter(r => r.state === 'ready');
  const groups = ready.reduce((map, r) => map.set(keyOf(r), [...map.get(keyOf(r)) ?? [], r]), new Map());
  const fresh = new Set(rows.flatMap(r => [r, r.suggest]).filter(r => r?.person && r.create).map(r => r.person));
  const names = [...data.people.map(p => ['old:' + p.name, p.name]), ...[...fresh].map(n => ['new:' + n, '新建：' + n])];
  const rest = rows.filter(r => r.state !== 'ready' && r.state !== 'busy');
  const list = items => items.map(row => <IntakeRow key={row.id} {...{ row, names, props }}/>);
  const save = () => run(async () => {
    try {
      setResult(await api('personIntakeSave', { owner: profile.id, items: ready.map(r =>
        ({ id: r.id, version: r.recognition.version, person: r.person, create: r.create })) }));
    } finally {
      await reload();
    }
  });
  const summary = result && [result.created.length && '新建 ' + result.created.length + ' 人',
    result.joined.length && '归入 ' + result.joined.length + ' 人'].filter(Boolean).join('，');
  return <>
    {result && <div className="bf-notice" role="status">{summary}
      {result.review > 0 && <div>{result.review} 份证件待核对，请到人员档案里核对字段。</div>}
      {result.failed.map(f => <div key={f.name} className="bf-alert">{f.name} 没有写入：{f.reason}</div>)}</div>}
    {rows.length > 0 && <section className="bf-card bf-stack bf-side-card bf-med" aria-label="待归人">
      <div className="bf-row"><h2 className="bf-h2">待归人</h2>
        {reading > 0 && <span className="bf-muted">识别中 {reading}/{rows.length}</span>}<span className="bf-grow"/>
        {btn('确认归入' + (ready.length ? ' ' + ready.length + ' 份' : ''), save, { primary: true, disabled: busy || !ready.length })}</div>
      {[...groups].map(([key, items]) => <div key={key} className="bf-intake-group">
        <b>{(items[0].create ? '新建：' : '归入：') + items[0].person}</b>{list(items)}</div>)}
      {rest.length > 0 && <div className="bf-intake-group"><b>需要你选</b>{list(rest)}</div>}
      {reading > 0 && <div className="bf-intake-group"><b>识别中</b>{list(rows.filter(r => r.state === 'busy'))}</div>}
    </section>}
  </>;
}
