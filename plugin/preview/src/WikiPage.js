import { createElement as h, Fragment, useEffect, useMemo, useState } from 'react';
import { btn, clean, el, field, grow, head, input, LibraryDialog, link, matches, option, pill, select } from './LibraryUI.js';
import { parseGfm } from './markdown/parse.ts';
import { renderMarkdown } from './markdown/render.tsx';

const pageOrder = {
  解读: ['章节角色', '条款类型', '条款标注要点', '项目概况字段', '重点提示', '需求条目整理', '合同模板条款'],
  组织: ['响应文件目录', '条目归章', '条款响应方式', '评分驱动的章节结构', '正文分节', '资料选用', '资料类型', '资料锚点'],
  写作: ['模板填写', '正文写作', '企业资料使用', '无资料时的撰写', '占位判断', '已给出的值与占位', '团队配置写法',
    '承诺函写法', '评分项承诺写法', '服务方案常用模块', '行文要求'],
};
const notes = [
  '一页一个主题，同一条规则只写一处', '不写针对某份招标文件的个案规则',
  '示例一律用虚构的值', '改动先进待审，确认后合入', '审查不满足和你的修改会自动生成待审条目',
];

export const dateShort = value => value && /^\d{4}-\d\d-\d\d/u.test(value) ? value.slice(5, 10) : value || '—';
const pathLabel = value => clean(value.split('/').join(' / '));
export const pct = value => Number.isFinite(value) ? +(100 * value).toFixed(1) + '%' : '—';
const stepNames = (ids, steps) => ids.map(id => steps.find(row => row.id === id)?.title ?? id);
const stepTags = (t, ids, steps) => stepNames(ids, steps).map((title, index) => h('span', {
  key: ids[index], className: 'bf-lib-pill',
}, t(title)));

function sortWikiPages(categories, pages) {
  function rank(page) {
    const index = (pageOrder[page.category] ?? []).indexOf(page.path.split('/').at(-1));
    return index === -1 ? 100 + page.order : index;
  }
  return pages.slice().sort((a, b) => categories.indexOf(a.category) - categories.indexOf(b.category)
    || rank(a) - rank(b) || a.title.localeCompare(b.title, 'zh-CN'));
}

function changesOf(page) {
  return page.changes.split('\n').filter(line => line.trim()).map(line => {
    const item = line.match(/^\s*[-*]?\s*(\d{4}-\d\d-\d\d)\s*(?:[|·]\s*)?(.*)$/u);
    return { date: item ? dateShort(item[1]) : '', message: clean(item ? item[2] : line) };
  });
}

function editableBody(text) {
  const refs = [...new Set(text.match(/\bU\d{4,}\b/gu) ?? [])];
  return {
    refs,
    text: text.replace(/\bU\d{4,}\b/gu, ref => '［原文位置 ' + (refs.indexOf(ref) + 1) + '］'),
  };
}

function Markdown({ text }) {
  return el('div', 'bf-pv-markdown bf-wiki-markdown', renderMarkdown(parseGfm(editableBody(text || '').text)));
}

function BodyPreview({ t, body }) {
  const [expanded, setExpanded] = useState(false);
  const root = useMemo(() => parseGfm(editableBody(body).text), [body]);
  const listCount = root.children.reduce((sum, node) => sum + (node.type === 'list' ? node.children.length : 0), 0);
  const size = node => node.type === 'list' ? node.children.length : 1;
  const total = root.children.reduce((sum, node) => sum + size(node), 0);
  let left = 4;
  const visible = expanded ? root.children : root.children.flatMap(node => {
    if (left <= 0) return [];
    const result = node.type === 'list' ? { ...node, children: node.children.slice(0, left) } : node;
    left -= size(node);
    return [result];
  });
  return h(Fragment, null, el('div', 'bf-pv-markdown bf-wiki-markdown', renderMarkdown({ ...root, children: visible })),
    total > 4 && link(expanded ? t('收起全文 ▴') : t('展开全文（{count} 条规则）▾', { count: listCount || total }),
      () => setExpanded(!expanded), { 'aria-expanded': expanded }));
}

