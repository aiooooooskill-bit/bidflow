import { MoreMenu } from './MoreMenu.jsx';
import { useEffect, useRef, useState } from 'react';
import { SourceLocations, sourceIndex } from './SourceLocations.js';
import { DocumentDialog } from './LibraryPages.js';
import { btn, head, LibraryDialog, link, scanAccept } from './LibraryUI.js';
import { GateBar } from './GateBar.jsx';

const methods = ['上传到资料库', '从资料库选业绩', '随人员一起补', '让 AI 回写', '留空并批注'];
const [upload, choose, people, ai, blank] = methods;
const clean = text => String(text ?? '').replace(/U\d{4,}/gu, '');
const format = i => '一二三四五六七八九十'[i] ?? i + 1;
const countKeys = ['正本', '副本', '电子文档'];
const locations = ({ t, source, preview }) => {
  const index = sourceIndex(source ?? { units: [], chapters: [] });
  return row => row.refs?.length ? <SourceLocations t={t} index={index} refs={row.refs} preview={preview} displayText={clean} /> : null;
};

function More({ t, rows, initial = 2, children }) {
  const [limit, setLimit] = useState(initial);
  const left = rows.length - limit;
  return <>{rows.slice(0, limit).map(children)}
    {rows.length > initial && <button type="button" className="bf-del-more" aria-expanded={limit > initial}
      onClick={() => setLimit(left > 0 ? limit + 30 : initial)}>
      {left > 0 ? t('deliveryMore', { count: left }) : t('收起') + ' ▴'}
    </button>}
  </>;
}

function Block({ title, note, tone, action, children }) {
  return <section className="bf-card bf-table-card">
    <header className="bf-del-head"><h2 className={'bf-h3 ' + (tone ?? '')}>{title}</h2>
      <span className="bf-small bf-muted">{note}</span><span className="bf-grow" />{action}</header>
    {children}
  </section>;
}

function roleLabel(role) {
  const name = Array.from(role.split(/[，,、；;（()）]/u, 1)[0].trim());
  return name.length > 12 ? name.slice(0, 12).join('') + '…' : name.join('');
}

function PeopleDialog({ t, data, group, navigate, common, save }) {
  const [files, setFiles] = useState(() => new Set(data.people.flatMap(person => {
    const ref = group.action?.sources?.find(s => s.kind === '人员' && s.id === person.name && s.binding === person.binding);
    return person.documents.filter(d => d.ready && ref?.files.includes(d.file)).map(d => d.file);
  })));
  const chosen = data.people.map(p => ({ name:p.name, binding:p.binding,
    files:p.documents.filter(d => files.has(d.file)).map(d => d.file) })).filter(p => p.files.length);
  return <LibraryDialog t={t} {...common} title={t(people)} disabled={!files.size}
    submit={() => save(group, people, { people:chosen })}>
    <div className="bf-small bf-muted">{t('bidderLabel', { name:data.bidder?.name })}</div>
    {!data.people.length ? <div>{t('本主体暂无人员，')}{link(t('去资料库添加 ›'),
      () => navigate('library', undefined, { tab:'people', subject:data.bidder?.name }))}</div> : <>
      <div className="bf-small">{t('peopleProofHint')}</div>
      {data.people.map((p, i) => <details className="bf-proof" key={p.name} open={i === 0}>
        <summary><b>{p.name}</b>　{p.roles.length > 0 &&
          <span className="bf-del-blue bf-proof-role" data-full={p.roles.join('、')}>{p.roles.map(roleLabel).join('、')}</span>}
          <span className="bf-small bf-muted">　{t('chosenProofs', { count:p.documents.filter(d=>files.has(d.file)).length, total:p.documents.length })}</span></summary>
        {!p.documents.length && <div className="bf-empty">{t('暂无证件')}</div>}
        {p.documents.map(d => <label key={d.file} className={'bf-proof-row' + (d.expired ? ' bf-warn' : '')}>
          <input type="checkbox" checked={files.has(d.file)} disabled={!d.ready} onChange={e => {
            const next = new Set(files);
            if (e.target.checked) next.add(d.file);
            else next.delete(d.file);
            setFiles(next);
          }} />
          <span>{d.title}</span>
          <span className="bf-small">{t('validUntil', { date:d.until || '—' })}{d.expired && ' · ' + d.expiryWarning}</span>
          <span className={d.ready ? 'bf-small bf-green' : 'bf-small bf-warn'}>{d.status}</span>
          {!d.ready && <span className="bf-proof-reason bf-small bf-warn">{t('proofUnavailable')}</span>}
        </label>)}
      </details>)}
      <div className="bf-small bf-muted">{t('chosenPeople', { count:chosen.length, files:files.size })}</div>
    </>}
  </LibraryDialog>;
}

