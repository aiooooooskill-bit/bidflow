import { useState } from 'react';
import { SourceLocation } from './SourceLocations.js';

export const fileLocale = {
  readFailed: '未能识别，按程序结果继续', noDivision: '未分包，按整项目投标', noDeadline: '未找到',
  creationDeadline: '递交截止', creationDate: '投标日期', dateDefault: '已按招标文件的递交截止日填好，可改',
  reviewLots: '分包情况不确定，请核对后确认。', acceptLots: '我已核对分包情况',
  pendingCount: '有 {count} 处归属待定，请在选择所投包前调整。', scanOnly: '仅程序识别', modelOnly: '仅模型识别',
  lotCandidate: '补录包{id}', lotChecked: '已按你的调整重新分包', originalText: '招标原文 · 位置{number}',
  lotIntro: '解析后先问你 · 在 ① 之前', lotQuestion: '这份招标文件分了 {count} 个包，投哪几个？',
  lotHint: '每个包的预算、资格、评分和要交的文件可能不同。选中的包各自成为一个子项目，共用招标原文和通用解读。',
  lotEdit: '识别得不对，我来改', lotConfirm: '确认，开始这 {count} 个包', lotList: '识别到的包件',
  lotBid: '投', lotName: '包件', lotBudget: '预算', lotDifference: '和其他包不同的地方', lotEvidence: '依据',
  lotLabel: '包{id}', lotSelect: '投包 {id}', lotUnsure: '不确定的文件和分节会先请你确认。',
  lotPreview: '开始以后，总览里这样显示', shareTitle: '哪些共用，哪些分开', shared: '共用',
  separate: '每包分开', shareShort: '招标原文、通用解读、同主体的投标日期',
  shareNote: '招标原文和补充文件、通用条款的解读，同主体的投标日期。',
  separateNote: '资格和评分解读、目录、投标主体与授权代表、资料选用、正文、补填、审查、合册导出。',
  lotSteps: '每个包各走一遍 ①–⑥，关口各自确认。相同主体的包共用首次填写的日期，可逐包修改。授权代表在各包项目设置里单独修改。',
  lotPending: '先确认文件和分节的归属', lotAssign: '调整归属', lotUnassigned: '待确认',
  lotDrag: '拖到对应的包或共用区，也可以用下拉菜单调整。', lotApply: '重新分包', lotBack: '返回新建项目',
  lotAdd: '添加包', lotChoose: '选择所投包', lotEntire: '整份文件', lotSections: '各节不同',
  lotDifferences: '有 {count} 处原文不同', lotFirst: '显示前 {count} 处',
  lotCount: '{count} 段', lotOriginal: '位置{number}', mainSource: '主文件', attachmentSource: '需求附件',
  fileNote: '主文件按原文顺序合并，点击文件名可单独预览。', sourceConverted: '转换件',
  embeddedExcel: '嵌入表格 · 来自 Word 内的 Excel', embeddedWord: '嵌入文档 · 来自 Word 内的 Word',
  fileDuplicate: '{file} 和原文位置{number}的嵌入表格相同，已去重。',
  wordDuplicate: '{file} 和原文位置{number}的嵌入文档相同，已去重。',
  sourceAdd: '添加主文件或需求附件',
};

const icon = name => /\.xlsx?$/iu.test(name) ? 'X' : /\.pdf$/iu.test(name) ? 'PDF' : 'W';

export function originLabel(t, source) {
  return [source?.embedded && t('embedded' + source.embedded), source?.file].filter(Boolean).join(' · ');
}

export function Duplicates({ t, rows }) {
  return rows?.map(row => <div role="status" className="bf-muted bf-small" key={row.file}>
    {t(row.match.embedded === 'Excel' ? 'fileDuplicate' : 'wordDuplicate',
      { file: row.file, number: row.position ?? row.match.position ?? row.match.original })}
  </div>);
}