export function EvaluationProgress({ t, run, id = null }) {
  if (!run || run.id !== id || run.state === 'idle') return null;
  const label = run.current?.dataset === 'tune' ? t('调优') : t('验证');
  const current = run.current ? t('{project}（{dataset}）', { project: clean(run.current.project), dataset: label }) : '';
  return h('div', { role: run.state === 'error' ? 'alert' : 'status', className: 'bf-small bf-muted bf-wiki-eval-progress' },
    run.state === 'error' ? clean(run.message) : run.state === 'done' ? t('评测完成（{total}/{total}）', run)
      : t('正在评测（{completed}/{total}）{current}', { ...run, current }));
}

function Comparison({ t, result }) {
  if (!result?.checks) return null;
  function metrics({ exact, metrics }) {
    return [pct(exact), ...['废标', '资格', '评分'].map(key =>
      pct(metrics[key]?.recall) + ' / ' + pct(metrics[key]?.precision))];
  }
  return el('div', 'bf-scroll',
    h('table', { className: 'bf-table bf-wiki-metrics' },
      head(['评测结果', '一致率', '废标', '资格', '评分'].map(label => t(label))),
      h('tbody', null, result.checks.map(({ run, baseline }, index) =>
        h(Fragment, { key: run.file },
          h('tr', null, h('th', { scope: 'row' }, index < 2 ? t('调优第 {n} 次', { n: index + 1 }) : t('验证')),
            ...metrics(run).map((value, i) => h('td', { key: i }, value))),
          h('tr', null, h('th', { scope: 'row', className: 'bf-muted' }, t('基线')),
            ...metrics(baseline).map((value, i) => h('td', { key: i, className: 'bf-muted' }, value))))))),
    el('div', 'bf-small bf-muted', t('废标、资格、评分按召回率 / 精度显示。')));
}

function Changes({ t, items }) {
  return items.length > 0 && h(Fragment, null, el('div', 'bf-wiki-rule'),
    el('div', 'bf-small bf-muted', t('变更记录')),
    el('div', 'bf-secondary', items.map(({ date, message }, index) =>
      h('div', { key: index }, date ? date + ' ' : '', message))));
}

export function PendingReview({ t, items, steps, selected, selectItem, active, run, doEval, review, busy, heading = false }) {
  const detail = items.find(item => selected === item.id);
  return el('div', 'bf-lib-columns bf-wiki-pending-columns',
    el('section', 'bf-card bf-wiki-pending',
      heading && el('h2', 'bf-h3', t('方法论待审')),
      !items.length && el('p', 'bf-small bf-muted', t('目前没有待审条目')),
      items.map(item => {
        const { id, steps: ids = [], evaluation } = item;
        const requiresEval = ids.includes('label');
        const allowed = !item.conflict && (!requiresEval || evaluation?.allowed);
        const notice = item.conflict ? (!item.invalid && t('目标页已变化，请重新提交待审。'))
          : requiresEval ? evaluation?.reason
            : t('这一页用于 {steps}，目前没有评测集，由你判断', { steps: stepNames(ids, steps).map(label => t(label)).join('、') });
        return h('div', { className: 'bf-wiki-pending-row', key: id },
          el('div', 'bf-row bf-wiki-pending-line',
            el('div', 'bf-wiki-pending-copy',
              h('b', null, pathLabel(item.path)), ' · ', clean(item.summary),
              !item.invalid && el('div', 'bf-muted bf-small',
                [item.source && t('来源：{source}', { source: clean(item.source) }), dateShort(item.created),
                  t('影响步骤：{steps}', { steps: stepNames(ids, steps).map(label => t(label)).join('、') })].filter(Boolean).join(' · '))),
            !item.invalid && btn(t('查看改动'), () => selectItem(id), { className: 'bf-wiki-short', 'aria-expanded': detail?.id === id }),
            btn(t('驳回'), () => review('reject', item), { className: 'bf-wiki-short', disabled: busy || active && run.id === id }),
            btn(t('采纳'), () => review('accept', item), { primary: true, className: 'bf-wiki-short',
              disabled: busy || !allowed || active && run.id === id })),
          notice && el('div', 'bf-muted bf-small', clean(notice)),
          requiresEval && !item.conflict && h(Fragment, null,
            evaluation?.status !== 'no-baseline' && btn(t('运行评测'), () => doEval(id),
              { className: 'bf-wiki-short', disabled: busy || active }),
            h(EvaluationProgress, { t, run, id })));
      })),
    detail && el('aside', 'bf-card bf-wiki-detail',
      el('div', 'bf-small bf-muted', pathLabel(detail.path) + '.md'),
      h('h2', null, clean(detail.title)),
      el('div', 'bf-wiki-tags', stepTags(t, detail.steps, steps)),
      detail.mode === 'create' && detail.conflict
        ? h(Markdown, { text: detail.before })
        : detail.preview?.map(({ text, added }, index) => text && h('div', {
          key: index, className: added ? 'bf-wiki-added' : undefined,
        }, h(Markdown, { text }))),
      h(Changes, { t, items: changesOf({ changes: detail.changes ?? '' }) }),
      h(Comparison, { t, result: detail.evaluation })));
}