function CasesDialog({ t, cases, group, navigate, common, save, bidder }) {
  const [selected, setSelected] = useState(() => {
    const picked = new Map();
    for (const c of cases) {
      const ref = group.action?.sources?.find(s => s.kind === '业绩' && s.id === c.id);
      if (ref) picked.set(c.id, !!ref.invoices?.length && ref.invoices.length === c.invoices.length &&
        ref.invoices.every(f => c.invoices.includes(f)));
    }
    return picked;
  });
  function update(id, value) {
    const next = new Map(selected);
    if (value == null) next.delete(id);
    else next.set(id, value);
    setSelected(next);
  }
  return <LibraryDialog t={t} {...common} title={t(choose)} disabled={!selected.size}
    submit={() => save(group, choose, { cases:[...selected.keys()],
      invoices:Object.fromEntries(cases.filter(c => selected.get(c.id)).map(c => [c.id, c.invoices])) })}>
    <div className="bf-small bf-muted">{t('bidderLabel', { name:bidder?.name })}</div>
    {cases.length ? <More t={t} rows={cases} initial={15}>{c =>
      <div key={c.id} className="bf-proof">
        <label className="bf-del-offline"><input type="checkbox" checked={selected.has(c.id)}
          onChange={e => update(c.id, e.target.checked ? false : null)} />
          <span>{clean(c.title)}{c.warning && <small className="bf-warn">　{c.warning}</small>}</span></label>
        {c.invoices.length > 0 && <label className="bf-del-offline bf-proof-invoice">
          <input type="checkbox" checked={!!selected.get(c.id)} disabled={!selected.has(c.id)}
            onChange={e => update(c.id, e.target.checked)} />{t('withInvoices', { count:c.invoices.length })}
        </label>}
      </div>}</More>
      : <div>{t('本主体暂无可用业绩，')}{link(t('去资料库添加 ›'), () => navigate('library', undefined, { tab:'cases', subject:bidder?.name }))}</div>}
  </LibraryDialog>;
}

function SourceWarnings({ t, data, item, navigate, locate }) {
  const warnings = data.warnings.filter(w => w.stage !== 'bidder');
  return ['internal', 'subjectName', 'other', 'expired', 'paused', 'unmatched'].map(kind => {
    const rows = warnings.filter(w => w[kind]);
    if (!rows.length) return null;
    const title = kind === 'subjectName' ? '主体名称核对'
      : kind === 'expired' || kind === 'internal' ? rows[0].message : t(rows[0].message);
    const count = t('warningCount', { count: rows.length });
    const details = rows.map((w, i) => <div key={i} className="bf-owner-item">
      <div className="bf-grow">{w.location} · <b>{w.title}</b>
        {w.answerLine && <details className="bf-small"><summary>查看依据</summary><div className="bf-muted">模型原答　{w.answerLine}</div></details>}
      </div>
      <span className="bf-source-warning">{w.subjectName ? w.message : w.label}</span>
      {!w.internal && link(t('查看位置 ›'), () => w.stage === 'review' && locate ? locate(w.chapter)
        : w.stage === 'document' ? navigate('document', item.name, { chapter: w.chapter, jump: 'warning', focusSource: w.focus, warning: w.message })
        : navigate(w.stage, item.name, {chapter:w.chapter, focusSource:w.focus}))}
    </div>);
    return <details key={kind} className="bf-notice">
      <summary>{kind === 'unmatched' ? '未匹配原件和缺件' : title}<span>{count}</span></summary>
      {kind === 'unmatched' && [...new Set(rows.map(w => w.message))].map(message => <p key={message}>{message}</p>)}
      {details}
    </details>;
  });
}

function canReselectProofs(item, data) {
  return item.gate === 6 && !data.confirmed && !item.meta.archived && data.hasReviewGroups &&
    item.run?.state !== 'running' && !item.steps.some(s => s.status === 'active') &&
    item.chapter_rewrite !== 'running' && !item.interpret_redo && !item.outline_redo;
}

function ReselectProofs({ t, item, busy, rerun }) {
  return <div className="bf-row bf-notice">
    <details className="bf-grow"><summary>重新选择补件</summary>{t('rerunReviewHelp')}</details>
    {btn(t('回到 ⑤ 处理补件'), () => rerun(item, 'rewrite', true), { disabled: busy })}
  </div>;
}

function proofSummary(t, data, action) {
  const lines = action.sources.map(s => {
    if (s.kind === '业绩') {
      const title = data.cases.find(c => c.id === s.id)?.title;
      return s.invoices?.length ? t('caseInvoices', { title, count:s.invoices.length }) : title;
    }
    const p = data.people.find(r => r.name === s.id);
    return s.id + ' · ' + p.documents.filter(d => s.files.includes(d.file)).map(d => d.title).join('、');
  });
  return t('proofSummary', { names:lines.join('；') });
}

function ReviewProgress({ item, t }) {
  const running = item.steps.find(s => ['review', 'group', 'rewrite', 'rereview'].includes(s.name) && s.status === 'active');
  if (!running) return null;
  const counts = running.tasks;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return <div className="bf-row bf-med" role="status">
    {running.title} · {counts.done} / {total}
    <progress max={total || 1} value={counts.done} />
    {item.meta.run_intent === 'paused' && t('paused')}
  </div>;
}

