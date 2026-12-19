import { createElement as h, Fragment, useEffect, useState } from 'react';
import { btn, clean, el, grow, head, LibraryDialog, link, option, select } from './LibraryUI.js';
import { Pagination, paginate } from './Pagination.js';
import { dateShort, EvaluationProgress, pct, PendingReview, ReviewDialog } from './WikiPage.js';

const datasets = { tune: '调优', validation: '验证', unused: '不用' };
const evaluationSets = { tune: '调优集', validation: '验证集' };

export function growthGroups(t, steps) {
  const groups = steps.slice(0, 6).map(row => ({ title: t(row.title), id: row.step, steps: [row.step], count: row.count }));
  if (steps.length > 6) {
    const rest = steps.slice(6);
    groups.push({ title: t('其他 {count} 个步骤', { count: rest.length }), id: 'other', steps: rest.map(row => row.step),
      count: rest.reduce((total, row) => total + row.count, 0) });
  }
  return groups;
}

function SampleList({ t, group, rows, error, back, preview, busy, initialSize }) {
  const [view, setView] = useState({ page: 1, size: initialSize ?? 10 });
  const paging = paginate(rows ?? [], view.page, view.size);
  return el('section', 'bf-card bf-growth-table',
    el('header', 'bf-growth-table-head',
      el('h2', 'bf-h3', t('{step} · {count} 条', { step: group.title, count: rows?.length ?? group.count })),
      grow(), btn(t('← 返回'), back, { className: 'bf-wiki-short' })),
    error && h('p', { className: 'bf-alert', role: 'alert' }, clean(error)),
    !rows && !error && el('p', 'bf-growth-empty bf-small bf-muted', t('loading')),
    rows && h(Fragment, null,
      el('div', 'bf-scroll', h('table', { className: 'bf-table bf-growth-table-layout' },
        head(['项目', '子任务', '来源', '题目 / 答案'].map(label => t(label)), [22, 40, 18, 20]),
        h('tbody', null, paging.items.map(row => h('tr', { key: row.project + '/' + row.id },
          h('td', null, clean(row.short_name)), h('th', { scope: 'row' },
            group.id === 'other' && el('div', 'bf-small bf-muted', t(row.step_title)), clean(row.title)),
          h('td', { className: row.source === 'human' ? 'bf-warn' : undefined },
            t(row.source === 'human' ? '人工修改' : 'AI 通过核对')),
          h('td', null, link(t('题目'), () => preview(row, 'question'), { disabled: busy }), ' · ',
            link(t('答案'), () => preview(row, 'answer'), { disabled: busy }))))))),
      h(Pagination, { t, label: t('共 {count} 条样本', { count: rows.length }), paging, size: view.size,
        change: change => setView(previous => ({ ...previous, ...change })) })));
}

function SamplesByStep({ t, data, groups, projects, open }) {
  return el('section', 'bf-card bf-growth-table',
    el('header', 'bf-growth-table-head', el('h2', 'bf-h3', t('样本按步骤')),
      el('span', 'bf-small bf-muted', t('{count} 个项目合计', { count: projects.length }))),
    el('div', 'bf-scroll', h('table', { className: 'bf-table bf-growth-table-layout' },
      head(['步骤', '样本', '占比', '查看'].map(label => t(label)), [34, 14, 36, 16]),
      h('tbody', null, groups.map(row => {
        const portion = pct(data.samples ? row.count / data.samples : 0);
        return h('tr', { key: row.id },
          h('th', { scope: 'row', className: row.id === 'other' ? 'bf-muted' : undefined }, row.title),
          h('td', null, row.count),
          h('td', null, h('div', { className: 'bf-growth-track', 'aria-label': portion }, h('span', { style: { width: portion } }))),
          h('td', null, link(t('逐条'), () => open(row))));
      }), !groups.length && h('tr', null, h('td', { colSpan: 4, className: 'bf-muted' }, t('目前没有训练样本')))))));
}

function DatasetDialog({ t, projects, close, busy, error, save }) {
  const [form, setForm] = useState(() => Object.fromEntries(projects.map(p => [p.name, p.dataset])));
  const choices = Object.entries(datasets).map(([key, label]) => option(key, t(label)));
  return h(LibraryDialog, { t, title: t('设定评测集'), close, busy, error, submitLabel: t('save'),
    submit: () => save(Object.fromEntries(projects.filter(p => form[p.name] !== p.dataset).map(p => [p.name, form[p.name]]))) },
    el('div', 'bf-dataset-projects', projects.map(project => h('div', { key: project.name, className: 'bf-dataset-row' },
      h('label', { className: 'bf-row' },
        h('span', null, clean(project.short_name), project.archived && h('small', { className: 'bf-muted' }, ' · ' + t('archiveTab'))),
        select(form[project.name] ?? project.dataset, value => setForm(previous => ({ ...previous, [project.name]: value })), choices))))));
}

