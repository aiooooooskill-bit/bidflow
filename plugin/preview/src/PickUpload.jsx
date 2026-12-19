import { useState } from 'react';
import { DocumentDialog } from './LibraryPages.js';
import { LibraryDialog, scanAccept } from './LibraryUI.js';
import { SubjectSelect } from './SubjectControls.jsx';

const tabs = { 资质: 'docs', 财务: 'finance', 人员: 'people', 业绩: 'cases' };

export function PickUpload({ t, model, busy, error, close, upload, request, run, visit }) {
  const { bidder, entry } = model;
  const [category, change] = useState(entry.category);
  const [file, choose] = useState(null);
  const [uploaded, setUploaded] = useState(null);
  const common = { busy, error, close };
  const isDocument = category === '资质' || category === '财务';
  const open = () => visit(tabs[category], category);
  if (uploaded) return <DocumentDialog t={t} common={common} profiles={[bidder]} profile={bidder}
    model={{ file: uploaded, category }} execute={(operation, form) => run(async () => {
      await request(operation, form);
      open();
    })} />;
  return <LibraryDialog t={t} {...common} title="上传到资料库" disabled={!category || (isDocument && !file)}
    submitLabel={isDocument ? '下一步' : '打开资料库'}
    submit={isDocument ? () => run(async () => setUploaded(await upload(file))) : open}>
    <strong>{entry.title}</strong>
    <SubjectSelect profiles={[bidder]} value={bidder.id} disabled />
    <label className="bf-lib-field">资料类别
      <select className="bf-input" value={category} disabled={busy} onChange={e => { choose(null); change(e.target.value); }}>
        <option value="">请选择类别</option>
        {Object.keys(tabs).map(name => <option key={name}>{name}</option>)}
      </select>
    </label>
    {isDocument && <label className="bf-lib-field">原件
      <input key={category} type="file" accept={scanAccept} disabled={busy} onChange={e => choose(e.target.files[0])}/>
    </label>}
    <p className="bf-small bf-muted">在资料库确认识别结果后，返回③选用材料。</p>
  </LibraryDialog>;
}