const methodNotes = { [upload]: 'afterUpload', [choose]: 'afterCases', [people]: 'afterPeople', [ai]: 'afterRewrite', [blank]: 'afterBlank' };
const methodButtons = { [upload]: '选择文件…', [choose]: '从资料库选业绩…', [people]: '选择人员…' };

function ReviewCard({ t, group, data, show, change, save, disabled, highlighted }) {
  const { action, chapters, id, remaining } = group;
  const method = action?.method ?? group.method;
  const rows = data.rows.filter(r => remaining.includes(r.no));
  const types = [...new Set(rows.flatMap(row => row.types))];
  const multipleVolumes = Object.keys(data.titles).some(cid => !cid.startsWith('V1C'));
  const at = chapters.map(cid => cid.replace(/^V(\d+)C(\d+)$/u, (_, volume, chapter) =>
    (multipleVolumes ? '第 ' + volume + ' 卷' : '') + '第 ' + Number(chapter) + ' 章')).join('、') || t('全目录');
  const warnings = data.warnings.filter(w => w.stage === 'review' && w.chapter === id);
  const expiry = warnings.find(w => w.expired);
  const selectable = method === choose || method === people;
  return <article id={'bf-group-' + id} className={'bf-card bf-row bf-review-card' + (highlighted ? ' bf-review-target' : '')}>
    <div className="bf-stack bf-review-copy">
      <div className="bf-small bf-muted">{[...types, t('entriesCount', { count: rows.length }), at].join(' · ')}</div>
      <h3 className="bf-h3">{clean(group.title)}</h3>
      {[...new Set(rows.map(r => clean(r.summary)))].slice(0, 2).map(text =>
        <p key={text} className="bf-secondary">{text}</p>)}
      {group.note && <p className="bf-small bf-muted">{clean(group.note)}</p>}
      {rows.length > 0 && <details>
        <summary>查看 {rows.length} 条</summary>
        <More t={t} rows={rows} initial={6}>{r =>
          <div key={r.no} className="bf-review-entry">
            <b>{r.no}</b> {clean(r.summary)} {show(r)}
            <div className="bf-warn">{clean(r.reason)}</div>
          </div>}
        </More>
      </details>}
    </div>
    <div className="bf-stack bf-review-method">
      {action && <div className={action.provided ? 'bf-green' : 'bf-secondary'}>{action.provided
        ? selectable ? proofSummary(t, data, action) : t('已补') : t(method)}</div>}
      {expiry && <span className="bf-source-warning">{expiry.message}</span>}
      {warnings.some(w => w.paused) && <span className="bf-source-warning">{t('暂停使用，请重新选择')}</span>}
      <label className="bf-stack bf-small bf-muted">{t('处理方式')}
        <select className="bf-input" aria-label={t('处理方式')} value={method} disabled={disabled} onChange={event => change(group, event.target.value)}>
          {methods.filter(m => !group.originalOnly || m !== ai).map(m => <option key={m} value={m}>{t(m)}</option>)}
        </select>
      </label>
      {action ? !disabled && <div className="bf-row">
        {method === upload && link(t('继续上传'), () => change(group, method))}
        {selectable && link(t('重新选择'), () => change(group, method))}
        {link(t('撤销'), () => save(group, undefined, { undo: true }))}
      </div> : btn(methodButtons[method] ?? t(method), () => change(group, method), { small: true, disabled })}
      <div className="bf-small bf-muted" role="note" aria-label="处理后会发生什么">
        {t(methodNotes[method], { at, count: rows.length })}
      </div>
    </div>
  </article>;
}

function ReviewExport({ t, busy, exportFile }) {
  return <MoreMenu id="bf-review-export" label="更多：导出审查表" disabled={busy} framed>
    <button type="button" role="menuitem" disabled={busy} onClick={() => exportFile('review')}>{t('导出审查表')}</button>
  </MoreMenu>;
}