export function GrowthPage({ t, data, run, doEval, mutate, requestRows, preview, download, busy, error, registerModal, initialSize }) {
  const [modal, setModal] = useState(null);
  const [selected, selectItem] = useState(null);
  const [groupId, setGroupId] = useState(null);
  const [loaded, setLoaded] = useState(null);
  const [exported, setExported] = useState(null);
  useEffect(() => { registerModal(Boolean(modal)); return () => registerModal(false); }, [modal, registerModal]);
  const active = run?.state === 'running';
  const tuned = data.projects.filter(p => p.dataset === 'tune');
  const byProject = tuned.map(p => clean(p.short_name) + ' ' + p.samples).join(' · ');
  const registered = data.eval_sets
    .map(row => t('{project}（{dataset}）', { project: clean(row.project), dataset: t(evaluationSets[row.dataset]) })).join(' · ');
  const runs = [data.eval.tune, data.eval.validation];
  const score = runs.some(Boolean) ? runs.map(result => pct(result?.exact)).join(' / ') : '—';
  const dates = [...new Set(runs.filter(Boolean).map(r => dateShort(r.date)))].join(' · ');
  const evalNote = runs.some(Boolean) ? [runs.filter(Boolean).map(result =>
    clean(result.project) + t(datasets[result.dataset])).join(' · '), dates].join(' · ') : t('尚未建立评测集');
  const groups = growthGroups(t, data.steps);
  const group = groups.find(row => row.id === groupId);
  const groupKey = group?.steps.join(',');
  const projectsKey = tuned.map(p => p.name + '/' + p.samples).join(',');
  useEffect(() => {
    if (!groupKey) return;
    const controller = new AbortController();
    setLoaded(null);
    requestRows(groupKey.split(','), controller.signal)
      .then(rows => { if (!controller.signal.aborted) setLoaded({ groupKey, rows }); })
      .catch(err => { if (!controller.signal.aborted) setLoaded({ groupKey, error: err.message }); });
    return () => controller.abort();
  }, [groupKey, projectsKey, data.human, data.corrected, requestRows]);
  function review(operation, item) {
    if (operation === 'reject') setModal({ operation, item });
    else mutate('accept', { id: item.id }, () => selectItem(null));
  }
  const cards = [
    ['训练样本', data.samples, byProject],
    ['人工修改过的', data.human, t('补填、改章节后开始累积')],
    ['方法论待审', data.wiki.pending, t('wiki 共 {pages} 页已生效', { pages: data.wiki.pages })],
    ['评测 · 标注一致率', score, evalNote],
  ];
  const exportButton = primary => btn(t('导出数据集'), () => download(setExported),
    { primary, disabled: busy, className: primary ? 'bf-wiki-wide' : undefined });
  return h(Fragment, null,
    h('div', { className: 'bf-wiki-content', inert: modal ? true : undefined },
      el('header', 'bf-lib-heading bf-wiki-heading',
        el('div', 'bf-lib-heading-copy', el('h1', 'bf-h1', t('growth')),
          el('p', 'bf-muted', t('每个子任务的题目和通过核对的答案就是一条训练样本；你的修改会替换成更好的答案。'))),
        exportButton(false)),
      error && !modal && h('p', { role: 'alert', className: 'bf-alert' }, clean(error)),
      el('div', 'bf-growth-stats', cards.map(([label, value, caption]) =>
        h('section', { className: 'bf-card bf-growth-stat', key: label },
          el('div', 'bf-muted bf-small', t(label)),
          el('div', 'bf-growth-value' + (value === '—' ? ' bf-muted' : ''), value),
          caption && el('div', 'bf-muted bf-small', caption)))),
      el('div', 'bf-lib-columns',
        el('main', 'bf-growth-main',
          group ? h(SampleList, { key: group.id, t, group, rows: loaded?.groupKey === groupKey ? loaded.rows : undefined,
            error: loaded?.groupKey === groupKey ? loaded.error : undefined, back: () => setGroupId(null), preview, busy, initialSize })
            : h(SamplesByStep, { t, data, groups, projects: tuned, open: row => setGroupId(row.id) }),
          h(PendingReview, { t, items: data.wiki.items, steps: data.wiki.steps, selected, selectItem, active, run,
            doEval, review, busy, heading: true })),
        el('aside', 'bf-card bf-growth-dataset',
          el('h2', 'bf-h3', t('训练数据集')),
          el('div', 'bf-growth-dataset-check',
            el('b', 'bf-green', '✓'), el('div', null, t('训练样本 {count} 条', { count: data.samples }),
              byProject && el('div', 'bf-small bf-muted', t('调优集项目：{projects}', { projects: byProject }),
                data.corrected > 0 && t('（含人工修改 {count} 条）', { count: data.corrected })))),
          el('div', 'bf-growth-dataset-check',
            el('b', registered ? 'bf-green' : 'bf-warn', registered ? '✓' : '○'),
            el('div', null, registered ? t('评测集：{projects}', { projects: registered }) : t('评测集尚未设定'),
              el('div', 'bf-small', link(t('设定评测集 ›'), () => setModal({ operation: 'dataset' }))))),
          exportButton(true),
          el('div', 'bf-small bf-muted', t('导出为 JSONL，每行是一条题目和答案，包含共享前缀。')),
          exported && h('div', { role: 'status', className: 'bf-small bf-green' },
            t('已导出 {count} 条 · {file}', exported)),
          h(EvaluationProgress, { t, run })))),
    modal?.operation === 'dataset' && h(DatasetDialog, { t, projects: data.projects, close: () => setModal(null),
      busy, error: clean(error), save: projects => mutate('saveDatasets', { projects }, () => setModal(null)) }),
    modal?.operation === 'reject' && h(ReviewDialog, { t, item: modal.item, close: () => setModal(null),
      busy, error: clean(error), submit: reason => mutate('reject', { id: modal.item.id, reason },
        () => { setModal(null); selectItem(null); }) }));
}