export function ProjectFiles({ t, item, preview }) {
  const main = item.components ?? (item.source ?? []).map(file => ({ file }));
  const rows = [];
  for (const part of main) {
    rows.push({ ...part, folder: 'source', label: t(part.role === 'attachment' ? 'attachmentSource' : 'mainSource') });
    if (part.converted) rows.push({ file: part.converted, folder: 'converted', label: t('sourceConverted') });
    for (const entry of item.embedded ?? []) {
      if (entry.file === part.file) rows.push({ file: entry.asset, title: entry.title, folder: 'embedded', source: entry,
        label: [originLabel(t, entry), entry.title && entry.asset].filter(Boolean).join(' · '),
        info: t('lotOriginal', { number: entry.position }) });
    }
  }
  for (const file of item.supplemental ?? []) rows.push({ file, folder: 'supplemental', label: t('supplemental') });
  return <div className="bf-stack bf-files">
    <div className="bf-row">
      <div className="bf-file-heading"><h2>{t('files')}</h2>
        <p className="bf-med bf-muted">{t('fileNote')}</p></div>
    </div>
    <section className="bf-card">
      <div className="bf-file-row bf-row"><h3 className="bf-h3 bf-grow">{t('mainSource')}</h3>
        {main.length === 1 && <button type="button" className="bf-link" onClick={() => preview()}>{t('viewOriginal')}</button>}
      </div>
      {rows.map(({ file, title, folder, label, count, info, source }) => {
        const open = () => preview({ file, folder, source });
        return <div key={folder + '/' + file} className="bf-file-row bf-row">
          <span className="bf-doc-icon">{icon(file)}</span>
          <div className="bf-file-label"><button type="button" className="bf-file-name" onClick={open}>{title || file}</button>
            <div className="bf-small bf-muted">{[label, count && t('lotCount', { count }), info].filter(Boolean).join(' · ')}</div>
          </div>
          <span className="bf-pill">{info || label}</span>
          <button type="button" className="bf-link" onClick={open}>{t('view')}</button>
        </div>;
      })}
    </section>
    <Duplicates t={t} rows={item.duplicates} />
  </div>;
}

export function moveSection(owners, keys, target) {
  return { ...owners, ...Object.fromEntries(keys.map(key => [key, target])) };
}

export function needsLotChoice(data) {
  return data.lots.length > 1 || data.pending.length > 0 || data.recognition?.kind === 'uncertain';
}

export function CreationSummary({ t, data, preview }) {
  const result = data.recognition;
  const deadline = result.deadline;
  const link = (ref, label) => ref ? <button type="button" className="bf-link" title={ref.text}
    onClick={() => preview(ref)}>{label} · {t('lotOriginal', { number: ref.position })}</button> : label;
  const mismatch = result.modelOnly?.length || result.scanOnly?.length;
  const candidates = mismatch && data.pending.length ? result.lots : data.lots;
  return <div className="bf-soft bf-creation-summary bf-med">
    {result.status === 'failed' && <strong className="bf-warn" role="alert">{t('readFailed')}</strong>}
    {result.kind === 'uncertain' && <strong className="bf-warn">{t('reviewLots')}</strong>}
    {Boolean(mismatch) && <div className="bf-warn">
      {['scanOnly', 'modelOnly'].map(key => result[key].length > 0 && <div key={key}>
        {t(key)}　{result[key].map(id => t('lotLabel', { id })).join('、')}</div>)}
      {!data.pending.length && t('lotChecked')}
    </div>}
    {data.pending.length > 0 && <strong className="bf-warn" role="status">{t('pendingCount', { count: data.pending.length })}</strong>}
    {!candidates.length && !data.pending.length && result.kind !== 'uncertain' && result.status === 'checked' && <span>{t('noDivision')}</span>}
    {candidates.map(lot => {
      const ref = result.lots?.find(c => c.id === lot.id)?.evidence ?? lot.evidence?.[0];
      return <div key={lot.id}>{link(ref, [t('lotLabel', lot), lot.name].filter(Boolean).join(' · '))}</div>;
    })}
    <div>{t('creationDeadline')}　{deadline ? link(deadline.evidence, deadline.time) : t('noDeadline')}</div>
  </div>;
}