export function ReviewPage(props) {
  const { t, data, item, busy, runAction, request, libraryRequest, libraryUpload, navigate, error, exportFile } = props;
  const [limit, setLimit] = useState(12);
  const [target, locate] = useState({ id: props.route?.chapter });
  const shown = Math.max(limit, data.groups.findIndex(g => g.id === target.id) + 1);
  useEffect(() => {
    if (!target.id) return;
    document.getElementById('bf-group-' + target.id)?.scrollIntoView({ block: 'center' });
  }, [target]);
  const [modal, setModal] = useState(null);
  const fileInput = useRef(null);
  const uploading = useRef(null);
  const close = () => setModal(null);
  const common = { close, busy, error: clean(error) };
  const blocked = busy || item.meta.archived;
  const disabled = blocked || item.gate !== 5;
  const submitDisabled = disabled || data.failed || !data.grouped;
  const { unhandled } = data;
  const show = locations(props);
  const fill = () => navigate('fill', item.name);
  const submit = skip => runAction(async () => {
    const info = await request('gate', { number: 5, skip });
    close();
    navigate(skip ? 'assemble' : 'progress', item.name);
    if (info.meta.run_intent === 'paused') await request('resume');
  });
  const confirm = () => unhandled.length ? setModal({ confirm: true }) : submit(false);
  const save = (g, method, extra) => runAction(async () => {
    await request('reviewAction', { group: g.id, items: g.items, method, ...extra });
    close();
  });
  function change(g, method) {
    if (method === upload) {
      uploading.current = g;
      setModal({ documents: true, group: g });
    } else if (method === choose || method === people) setModal({ group:g, method });
    else save(g, method);
  }
  function pickFile(event) {
    const file = event.target.files[0];
    event.target.value = '';
    const group = uploading.current;
    if (file) runAction(async () => setModal({ group, file: await libraryUpload(file), category: '资质' }));
  }
  const pending = data.rows.filter(row => row.result === '待投标人提供');
  const manual = data.rows.filter(row => row.result === '待人工核对');
  const offline = data.rows.filter(row => row.result === '线下办理');
  const bad = data.rows.filter(row => row.result === '不满足');
  const listRows = rows => <div className="bf-del-list"><More t={t} rows={rows}>{r =>
    <div key={r.no}><b>{r.no} {r.types.join('/')}</b> {show(r)} {clean(r.summary)} — {clean(r.reason)}</div>}
  </More></div>;
  const skipped = item.gates[5] === 'skipped';
  const summary = data.ready ? <>
    {data.total} 条要求逐条核对完：满足 {data.counts.满足}，<b>还有 {data.total - data.counts.满足} 条要处理</b>
    {data.grouped && !data.failed ? '，按缺什么归成 ' + data.groups.length + ' 组，一组处理一次。' : '。'}
  </> : item.review ? t('本轮审查尚未完成。') : '审查是可选的：④ 补填完成时可以选择先做审查，或直接去 ⑥。';
  const actions = <>
    {btn(t('skipReview'), () => submit(true), { disabled, className: 'bf-quiet' })}
    {btn(t('提交处理结果，开始回写'), confirm, { primary: true, disabled: submitDisabled })}
  </>;
  return <>
    <div className="bf-stack bf-review" inert={modal ? true : undefined}>
      <GateBar item={item} number={5} summary={summary}
        detail={manual.length > 0 && <span className="bf-warn">其中 {manual.length} 条待人工核对</span>}>
        {data.ready ? <>{actions}<ReviewExport {...props} /></> : !item.review && btn(t('goFill'), fill)}
      </GateBar>
      {skipped && <div className="bf-row bf-muted">
        <span className="bf-grow">本轮跳过了审查。需要的话可以在 ⋯ 里“从某一步重跑…”选逐条审查。</span>
        {data.ready && <ReviewExport {...props} />}
      </div>}
      <ReviewProgress item={item} t={t} />
      <main className="bf-stack bf-review-main">
        <DeliveryReminders {...props} locate={id => {
          setLimit(shown);
          locate({ id });
        }} />
        {data.ready && <>
          {manual.length > 0 && <section className="bf-warm bf-review-manual">
            <header className="bf-del-head"><h2 className="bf-h3 bf-warn">{t('待人工核对')} {manual.length}</h2>
              <span className="bf-small bf-secondary">{t('任务未完成，请对照原文逐条核对')}</span></header>
            {listRows(manual)}
          </section>}
          <section className="bf-stack bf-review-groups">
            <h2 className="bf-h3">{t('不满足')} {bad.length}</h2>
            {data.groups.slice(0, shown).map(group => <ReviewCard key={group.id}
              {...{ t, data, group, show, change, disabled, save }} highlighted={target.id === group.id} />)}
            {shown < data.groups.length && link('另 ' + (data.groups.length - shown) + ' 组 ▾', () => setLimit(shown + 12))}
            {!data.groups.length && <div className="bf-card bf-del-list bf-empty">
              {t(data.failed ? '归组未通过核对，请在进度页重试失败的子任务。'
                : bad.length ? '等待本轮归组结果。' : '本轮没有不满足的条目。')}
              {data.failed && listRows(bad)}
            </div>}
          </section>
          <Block title={t('待投标人提供') + ' ' + pending.length} tone="bf-warn" note={t('请在 ④ 补填，报价在 Word 里填写')}
            action={link('去 ④ 补填 ›', fill)}>
            {listRows(pending)}
          </Block>
          <Block title={t('线下办理') + ' ' + offline.length} tone="bf-del-blue" note={t('不写进文件，递交前逐项打勾')}
            action={btn(t('导出递交清单'), () => exportFile('checklist'), { small: true, disabled: busy })}>
            <div className="bf-del-list"><More t={t} rows={offline}>{r =>
              <div key={r.no} className="bf-del-offline"><input type="checkbox" aria-label={r.no} checked={!!data.checked[r.no]} disabled={blocked}
                onChange={e => runAction(() => request('finalCheck', { key: r.no, checked: e.target.checked }))} />
                <span>{r.no} {show(r)} {clean(r.summary)}</span></div>}
            </More></div>
          </Block>
          {!disabled && <footer className="bf-row bf-review-footer">{actions}</footer>}
        </>}
      </main>
    </div>
    <input hidden type="file" accept={scanAccept} ref={fileInput} onChange={pickFile} />
    {modal?.confirm && <LibraryDialog t={t} {...common} title={t('reviewConfirm', { count: unhandled.length })}
      submit={() => submit(false)} submitLabel={t('仍然提交')} disabled={submitDisabled}>
      {unhandled.slice(0, 5).map(id => <div key={id}>{clean(data.groups.find(g => g.id === id).title)}</div>)}
      {unhandled.length > 5 && <div>{t('reviewGroupCount', { count: unhandled.length })}</div>}
    </LibraryDialog>}
    {modal?.documents ? <LibraryDialog t={t} {...common} title="选择已确认的资质" submitLabel="上传新证件"
      submit={() => fileInput.current.click()}>
      <div>新上传的证件须在资料库完成识别与确认，再回到本组选择。</div>
      {data.documents.map(doc => <div key={doc.file}>{link(doc.title,
        () => save(modal.group,upload,{files:[doc.file],append:true}), {disabled:busy})}
        {doc.expired && <span className="bf-warn"> {doc.expiryWarning}</span>}</div>)}
      {link('去资料库核对 ›',()=>navigate('library',undefined,{tab:'docs',subject:data.bidder?.name}))}
    </LibraryDialog> : modal?.file ? <DocumentDialog t={t} model={modal} common={common} profile={data.bidder} profiles={data.bidder ? [data.bidder] : []}
      execute={(op, form) => runAction(async () => {
        await libraryRequest(op, form);
        close();
        navigate('library', undefined, { tab:'docs',subject:data.bidder?.name });
      })} /> : modal?.method === people
      ? <PeopleDialog {...{ t, data, group:modal.group, navigate, common, save }} />
      : modal?.group && <CasesDialog {...{ t, bidder:data.bidder, cases: data.cases, group: modal.group, navigate, common, save }} />}
  </>;
}

