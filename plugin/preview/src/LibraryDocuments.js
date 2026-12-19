import { LicenseQueue } from './ProfilePage.jsx';
import { Identity } from './SubjectControls.jsx';
import { localMinute } from './ScanOverlay.jsx';
import { ReviewEditor, IntakeActions, FileDownload, searchable } from './LibraryReview.jsx';
import { createElement as h, Fragment, useState } from 'react';
import { btn, clean, el, head, input, link, option, pill, scanAccept,
  select, Thumbnail } from './LibraryUI.js';

const documentAsset = row => ({ kind: row.kind, file: row.file, version: row.version });
const kb = value => new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 }).format(value / 1024) + ' KB';

export function DocumentsPage(props) {
  const { t, data, choose, preview, open, run, api, reload, busy } = props;
  const [type, setType] = useState('');
  const [review,setReview] = useState(null);
  const [query,setQuery] = useState('');
  const rows = [...data.qualifications,...data.finance,...data.licenseDrafts];
  const current = rows.find(row=>review && row.file===review.file && row.kind===review.kind);
  if (current?.recognition) return h(ReviewEditor,{...props,kind:current.kind,rec:current.recognition,citation:review.citation,close:()=>setReview(null)});
  const match = row => [row.title,searchable(row.recognition)].join(' ').toLowerCase().includes(query.trim().toLowerCase());
  const qualifications = data.qualifications.filter(row => (!type || row.type === type) && match(row));
  const reports = data.finance.filter(match);
  const today = localMinute().slice(0, 10);
  const actions = row => row.obsolete ? pill(row.status,'bf-pill-amber') : h(Fragment,null,
    h(Identity,{rec:row.recognition,profile:props.profile}), props.move(row.kind,row),
    h(IntakeActions,{kind:row.kind,file:row.file,rec:row.recognition,
    review:()=>setReview(row),api,run,reload,busy}));
  const download = row => h(FileDownload,{asset:documentAsset(row),title:row.file});
  const upload = (kind, row) => choose(scanAccept, file => {
    open({ kind: 'document', file, category: kind, row });
  });
  const sampleCount = data.qualifications.filter(row => row.sample).length;
  return h(Fragment, null,
    props.route.tab === 'docs' && h('section', { id: 'bf-lib-docs', className: 'bf-stack' },
      el('div', 'bf-row', el('h2', 'bf-h2 bf-grow', t('资质证件') + ' · ' + data.qualifications.length),
        input(query,setQuery,{type:'search',placeholder:'搜索资料和字段','aria-label':'搜索资料和字段'}),
        select(type, setType, [option('', t('全部类型')), ...Array.from(new Set(data.qualifications.map(row=>row.type)), key => option(key))], { 'aria-label': t('按类型筛选') }),
        btn(t('＋ 上传证件'), () => upload('资质'), { primary: true, disabled: busy })),
      h(LicenseQueue,{...props,review:(row,citation)=>setReview({...row,citation})}),
      sampleCount > 0 && el('div', 'bf-notice', t(sampleCount === data.qualifications.length ? 'libSampleAll' : 'libSampleSome',
        { count: sampleCount })),
      !qualifications.length && el('p', 'bf-empty', data.qualifications.length ? '没有匹配的资质证件。' : '还没有资质证件。'),
      el('div', 'bf-lib-qual-grid', qualifications.map(row => h('div', { key: row.file, className: 'bf-card bf-stack bf-lib-qual-card' },
        h(Thumbnail, { t, asset: documentAsset(row), title: clean(row.title), preview }),
        el('div', 'bf-med bf-weight', clean(row.title)),
        el('div', 'bf-row', pill(row.type), row.sample && pill(t('测试样例'), 'bf-pill-amber')),
        actions(row),
        row.expires && el('div', row.due ? 'bf-pill ' + (row.expires < today ? 'bf-pill-red' : 'bf-pill-amber')
          : 'bf-small bf-muted', t('libExpires',{date:row.expires})),
        el('div','bf-row',download(row),link(t('替换'),()=>upload('资质',row))))),
      btn(t('＋ 上传证件'), () => upload('资质'), { className: 'bf-lib-doc-add', disabled: busy })),
      el('div', 'bf-small bf-muted', t('查询截图有时效，招标常要求近期查询；上传时记下查询日期。'))),
    props.route.tab === 'finance' && h('section', { id: 'bf-lib-finance', className: 'bf-stack' },
      el('div', 'bf-row', el('h2', 'bf-h2 bf-grow', t('财务报表') + ' · ' + data.finance.length),
        input(query,setQuery,{type:'search',placeholder:'搜索资料和字段','aria-label':'搜索资料和字段'}),
        btn(t('＋ 上传某一年'), () => upload('财务'), { primary: true, disabled: busy })),
      el('div', 'bf-card bf-table-card bf-scroll', h('table', { className: 'bf-table bf-lib-fin-table' },
        head([t('年度'), t('文件'), t('类型'), t('操作')], [14, 40, 20, 26]),
        h('tbody', null, reports.map(row => h('tr', { key: row.file },
          h('th', { scope: 'row' }, row.year),
          h('td', null, clean(row.file), ' ', el('span', 'bf-table-detail', kb(row.bytes))),
          h('td', null, el('div', 'bf-row', row.sample && pill(t('测试样例'), 'bf-pill-amber'),
            row.audit && pill(t('审计报告'), 'bf-pill-green'))),
          h('td', null, el('div', 'bf-row', link(t('预览'), () => preview(documentAsset(row), row.title)),
            link(t('替换'), () => upload('财务', row)),
            download(row),actions(row))))))),
        !reports.length && el('p', 'bf-side-card bf-empty', data.finance.length ? '没有匹配的财务报表。' : '还没有财务报表。')),
      el('div','bf-small bf-muted','请核对年度、是否审计报告和持有单位。只有已确认的报表可供项目使用。')));
}