export function ReviewDialog({ t, item, close, submit, busy, error }) {
  const [reason, setReason] = useState('');
  return h(LibraryDialog, { t, title: t('驳回“{title}”？', { title: clean(item.title ?? item.path) }), close, busy, error,
    submit: () => submit(reason), submitLabel: t('驳回') },
  field(t('驳回理由（选填）'), h('textarea', { className: 'bf-input bf-wiki-edit', rows: 3, value: reason,
    onChange: event => setReason(event.target.value) })));
}

function NewWikiDialog({ t, data, close, submit, busy, error }) {
  const [form, setForm] = useState({ category: data.categories[0], title: '', steps: [], body: '', reason: '', mode: 'create' });
  const set = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  return h(LibraryDialog, { t, title: t('新增页面'), close, busy, error, submit: () => submit(form),
    submitLabel: t('提交待审'), disabled: !form.title.trim() || !form.steps.length || !form.body.trim() || !form.reason.trim() },
  field(t('分类'), select(form.category, next => set('category', next), data.categories.map(title => option(title, t(title))))),
  field(t('标题'), input(form.title, next => set('title', next), { required: true })),
  h('fieldset', { className: 'bf-wiki-steps' }, h('legend', null, t('哪些步骤会用')),
    data.steps.map(({ id, title }) => h('label', { key: id }, h('input', { type: 'checkbox', checked: form.steps.includes(id),
      onChange: event => set('steps', event.target.checked ? [...form.steps, id] : form.steps.filter(s => s !== id)),
    }), t(title)))),
  field(t('正文'), h('textarea', { className: 'bf-input bf-wiki-edit', rows: 6, value: form.body, required: true,
    onChange: event => set('body', event.target.value) })),
  field(t('为什么加'), input(form.reason, next => set('reason', next), { required: true })));
}

function EditWiki({ t, page, close, submit, busy }) {
  const [initial] = useState(() => ({ ...editableBody(page.body), hash: page.hash, body: page.body }));
  const [body, setBody] = useState(initial.text);
  const [reason, setReason] = useState('');
  const restored = body.replace(/［原文位置 (\d+)］/gu, (label, number) => initial.refs[Number(number) - 1] ?? label);
  return h('form', { className: 'bf-stack', onSubmit: event => {
    event.preventDefault();
    if (!busy && restored.trim() && reason.trim()) {
      submit({ mode: 'replace', path: page.path, hash: initial.hash, body: restored, reason });
    }
  } },
  field(t('正文 Markdown'), h('textarea', { className: 'bf-input bf-wiki-edit', rows: 14, value: body, required: true,
    onChange: event => setBody(event.target.value) })),
  field(t('为什么改'), input(reason, setReason, { required: true })),
  el('div', 'bf-row', btn(t('取消'), close, { disabled: busy }),
    btn(t('提交待审'), null, { type: 'submit', primary: true,
      disabled: busy || !body.trim() || !reason.trim() || restored.trim() === initial.body })));
}

function usedIn(page, steps, projects) {
  const options = steps.filter(step => page.steps.includes(step.id) && step.route);
  const ordered = projects.filter(project => !project.error && !project.meta?.archived)
    .slice().sort((a, b) => (b.meta?.created_at ?? 0) - (a.meta?.created_at ?? 0));
  for (const project of ordered) {
    const match = options.find(step => project.steps.some(state => state.name === step.id && state.status !== 'waiting'));
    if (match) {
      if (['parse', 'map', 'label'].includes(match.id)) return { name: project.name, original: true };
      if (match.id === 'check') return { name: project.name, route: 'document', detail: { jump: 'first' } };
      if (match.id === 'assemble') return { name: project.name, route: 'assemble' };
      return { name: project.name, route: match.route };
    }
  }
  return null;
}