function DeliveryReminders(props) {
  const { data, item, navigate, t, locate } = props;
  const bidder = data.warnings.filter(w => w.stage === 'bidder');
  const blanks = data.blanks || data.pending;
  const reselect = canReselectProofs(item, data);
  if (!blanks && !data.manualReview && !data.warnings.length && !reselect) return null;
  return <section aria-label="提醒" className="bf-stack bf-del-reminders">
    {bidder.length > 0 && <div className="bf-row bf-notice">
      <details className="bf-grow">
        <summary>请核对投标人资料，缺失的字段保留占位<span>{t('warningCount', { count: bidder.length })}</span></summary>
        {bidder.map((w, i) => <div key={i} className="bf-owner-item">
          <span className="bf-grow">{w.location} · <b>{w.title}</b></span><span>{w.message}</span>
        </div>)}
      </details>
      {link('查看项目设置 ›', () => navigate('bidder', item.name))}
    </div>}
    {blanks > 0 && <div className="bf-row bf-notice">
      <span className="bf-grow">仍有 {blanks} 处留空并批注的占位</span>
      {link('回 ④ 补填 ›', () => navigate('fill', item.name))}
    </div>}
    {data.manualReview > 0 && <div className="bf-row bf-notice">
      <span className="bf-grow">⑤ 审查有 {data.manualReview} 条待人工核对</span>
      {link('去 ⑤ 看 ›', () => navigate('review', item.name))}
    </div>}
    <SourceWarnings {...{ t, data, item, navigate, locate }} />
    {reselect && <ReselectProofs {...props} />}
  </section>;
}