function Assignments({ t, data, owners, added, apply, busy }) {
  const [changes, setChanges] = useState(owners);
  const [extra, setExtra] = useState(added);
  const [limit, setLimit] = useState(24);
  const ids = [...new Set([...data.lots.map(l => l.id), ...extra])];
  const targets = ['*', ...ids];
  const label = id => id === '*' ? t('shared') : t('lotLabel', { id });
  const change = (keys, id) => setChanges(old => moveSection(old, keys, id));
  const owner = s => changes[s.key] ?? s.owner;
  const pending = data.sections.filter(s => !owner(s));
  const drag = (e, keys) => e.dataTransfer.setData('application/x-bidflow-sections', JSON.stringify(keys));
  const drop = (e, id) => {
    e.preventDefault();
    const text = e.dataTransfer.getData('application/x-bidflow-sections');
    if (!text) return;
    const keys = JSON.parse(text);
    change(data.sections.filter(s => keys.includes(s.key)).map(s => s.key), id);
  };
  const select = (keys, value, title, placeholder) => <select className="bf-input" aria-label={title}
    value={value || ''} onChange={e => change(keys, e.target.value)}>
    {!value && <option value="" disabled>{t(placeholder)}</option>}
    {targets.map(id => <option key={id} value={id}>{label(id)}</option>)}
  </select>;
  const sorted = [...data.sections].sort((a, b) => Number(Boolean(a.owner)) - Number(Boolean(b.owner)));
  return <section className="bf-card bf-lot-edit bf-stack">
    <div className="bf-row"><h3 className="bf-h3 bf-grow">{t(data.pending.length ? 'lotPending' : 'lotAssign')}</h3>
      {data.recognition?.modelOnly?.filter(id => !ids.includes(id)).map(id =>
        <button key={id} type="button" className="bf-button" onClick={() => setExtra([...extra, id])}>
          {t('lotCandidate', { id })}</button>)}
      <button type="button" className="bf-button" onClick={() => {
        let n = 1;
        while (ids.includes(String(n))) n++;
        setExtra([...extra, String(n)]);
      }}>{t('lotAdd')}</button>
      <button type="button" className="bf-button bf-primary" disabled={busy || pending.length > 0}
        onClick={() => apply(changes, extra)}>{t('lotApply')}</button>
    </div>
    <p className="bf-med bf-muted">{t('lotDrag')}</p>
    <div className="bf-row bf-targets">{targets.map(id => <div key={id}
      onDragOver={e => e.preventDefault()} onDrop={e => drop(e, id)}>{label(id)}</div>)}</div>
    {data.files.map(file => {
      const parts = sorted.filter(s => s.file === file);
      if (parts.length < 2) return null;
      const keys = parts.map(s => s.key);
      const values = new Set(parts.map(owner));
      return <div key={file} className="bf-row bf-med" draggable onDragStart={e => drag(e, keys)}>
        <b className="bf-file-label">{file} · {t('lotEntire')}</b>
        {select(keys, values.size === 1 ? owner(parts[0]) : '', file, values.size === 1 ? 'lotUnassigned' : 'lotSections')}
      </div>;
    })}
    {sorted.slice(0, limit).map(s => <div className="bf-row bf-med bf-section-row" key={s.key} draggable
      onDragStart={e => drag(e, [s.key])}>
      <div className="bf-file-label"><p className={owner(s) ? 'bf-small bf-muted' : 'bf-small bf-warn'}>
        {s.file} · {t('lotOriginal', { number: s.key })} · {t('lotCount', s)}</p>{s.title}</div>
      {select([s.key], owner(s), s.title, 'lotUnassigned')}
    </div>)}
    {limit < sorted.length && <button type="button" className="bf-link" onClick={() => setLimit(limit + 24)}>
      {t('moreUnits', { count: sorted.length - limit })}</button>}
  </section>;
}