function WikiDetail({ t, page, steps, projects, navigate, openProjectOriginal, busy, editing, setEditing, submit }) {
  const gates = [...new Set(steps.filter(step => step.gate && page.steps.includes(step.id)).map(step => step.gate))].sort();
  const use = usedIn(page, steps, projects);
  return el('aside', 'bf-card bf-wiki-detail',
    el('div', 'bf-muted bf-small', pathLabel(page.path) + '.md'),
    h('h2', null, clean(page.title)),
    el('div', 'bf-wiki-tags', stepTags(t, page.steps, steps), gates.length > 0 &&
      el('span', 'bf-small bf-muted', t('· 对应关口 {gates}', { gates: gates.map(n => '①②③④⑤⑥'[n - 1]).join(' · ') }))),
    editing ? h(EditWiki, { t, page, close: () => setEditing(false), submit, busy }) : h(Fragment, null,
      h(BodyPreview, { t, body: page.body }),
      h(Changes, { t, items: changesOf(page) }),
      el('div', 'bf-row bf-wiki-actions', btn(t('修改这一页'), () => setEditing(true)),
        use && btn(t('看它用在哪'), () => use.original ? openProjectOriginal(use.name) : navigate(use.route, use.name, use.detail))),
      el('div', 'bf-wiki-note',
        t('改动先进待审，采纳后生效并记入变更日志。用于逐段标注的页面需先评测。'))));
}

function WikiLogs({ t, data, choose }) {
  return el('div', 'bf-card bf-scroll bf-wiki-log',
    h('table', { className: 'bf-table bf-wiki-table' },
      head(['日期', '动作', '页面', '说明'].map(label => t(label)), [10, 8, 29, 53]),
      h('tbody', null, data.logs.map(({ date, action, pages, description }, index) =>
        h('tr', { key: index }, h('td', null, dateShort(date)), h('td', null, t(action)),
          h('td', null, pages.map((path, i) => h(Fragment, { key: i }, i > 0 && '、',
            data.pages.some(page => page.path === path) ? link(clean(path), () => choose(path)) : clean(path)))),
          h('td', null, clean(description)))))));
}

