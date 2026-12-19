import { Fragment, useEffect, useState } from 'react';
import { SourceLocations } from './SourceLocations.js';

export const scoreView = '08-评分标准';
const countLinks = [['02-资格要求', '资格要求'], ['06-废标条款', '废标条款'], ['09-待澄清清单', '待澄清']];

export function UnitSearch({ rpc, project, labels, query, setQuery, preview, active }) {
  const [result, setResult] = useState(null);
  const term = query.trim();
  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const hits = await rpc('searchUnits', { project, query: term }, signal);
        if (!signal.aborted) setResult({ term, hits });
      } catch (error) {
        if (!signal.aborted) setResult({ term, error: error.message });
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [rpc, project, term, labels]);
  const hits = result?.term === term && result.hits;
  return <section className="bf-interpret-search bf-stack">
    <div className="bf-row">
      <input id="q-para" type="search" className="bf-input" aria-label="搜索原文段落"
        value={query} maxLength={1000} placeholder="搜索原文段落（含 AI 标为‘无’的段落）"
        onChange={event => setQuery(event.target.value)} />
      <span className="bf-small bf-muted">找漏标的条款：搜到后点开，在右侧修正标注</span>
    </div>
    {term && <div className="bf-card bf-unit-results">
      {hits ? <>
        <div role="status" className="bf-small bf-muted">找到 {hits.length} 段{hits.length === 50 && '（最多显示 50 段）'}</div>
        {hits.map(({ unit, path, position, snippet, label }) =>
          <button key={unit} type="button" className="bf-row bf-unit-hit" aria-current={active === unit || undefined}
            onClick={() => preview({ unit })}>
            <span>{snippet}</span>
            <span className="bf-small bf-muted">{path.slice(-2).join(' · ')} · 第 {position} 段</span>
            {label?.types.map(type => <span key={type} className={'bf-pill' + (type === '无' ? '' : ' bf-pill-amber')}>{type}</span>)}
          </button>)}
        {!hits.length && <p>没有匹配的段落。</p>}
      </> : result?.term === term ? <p role="alert" className="bf-red">{result.error}</p> : <p role="status">正在搜索…</p>}
    </div>}
  </section>;
}

export function ScoreSummary({ score }) {
  return <span className="bf-muted">{score.method && score.method + ' · '}
    {score.stated_total != null && score.stated_total !== score.total
      ? '各因素合计 ' + score.total + ' 分 · 原文总分 ' + score.stated_total + ' 分'
      : '总分 ' + score.total + ' 分'}</span>;
}

function ScoreBar({ score }) {
  return <>
    <div className="bf-score-distribution">
      <div className="bf-score-bar" aria-hidden="true">
        {score.factors.map(({ name, score: points }, i) =>
          <span key={i} style={{ flexGrow: points }} title={name + ' ' + points + ' 分'}>{points}</span>)}
      </div>
      <div className="bf-score-legend bf-small" aria-label="评审因素分值">
        {score.factors.map(({ name, score: points }, i) => <span key={i}>{name} {points}</span>)}
      </div>
    </div>
    {score.warning && <p className="bf-score-warning bf-small">{score.warning}</p>}
  </>;
}

function TypeTag({ type }) {
  return <span className={'bf-pill' + (type === '客观' ? ' bf-pill-blue' : '')}>{type}</span>;
}

function FocusCards({ focus, t, index, preview, navigate }) {
  const { status, items } = focus;
  const count = items?.filter(row => row.status === '关注').length;
  return <section className="bf-stack bf-focus" aria-label="重点提示">
    <div className="bf-row">
      <h2>重点提示</h2>
      {status === 'done' && <span className="bf-warn">{count} 项需关注</span>}
      <span className="bf-grow" />
      <span className="bf-small bf-muted">关注哪些条款在知识库“<a href="#bf-wiki-focus" onClick={event => {
        event.preventDefault();
        navigate('wiki', null, { path: '解读/重点提示' });
      }}>解读 / 重点提示</a>”维护，可以增删</span>
    </div>
    {status === 'done' ? <div className="bf-focus-grid">
      {items.map(row => {
        const alert = row.status === '关注';
        const absent = row.status === '未提及';
        const variant = alert ? 'bf-warm' : absent ? 'bf-soft' : 'bf-card';
        return <article className={'bf-stack bf-focus-card ' + variant} key={row.name}>
          <div className="bf-row">
            <h3 className="bf-grow">{row.name}</h3>
            <span className={'bf-pill' + (alert ? ' bf-pill-amber' : absent ? '' : ' bf-pill-green')}>{row.status}</span>
          </div>
          <p className={absent ? 'bf-muted' : 'bf-secondary'}>{row.summary}</p>
          <div className="bf-small">{absent ? <span className="bf-muted">已全文检索</span>
            : <SourceLocations {...{ t, index, preview }} refs={row.refs} />}</div>
        </article>;
      })}
    </div> : status === 'failed'
      ? <p role="alert" className="bf-red">重点提示识别失败，请在“退回重做某一份…”中选择“重点提示”。</p>
      : <p role="status" className="bf-muted">{status === 'active' ? '正在识别重点条款…' : '重点提示尚未生成。'}</p>}
  </section>;
}