function Checklist({ t, data, item, show, change, busy, passed, failed }) {
  const [allAuto, setAllAuto] = useState(false);
  const [limit, setLimit] = useState(0);
  const { checks, offline } = data;
  const checked = offline.every(row => row.checked);
  const disabled = busy || item.meta.archived;
  const row = entry => {
    const auto = entry.kind === '自动';
    const status = auto ? (entry.checked ? '自动' : '未通过')
      : entry.checked ? '已勾' : entry.kind === '线下' ? '线下' : '你来勾';
    return <tr key={entry.key}>
      <td><div className="bf-del-offline">
        {auto ? <span className={entry.checked ? 'bf-green' : 'bf-red'}>{entry.checked ? '✓' : '×'}</span>
          : <input type="checkbox" id={'bf-del-' + entry.key} disabled={disabled} checked={entry.checked}
            onChange={event => change([entry.key], event.target.checked)} />}
        <div><label htmlFor={auto ? undefined : 'bf-del-' + entry.key}>{clean(entry.title)}</label>
          {entry.note && <div className={auto && !entry.checked ? 'bf-small bf-red' : 'bf-table-detail'}>{clean(entry.note)}</div>}
        </div>
      </div></td>
      <td>{entry.no && <span className="bf-small bf-muted">{entry.no} </span>}{show(entry) ?? (!entry.no && '—')}</td>
      <td><span className={'bf-pill ' + (entry.checked ? 'bf-pill-green' : auto ? 'bf-pill-red' : 'bf-pill-amber')}>{status}</span></td>
    </tr>;
  };
  return <Block title={t('递交前检查')}>
    {!checks.length && !offline.length ? <p className="bf-del-list bf-empty">{t('暂无递交要求。')}</p>
      : <div className="bf-del-scroll"><table className="bf-table bf-del-table bf-del-checks">
        {head(['检查项', '招标文件依据', '状态'], [60, 24, 16])}
        <tbody>
          {checks.filter(e => e.kind !== '自动' && e.key !== 'deadline').map(row)}
          {offline.length > 0 && <tr>
            <td><label className="bf-del-offline"><input type="checkbox" checked={checked}
              ref={node => { if (node) node.indeterminate = !checked && offline.some(e => e.checked); }}
              disabled={disabled} onChange={e => change(offline.map(r => r.key), e.target.checked)} />
              {t('deliveryOffline', { count: offline.length })} · 全选</label></td>
            <td>{link(limit ? '收起' : '展开', () => setLimit(limit ? 0 : 30), { 'aria-expanded': limit > 0 })}</td>
            <td><span className={'bf-pill ' + (checked ? 'bf-pill-green' : 'bf-pill-amber')}>{checked ? '已勾' : '线下'}</span></td>
          </tr>}
          {limit > 0 && offline.slice(0, limit).map(row)}
          {limit > 0 && limit < offline.length && <tr><td colSpan={3}>
            {link(t('deliveryMore', { count: offline.length - limit }), () => setLimit(limit + 30))}
          </td></tr>}
          {failed.map(row)}
          {(allAuto ? passed : passed.slice(0, 2)).map(row)}
          {passed.length > 2 && <tr><td colSpan={3}>
            {link(allAuto ? '收起 ▴' : '另 ' + (passed.length - 2) + ' 项已自动通过 ▾',
              () => setAllAuto(!allAuto), { 'aria-expanded': allAuto })}
          </td></tr>}
          {checks.filter(e => e.key === 'deadline').map(row)}
        </tbody>
      </table></div>}
  </Block>;
}

function VolumeSummary({ t, data, item, navigate }) {
  const { volumes, copies } = data;
  const books = data.draft.filter(file => file.ids);
  const merged = volumes.length > 1 && books.length === 1;
  const split = merged ? t('合成一册') : volumes.map((v, i) => <div key={i}>
    {t('deliveryVolume', { i: format(i) })} {clean(v.name)} <span>· {t('deliveryChapters', { count: data.ready ? books[i].ids.length : v.count })}</span>
  </div>);
  return <section className="bf-card bf-del-box">
    <div className="bf-row"><h3 className="bf-h3 bf-grow">分册与份数</h3>
      {link('调整 ›', () => navigate('volumes', item.name))}</div>
    <div className="bf-del-summary">
      <div><div className="bf-small bf-muted">分册</div>{volumes.length ? split : t('暂无目录。')}</div>
      <div><div className="bf-small bf-muted">份数</div>正本 {copies.正本 ?? '待确认'} · 副本 {copies.副本 ?? '待确认'}</div>
      <div><div className="bf-small bf-muted">电子版</div>
        {copies.电子文档 == null ? '待确认' : t('deliveryCopies', { count: copies.电子文档 })}</div>
      <div><div className="bf-small bf-muted">封面 · 目录</div>自动生成</div>
    </div>
    <div className="bf-small bf-muted">{t('目录和页码用 Word 原生域，打开时更新')}</div>
  </section>;
}

function Downloads({ t, data, edition, setEdition, busy, exportFile }) {
  return <section className="bf-card bf-del-box bf-del-download">
    <h3 className="bf-h3">{t('download')}</h3>
    <div className="bf-chips bf-del-toggle" role="tablist" aria-label={t('download')}>
      {['draft', 'final'].map(id => <button key={id} type="button" role="tab" aria-selected={id === edition}
        onClick={() => setEdition(id)}>{t(id === 'draft' ? '草稿（带空白和批注）' : '终稿（⑥ 确认后）')}</button>)}
    </div>
    {data[edition].length ? data[edition].map(({ file, ids, watermark }, i) => {
      const md = file.endsWith('.md');
      const note = ids ? t('deliveryBook', { i: format(i), count: ids.length })
        : t(md ? '线下事项、份数和时间地点' : '可编辑 Word（WPS / Office 均可打开）');
      return <div className="bf-del-file" key={file}><span className={'bf-del-icon' + (md ? ' bf-del-md' : '')}>{md ? 'MD' : 'W'}</span>
        <div className="bf-grow">{clean(file)}<div className="bf-small bf-muted">{note}</div>{watermark && <div className="bf-small bf-muted">图片水印时间　{watermark}</div>}</div>
        {link(t('下载'), () => exportFile(edition, file, undefined, !!watermark), { disabled: busy })}</div>;
    }) : <p className="bf-empty">{t(edition === 'draft' ? '分章写作完成后可生成草稿。'
      : data.confirmed ? '暂无分册终稿。' : '⑥ 确认后才有终稿。')}</p>}
    {edition === 'draft' && data.draft.some(r => r.watermark) &&
      btn('重新合册并下载草稿', () => exportFile('draft'), {small:true, disabled:busy})}
  </section>;
}