export function WikiPage({ t, data, projects, initialPath = null, navigate, openProjectOriginal, run, doEval, mutate, busy, error, registerModal }) {
  const [tab, setTab] = useState('pages');
  const [query, setQuery] = useState('');
  const [step, setStep] = useState('');
  const [selected, setSelected] = useState(initialPath);
  const [pending, setPending] = useState(null);
  const [editor, setEditor] = useState(null);
  const [modal, setModal] = useState(null);
  useEffect(() => { registerModal(Boolean(modal)); return () => registerModal(false); }, [modal, registerModal]);
  const ordered = useMemo(() => sortWikiPages(data.categories, data.pages), [data.categories, data.pages]);
  const pages = ordered.filter(p => (!step || p.steps.includes(step)) && matches(query, p.title, p.body));
  const unpublished = selected === initialPath && initialPath && !data.pages.some(p => p.path === initialPath);
  const page = unpublished ? null : pages.find(p => p.path === selected) ?? pages[0];
  const counts = { pages: data.pages.length, pending: data.pending.length, logs: data.logs.length };
  const active = run?.state === 'running';
  function choose(path) {
    setSelected(path);
    setEditor(null);
    setQuery('');
    setStep('');
    setTab('pages');
  }
  const submit = form => mutate('submit', form, value => {
    setModal(null);
    setEditor(null);
    setPending(value.id);
    setTab('pending');
  });
  function review(operation, item) {
    if (operation === 'reject') setModal({ operation, item });
    else mutate('accept', { id: item.id }, () => setPending(null));
  }
  const reviewProps = { t, items: data.pending, steps: data.steps, selected: pending, selectItem: setPending,
    active, run, doEval, review, busy };
  const filteredGroups = data.categories.map(category => ({ category, rows: pages.filter(p => p.category === category) }));
  const stats = data.steps.map(s => ({ ...s, count: data.pages.filter(p => p.steps.includes(s.id)).length }));
  return h(Fragment, null,
    h('div', { className: 'bf-wiki-content', inert: modal ? true : undefined },
      el('header', 'bf-lib-heading bf-wiki-heading',
        el('div', 'bf-lib-heading-copy', el('h1', 'bf-h1', t('wiki')),
          el('p', 'bf-muted', t('AI 每一步怎么判断、怎么写的规则，所有项目共用。程序按步骤挑页，拼进子任务的题目里；改了这里，下一次运行就按新规则做。'))),
        btn(t('运行评测'), () => doEval(), { className: 'bf-wiki-wide', disabled: busy || active }),
        btn(t('新增页面'), () => setModal({ operation: 'new' }), { primary: true, className: 'bf-wiki-wide', disabled: busy })),
      h(EvaluationProgress, { t, run }),
      h('nav', { className: 'bf-lib-tabs', 'aria-label': t('wiki') },
        [['pages', '知识页'], ['pending', '待审'], ['logs', '变更日志']].map(([key, label]) =>
          h('a', { key, href: '#bf-wiki-' + key, 'aria-current': tab === key ? 'page' : undefined,
            onClick: event => { event.preventDefault(); setTab(key); } }, t(label) + ' ' + counts[key]))),
      error && !modal && h('p', { className: 'bf-alert', role: 'alert' }, clean(error)),
      tab === 'pages' && h(Fragment, null,
        el('div', 'bf-row',
          input(query, setQuery, { type: 'search', className: 'bf-wiki-search', 'aria-label': t('搜索知识页'),
            placeholder: t('搜索页面和内容') }),
          h('label', { className: 'bf-row bf-med bf-muted' }, t('按步骤看'),
            select(step, setStep, [option('', t('全部步骤')), ...stats.filter(s => s.count)
              .map(s => option(s.id, t('{step}（{count} 页）', { step: t(s.title), count: s.count })))]))),
        el('div', 'bf-lib-columns',
          el('main', 'bf-wiki-main', !pages.length && el('p', 'bf-muted bf-med', t('没有匹配的知识页')),
            filteredGroups.filter(group => group.rows.length).map(({ category, rows }) =>
              h(Fragment, { key: category },
                el('div', 'bf-wiki-group', el('h3', 'bf-h3', t(category)),
                  el('span', 'bf-small bf-muted', t('{count} 页', { count: rows.length }))),
                el('div', 'bf-card bf-scroll',
                  h('table', { className: 'bf-table bf-wiki-table' },
                    head(['页面', '哪些步骤会用', '最近修改'].map(label => t(label)), [26, 40, 34]),
                    h('tbody', null, rows.map(p => {
                      const change = changesOf(p).at(-1);
                      return h('tr', { key: p.path, 'data-selected': page?.path === p.path || undefined },
                        h('th', { scope: 'row' }, link(clean(p.title), () => { setSelected(p.path); setEditor(null); },
                          { className: 'bf-lib-ink', 'aria-current': page?.path === p.path ? 'true' : undefined })),
                        h('td', null, el('div', 'bf-wiki-tags', stepTags(t, p.steps, data.steps))),
                        h('td', { className: 'bf-muted bf-small' }, change ? [change.date, change.message].filter(Boolean).join(' · ') : '—'));
                    }))))))),
          unpublished && el('aside', 'bf-card bf-wiki-detail', pathLabel(initialPath) + ' 尚未发布。'),
          page && h(WikiDetail, { key: page.path, t, page, steps: data.steps, projects, navigate, openProjectOriginal, busy,
            editing: editor === page.path, setEditing: value => setEditor(value ? page.path : null), submit })),
        el('section', 'bf-card bf-wiki-rules', h('b', null, t('知识库的规矩')),
          notes.map(note => h('span', { key: note }, t(note))))),
      tab === 'pending' && h(PendingReview, reviewProps),
      tab === 'logs' && h(WikiLogs, { t, data, choose })),
    modal?.operation === 'new' && h(NewWikiDialog, { t, data, close: () => setModal(null), submit, busy, error: clean(error) }),
    modal?.operation === 'reject' && h(ReviewDialog, { t, item: modal.item, close: () => setModal(null), busy, error: clean(error),
      submit: reason => mutate('reject', { id: modal.item.id, reason }, () => { setModal(null); setPending(null); }) }));
}