export function Lots({ t, model, back, apply, confirm, busy, preview }) {
  const { name, inspected: data, owners, added } = model;
  const [selected, setSelected] = useState([]);
  const [edit, setEdit] = useState(Boolean(data.pending.length || model.editLot));
  const [confirmed, setConfirmed] = useState(false);
  const uncertain = data.recognition.kind === 'uncertain';
  const chosen = data.lots.length > 1 ? selected : data.lots.map(l => l.id);
  const pending = data.pending.length > 0;
  const editing = edit || pending;
  const lotName = id => t('lotLabel', { id });
  const basis = lot => data.recognition.lots?.find(c => c.id === lot.id)?.evidence ?? lot.evidence[0];
  const position = e => <SourceLocation key={e.position} t={t} number={e.position}
    location={{ path: [e.file], excerpt: e.text.slice(0, 60) }} preview={() => preview(e)} />;
  return <div className="bf-stack bf-lots">
    <div className="bf-row"><button type="button" className="bf-link" onClick={back}>‹ {t('lotBack')}</button>
      <b>{name}</b></div>
    <section className="bf-row bf-warm bf-lots-banner">
      <div className="bf-stack bf-file-heading">
        <div className="bf-small bf-warn">{t('lotIntro')}</div>
        <h2>{pending ? t('lotPending') : data.lots.length > 1 ? t('lotQuestion', { count: data.lots.length }) : t('lotAssign')}</h2>
        <p className="bf-med bf-secondary">{t('lotHint')}</p>
      </div>
      {!pending && <button type="button" className="bf-button" onClick={() => setEdit(!edit)}>{t(edit ? 'cancel' : 'lotEdit')}</button>}
      {uncertain && !editing && <label className="bf-check bf-med"><input type="checkbox" checked={confirmed}
        onChange={e => setConfirmed(e.target.checked)} />{t('acceptLots')}</label>}
      <button type="button" className="bf-button bf-primary" disabled={busy || editing || (uncertain && !confirmed) || (data.lots.length > 1 && !chosen.length)}
        onClick={() => confirm(chosen, confirmed)}>{data.lots.length > 1 ? t('lotConfirm', { count: chosen.length }) : t('createAndStart')}</button>
    </section>
    <CreationSummary t={t} data={data} preview={preview} />
    <Duplicates t={t} rows={data.duplicates} />
    {editing && <Assignments t={t} {...{ data, owners, added, apply, busy }} />}
    {!pending && <div className="bf-lots-columns">
      <main className="bf-stack">
        <section className="bf-card">
          <h3 className="bf-h3">{t('lotList')}</h3>
          <div className="bf-scroll">
            <table className="bf-table">
              <thead><tr>{['lotBid','lotName','lotBudget','lotDifference','lotEvidence'].map(key =>
                <th scope="col" key={key}>{t(key)}</th>)}</tr></thead>
              <tbody>{data.lots.map(l => <tr key={l.id}>
                <td><input type="checkbox" aria-label={t('lotSelect', l)} checked={chosen.includes(l.id)}
                  disabled={data.lots.length < 2} onChange={e => setSelected(e.target.checked ?
                    [...selected, l.id] : selected.filter(id => id !== l.id))} /></td>
                <th scope="row" className={chosen.includes(l.id) ? '' : 'bf-muted'}>
                  {/* 包名保留原文，过长时单行省略，悬停看全名。 */}
                  <button type="button" className="bf-link bf-lot-name" title={l.name}
                    disabled={!basis(l)} onClick={() => preview(basis(l))}>
                    {lotName(l.id)}{l.name && ' · ' + l.name}</button></th>
                <td>{l.budget || '—'}</td>
                <td>{l.different ? <details><summary>{t('lotDifferences', { count: l.different })}</summary>
                  <div className="bf-lot-diffs">
                    {l.differences.length < l.different && <p className="bf-muted">{t('lotFirst', { count: l.differences.length })}</p>}
                    {l.differences.map(d => <p key={d.position}>{position(d)} {d.text}</p>)}
                  </div></details> : '—'}</td>
                <td>{l.evidence.map(position)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="bf-lot-foot bf-small bf-muted">{t('lotUnsure')}</div>
        </section>
        <section className="bf-card"><h3 className="bf-h3">{t('lotPreview')}</h3>
          <div className="bf-stack bf-lot-tree bf-med"><div className="bf-row"><b>{name}</b><span className="bf-muted">{t('shareShort')}</span></div>
            {chosen.map(id => <div key={id} className="bf-row">
              <span>└ {lotName(id)}</span><span className="bf-grow" /><span className="bf-muted">{t('notStarted')}</span>
            </div>)}</div>
        </section>
      </main>
      <aside className="bf-soft bf-stack bf-med bf-secondary"><h3 className="bf-h3">{t('shareTitle')}</h3>
        <div><b>{t('shared')}</b>　{t('shareNote')}</div>
        <div><b>{t('separate')}</b>　{t('separateNote')}</div>
        <div>{t('lotSteps')}</div>
      </aside>
    </div>}
  </div>;
}