export function AssemblePage(props) {
  const { t, item, data, navigate, runAction, request, preview, busy, exportFile, error } = props;
  const [tab, setTab] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const edition = tab ?? (data.confirmed ? 'final' : 'draft');
  const change = (keys, checked) => runAction(() => request('finalCheck', { keys, checked }));
  const submit = () => runAction(async () => {
    await request('gate', { number: 6 });
    setConfirm(false);
    setTab('final');
    props.downloadFile({ project: item.name, file: '响应文件.docx' }, '响应文件.docx');
  });
  const show = locations(props);
  const auto = data.checks.filter(row => row.kind === '自动');
  const passed = auto.filter(row => row.checked);
  const failed = auto.filter(row => !row.checked);
  // unchecked 包含自动未通过的项，确认框只问可手动勾选的项。
  const left = data.unchecked - failed.length;
  const total = data.checks.length + data.offline.length;
  return <>
    <GateBar item={item} number={6} summary={<>递交前检查 {total} 项：程序已自动勾 {passed.length} 项，
      <span className="bf-warn">还剩 {left} 项要你勾</span>
      {failed.length > 0 && <span className="bf-red"> · {failed.length} 项未通过</span>}</>}>
      {btn(t('在侧栏预览 Word'), () => preview({ edition: data.confirmed && edition === 'final' ? 'final' : 'draft' }),
        { disabled: busy || !data.ready })}
      {btn(t(data.confirmed ? '下载终稿' : 'confirmAndDownload'), data.confirmed ? () => exportFile('final')
        : () => left ? setConfirm(true) : submit(), { primary: true,
        disabled: busy || !data.ready || !data.confirmed && (item.gate !== 6 || item.meta.archived) })}
    </GateBar>
    <div className="bf-del-columns" inert={confirm ? true : undefined}>
      <main className="bf-del-main bf-del-stack">
        <DeliveryReminders {...props} />
        <Checklist {...{ t, data, show, item, change, busy, passed, failed }} />
      </main>
      <aside className="bf-del-side bf-stack">
        <VolumeSummary {...{ t, data, item, navigate }} />
        <Downloads {...{ t, data, edition, setEdition: setTab, busy, exportFile }} />
        <section className="bf-card bf-del-box">
          <h3 className="bf-h3">确认之后</h3>
          <p className="bf-secondary">每册单独一个 Word。项目进入“已完成”。结果出来后在 ⋯ 里登记。</p>
          <p className="bf-secondary">{t('确认终稿后，本项目的修改记录会进入')}{link(t('growth'), () => navigate('growth'))}。</p>
        </section>
      </aside>
    </div>
    {confirm && <LibraryDialog t={t} title={t('deliveryConfirm', { count: left })} close={() => setConfirm(false)}
      busy={busy} error={clean(error)} submit={submit} cancelLabel="回去勾" submitLabel="仍然确认">
      <p className="bf-secondary">没勾的递交检查项请线下自行核对。仍然确认终稿？</p>
    </LibraryDialog>}
  </>;
}

export function moveChapter(layout, id, destination) {
  const source = layout.findIndex(row => row.includes(id));
  if (source < 0 || source === destination || layout[source].length < 2 || !layout[destination]) return layout;
  return layout.map((row, i) => i === destination ? [...row, id] : i === source ? row.filter(n => n !== id) : row);
}