export function InterpretOverview({ data, select, preview, search, t, index, navigate }) {
  const { score, basic, views } = data;
  const top = score?.tables.flatMap(table => table.groups.flatMap(group =>
    group.items.map(item => ({ ...item, factor: group.name }))))
    .filter(item => item.score != null).sort((a, b) => b.score - a.score).slice(0, 4);
  return <div className="bf-interpret-overview bf-stack">
    <FocusCards focus={data.focus} {...{ t, index, preview, navigate }} />
    <div className="bf-overview-columns">
      <section className="bf-stack bf-score-overview">
        <div className="bf-row">
          <h2>评分一览</h2>
          {score && <ScoreSummary score={score} />}
          <button className="bf-link" type="button" onClick={() => select(scoreView)}>看评分标准 ›</button>
        </div>
        {score ? <>
          <ScoreBar score={score} />
          {!!top.length && <div className="bf-muted bf-small">分值最高的几项</div>}
          {top.map(item => <div className="bf-top-score" key={item.unit}>
            <b>{item.score}</b>
            <button type="button" className="bf-interpret-value" onClick={() => preview({ unit: item.unit })}>
              {item.factor !== item.name && item.factor + ' · '}{item.name}
            </button>
            <TypeTag type={item.type} />
            {!!item.chapters.length && <span className="bf-small bf-muted">{item.chapters.join('、')}</span>}
          </div>)}
        </> : <p className="bf-muted">未识别到结构化评分表，可逐条查看 {views[scoreView].length} 条评分标准。</p>}
        <div className="bf-row bf-overview-counts">
          {countLinks.map(([id, label]) =>
            <button className="bf-link" key={id} type="button" onClick={() => select(id)}>
              {label} {views[id].length} 条
            </button>)}
        </div>
      </section>
      <section className="bf-stack bf-basic">
        <h2>基本概况</h2>
        <dl className="bf-card">
          {Object.entries(basic).map(([key, fact]) => <Fragment key={key}>
            <dt className="bf-muted">{key}</dt>
            <dd>{fact?.refs.length ? <>
              <button type="button" className="bf-interpret-value" onClick={() => preview({ unit: fact.refs[0] })}>{fact.value}</button>
              <div className="bf-small"><SourceLocations {...{ t, index, preview }} refs={fact.refs} /></div>
            </> : <>
              <span className="bf-muted">{fact ? fact.value : '概况未收录'}</span>{' '}
              <button type="button" className="bf-link" onClick={() => search(key)}>搜原文 ›</button>
            </>}</dd>
          </Fragment>)}
        </dl>
        <button type="button" className="bf-small bf-link" onClick={() => select('01-项目概况')}>完整项目概况 ›</button>
      </section>
    </div>
    <p className="bf-small bf-muted">确认之后，{t('afterInterpretationHint')}</p>
  </div>;
}

export function ScoreDetails({ score, index, preview, t, focus, targeted, refs }) {
  const selected = refs && score.tables.flatMap(table => table.groups.flatMap(group => group.items))
    .find(item => refs.includes(item.unit));
  const rule = (row, formula) => <div className={'bf-score-rule' + (row.no === focus ? ' bf-evidence-target' : '')}
    key={row.no} ref={row.no === focus ? targeted : undefined}>
    <span>{formula && row.formula ? row.formula : row.summary}</span>
    <SourceLocations {...{ t, index, preview }} refs={row.refs} />
  </div>;
  const prices = score.rules.filter(row => row.price);
  const rules = score.rules.filter(row => !row.price);
  return <div className="bf-stack bf-score-details">
    <ScoreBar score={score} />
    {!!prices.length && <section className="bf-card bf-score-prices">
      <div className="bf-row"><h3 className="bf-grow">价格分与评审规则</h3><span className="bf-pill bf-pill-blue">客观 · 公式计算</span></div>
      {prices.map(row => rule(row, true))}
    </section>}
    {score.tables.map(({ header, groups }, i) => <section className="bf-stack" key={header}>
      {score.tables.length > 1 && <div className="bf-row">
        <h3 className="bf-grow">评分表 {i + 1}</h3>
        <button className="bf-button" type="button" onClick={() => preview({ unit: header })}>在右侧看原表</button>
      </div>}
      <div className="bf-read-table-wrap">
        <table className="bf-table bf-read-table bf-score-table">
          <thead><tr>{['评审因素', '评分项', '分值', '怎么得分', '类型', '写在'].map(key => <th scope="col" key={key}>{key}</th>)}</tr></thead>
          {groups.map(group => <tbody key={group.items[0].unit}>
            {group.items.map((item, n) => <tr key={item.unit}
              ref={item.unit === selected?.unit ? targeted : undefined}
              className={item.unit === selected?.unit ? 'bf-evidence-target' : undefined}>
              {!n && <th scope="rowgroup" rowSpan={group.items.length}>{group.name}<div className="bf-small bf-muted">{group.score} 分</div></th>}
              <td><button type="button" className="bf-interpret-value" onClick={() => preview({ unit: item.unit })}>{item.name}</button></td>
              <td><b>{item.score ?? '—'}</b></td>
              <td>{item.tiers.length ? item.tiers.map(([label, a, b]) =>
                <span key={label} className="bf-pill">{label} {a}–{b}</span>) : item.text}</td>
              <td><TypeTag type={item.type} /></td>
              <td className="bf-small bf-secondary">{item.chapters.join('、')}</td>
            </tr>)}
          </tbody>)}
        </table>
      </div>
    </section>)}
    {!!rules.length && <details className="bf-card bf-score-rules" open={rules.some(row => row.no === focus)}>
      <summary>评审规则　<span className="bf-muted">{rules.length} 条</span></summary>
      {rules.map(row => rule(row, false))}
    </details>}
  </div>;
}