function VolumeTable({ t, plan, books, update, evidence, binding, coverRefs, show, disabled }) {
  const index = new Map(books.flatMap(v => v.chapters.map(c => [c.id, clean(c.title)])));
  const list = plan.merged ? [{ key: 'merged', title: t('响应文件'), ids: [...index.keys()] }]
    : books.map((v, i) => ({ ...v, ids: plan.layout[i] }));
  const [dragging, setDragging] = useState(null);
  const move = (id, i) => {
    const layout = moveChapter(plan.layout, id, i);
    if (layout !== plan.layout) update({ layout });
    setDragging(null);
  };
  const electronic = plan.copies.电子文档;
  const usb = /U\s*盘/iu.test(binding) || evidence.some(e => /U\s*盘/iu.test(e.summary));
  const hasScan = evidence.some(e => e.label === '电子版' && /PDF|扫描/iu.test(e.summary));
  return <Block title={t('分册方案')} note={list.length > 1 ? t('拖动章节可以换册') : ''}>
    <div className="bf-del-scroll"><table className="bf-table bf-del-table">
      {head(['册', '内容', '导出文件', '封面标记'].map(k => t(k)), [19, 28, 24, 29])}
      <tbody>{list.map((v, i) => {
        const first = v.ids[0], last = v.ids.at(-1);
        const summary = <>{index.get(first)}{first !== last && ' … ' + index.get(last)}
          <div className="bf-small bf-muted">{first}{first !== last && '–' + last} · {t('deliveryChapters', { count: v.ids.length })}</div></>;
        return <tr key={v.title} className={dragging && !v.ids.includes(dragging) ? 'bf-del-chosen' : ''}
          onDragOver={e => { if (dragging) e.preventDefault(); }}
          onDrop={e => { e.preventDefault(); if (dragging) move(dragging, i); }}>
          <th scope="row"><b>{t('deliveryIndex', { i: format(i) })}</b><div>{clean(v.title)}</div></th>
          <td>{list.length > 1 ? <details><summary>{summary}</summary>
            <More t={t} rows={v.ids} initial={20}>{id => <div className="bf-del-chapter" key={id} draggable={v.ids.length > 1}
              onDragStart={e => { setDragging(id); e.dataTransfer.setData('text/plain', id); }}
              onDragEnd={() => setDragging(null)}>{id} {index.get(id)}
              {list.map((dest, j) => j !== i && link(t('deliveryMove', { i: format(j) }), () => move(id, j),
                { key: j, disabled: v.ids.length < 2, className: 'bf-small' }))}</div>}</More>
          </details> : summary}</td>
          <td>{clean(v.title)}.docx{i === 0 && <div className="bf-muted bf-small">{t('自带目录和页码')}</div>}</td>
          <td>
            <input className="bf-input bf-del-mark" type="text" maxLength={80} disabled={disabled}
              aria-label={t('deliveryIndex', { i: format(i) }) + t('封面标记')} placeholder={t('留空不印')}
              value={plan.coverMarks[v.key]}
              onChange={e => update({ coverMarks: { ...plan.coverMarks, [v.key]: e.target.value } })} />
            {show({ refs: coverRefs[v.key] })}
          </td>
        </tr>;
      })}
      <tr><th scope="row"><b>{t('电子版')}</b><div>{electronic != null && t(usb ? 'deliveryUsb' : 'deliveryCopies', { count: electronic })}</div></th>
        <td>{t('全部内容，按响应文件架构的顺序')}{evidence.some(e => /独立封装|单独封装/u.test(e.summary)) && <div>{t('单独封装')}</div>}</td>
        <td>{t('可编辑 Word（WPS / Office 均可打开）')}{hasScan && t('＋签章后正本的彩色扫描 PDF')}</td>
        <td className="bf-muted">{t('不加标记')}</td>
      </tr>
      </tbody>
    </table></div>
  </Block>;
}

export function VolumesPage(props) {
  const { t, data, busy, runAction, request, exportFile, item } = props;
  const [changes, setChanges] = useState(null);
  const [saved, setSaved] = useState(false);
  const plan = changes ?? data.plan;
  const { books, binding, evidence, coverRefs } = data;
  const show = locations(props);
  const update = values => { setChanges({ ...plan, ...values }); setSaved(false); };
  const save = () => runAction(async () => {
    const result = await request('saveVolumes', plan);
    setChanges(result);
    setSaved(true);
  });
  const separate = books.length === 2 && books[0].name.includes('商务') && books[1].name.includes('技术')
    ? t('商务、技术分两册') : t('deliverySeparate', { count: books.length });
  return <>
    <div className="bf-row bf-del-top">
      <div><h2>{t('titleVolumes')}</h2><p className="bf-med bf-muted">{t('deliveryVolumeHelp')}</p></div>
      {books.length > 1 && <div role="radiogroup" aria-label={t('分册方式')} className="bf-chips bf-del-toggle">
        {[false, true].map(merged => <button key={String(merged)} role="radio" type="button" aria-checked={plan.merged === merged}
          onClick={() => update({ merged })}>{merged ? t('合成一册') : separate}</button>)}
      </div>}
      {btn(t(saved ? 'fillSaved' : '保存分册方案'), save, { primary: true, disabled: busy || !books.length || item.meta.archived })}
    </div>
    <div className="bf-del-columns">
      <main className="bf-del-main bf-del-stack">
        {books.length ? <VolumeTable {...{ t, plan, books, update, evidence, binding, coverRefs, show }}
          disabled={busy || item.meta.archived} /> : <div className="bf-card bf-del-box bf-empty">{t('暂无目录。')}</div>}
        <section className="bf-card bf-del-box bf-del-counts"><h3 className="bf-h3">{t('份数与装订')}</h3>
          <div className="bf-del-numbers">{countKeys.map(k => <label key={k}>
            <div className="bf-small bf-muted">{t(k)}</div>
            <input type="number" min={0} max={9999} aria-label={t(k)} value={plan.copies[k] ?? ''}
              onChange={e => update({ copies: { ...plan.copies, [k]: e.target.value === '' ? null : Number(e.target.value) } })} />
            {t('份')}</label>)}</div>
          {binding && <div className="bf-secondary">{clean(binding)}</div>}
          <div className="bf-row">
            {btn(t('生成封套标签'), () => exportFile('labels', null, plan),
              { disabled: busy || countKeys.some(k => plan.copies[k] == null) || !books.length })}
          </div>
        </section>
      </main>
      <aside className="bf-card bf-del-side bf-del-box">
        <h3 className="bf-h3">{t('招标文件怎么要求的')}</h3>
        {evidence.length ? evidence.map(e => <div className="bf-del-evidence" key={e.label}><b>{t(e.label)}</b> {clean(e.summary)} {show(e)}</div>)
          : <div className="bf-empty">{t('暂无递交要求。')}</div>}
      </aside>
    </div>
  </>;
}
