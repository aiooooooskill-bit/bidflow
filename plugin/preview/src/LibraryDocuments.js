import { LicenseQueue } from './ProfilePage.jsx';
import { localMinute } from './ScanOverlay.jsx';
import { ReviewEditor, IntakeActions, FileDownload, Reader, searchable, statusPill } from './LibraryReview.jsx';
import { createElement as h, Fragment, useState } from 'react';
import { btn, el, head, input, link, option, pill, scanAccept,
  select, Thumbnail } from './LibraryUI.js';

const documentAsset = row => ({ kind: row.kind, file: row.file, version: row.version });
const kb = value => new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 }).format(value / 1024) + ' KB';

const confirmed = row => row.recognition?.status.startsWith('已确认');
const value = (row, key) => confirmed(row) && row.recognition.anchors.find(a=>a.name===key)?.value;
const count = row => row.recognition?.files?.reduce((sum,file)=>sum+file.count,0);
const size = row => kb(row.bytes) + (count(row) ? ' · '+count(row)+' 页' : '');

function dateLine(row) {
  if (!confirmed(row)) return null;
  let label = '有效期至', date = row.expires;
  if (row.type === '信用查询截图') {
    label = '查询日期';
    date = row.queried;
  } else if (row.type === '营业执照') {
    label = '营业期限至';
    date = row.termEnd;
  }
  if (!date) return null;
  const tone = row.due && label !== '查询日期' ? 'bf-pill '+(date < localMinute().slice(0,10) ? 'bf-pill-red':'bf-pill-amber') : 'bf-small bf-muted';
  return el('div',tone,label+' '+date);
}

function FinanceDetail({ row, go, controls, reader, move, t }) {
  const [page,turn] = useState(1);
  const rec = row.recognition;
  const table = (title,fields) => h('section',null,el('h3','',title),
    el('div','bf-card bf-table-card',h('table',{className:'bf-table'},
      head(['字段','核准值'],[38,62]),h('tbody',null,fields.map(a=>h('tr',{key:a.name},
        h('th',{scope:'row'},a.name),h('td',null,a.value || '未填'))))),
      !fields.length && el('div','bf-side-card bf-empty','未列出其他属性。')));
  return el('section','bf-stack bf-lib-review',
    el('div','bf-row',link('‹ 返回列表',()=>go('finance')),
      el('h2','bf-h2 bf-grow',row.year ? row.year+' 年度' : row.file),
      confirmed(row) && row.type, controls(row), move(row.kind,row)),
    el('div','bf-lib-review-grid',
      el('div','bf-stack',
        confirmed(row) ? h(Fragment,null,table('固定字段',rec.anchors),table('关键属性',rec.extra))
          : el('p','bf-muted','核对确认后显示固定字段和关键属性。'),
        el('div','bf-small bf-muted',row.file+' · '+size(row))),
      rec && h(Reader,{t,reader,kind:'财务',rec,page,turn})));
}

export function DocumentsPage(props) {
  const { t, data, choose, preview, open, run, api, reload, busy, go, route } = props;
  const [type, setType] = useState('');
  const [review,setReview] = useState(null);
  const [query,setQuery] = useState('');
  const rows = [...data.qualifications,...data.finance,...data.licenseDrafts];
  const current = rows.find(row=>review && row.file===review.file && row.kind===review.kind);
  if (current?.recognition) return h(ReviewEditor,{...props,kind:current.kind,rec:current.recognition,close:()=>setReview(null)});
  const match = row => [row.title,confirmed(row) ? searchable(row.recognition) : ''].join(' ').toLowerCase().includes(query.trim().toLowerCase());
  const qualifications = data.qualifications.filter(row => (!type || row.type === type) && match(row));
  const reports = data.finance.filter(match);
  const upload = (kind,row) => choose(scanAccept,file => open({kind:'document',file,category:kind,row}));
  const status = row => row.obsolete ? pill(row.status,'bf-pill-amber') : statusPill(row.recognition?.status,row.recognition?.files);
  const controls = (row,list=false) => h(Fragment,null,
    list ? link('查看详情 ›',()=>go('finance',{record:row.file})) :
      !row.obsolete && h(IntakeActions,{kind:row.kind,file:row.file,rec:row.recognition,
        hideStatus:row.kind==='资质',review:()=>setReview(row),api,run,reload,busy}),
    link(t('替换'),()=>upload(row.kind,row),{disabled:busy}),
    h(FileDownload,{asset:documentAsset(row),title:row.file}),
    link('删除…',()=>props.removeDocument(row),{className:'bf-danger',disabled:busy}));
  const detail = route.tab==='finance' && data.finance.find(row=>row.file===route.record);
  if (detail) return h(FinanceDetail,{...props,key:detail.file,row:detail,controls});
  const sampleCount = data.qualifications.filter(row => row.sample).length;
  return h(Fragment, null,
    props.route.tab === 'docs' && h('section', { id: 'bf-lib-docs', className: 'bf-stack' },
      el('div', 'bf-row', el('h2', 'bf-h2 bf-grow', t('资质证件') + ' · ' + data.qualifications.length),
        input(query,setQuery,{type:'search',placeholder:'搜索资料和字段','aria-label':'搜索资料和字段'}),
        select(type, setType, [option('', t('全部类型')), ...Array.from(new Set(data.qualifications.map(row=>row.type).filter(Boolean)), key => option(key))], { 'aria-label': t('按类型筛选') }),
        btn(t('＋ 上传证件'), () => upload('资质'), { primary: true, disabled: busy })),
      h(LicenseQueue,{...props,review:setReview}),
      sampleCount > 0 && el('div', 'bf-notice', t(sampleCount === data.qualifications.length ? 'libSampleAll' : 'libSampleSome',
        { count: sampleCount })),
      !qualifications.length && el('p', 'bf-empty', data.qualifications.length ? '没有匹配的资质证件。' : '还没有资质证件。'),
      el('div', 'bf-lib-qual-grid', qualifications.map(row => h('div', { key: row.file, className: 'bf-card bf-stack bf-lib-qual-card' },
        h(Thumbnail, { t, asset: documentAsset(row), title: row.title, preview }),
        el('div', 'bf-med bf-weight', row.title),
        row.type && el('div','bf-small bf-muted',row.type),
        el('div', 'bf-row',status(row),row.sample && pill(t('测试样例'), 'bf-pill-amber'),props.move(row.kind,row)),
        dateLine(row),
        el('div','bf-row bf-doc-actions',controls(row)))),
      btn(t('＋ 上传证件'), () => upload('资质'), { className: 'bf-lib-doc-add', disabled: busy })),
      el('div', 'bf-small bf-muted', t('查询截图有时效，招标常要求近期查询；上传时记下查询日期。'))),
    props.route.tab === 'finance' && h('section', { id: 'bf-lib-finance', className: 'bf-stack' },
      el('div', 'bf-row', el('h2', 'bf-h2 bf-grow', t('财务报表') + ' · ' + data.finance.length),
        input(query,setQuery,{type:'search',placeholder:'搜索资料和字段','aria-label':'搜索资料和字段'}),
        btn(t('＋ 上传某一年'), () => upload('财务'), { primary: true, disabled: busy })),
      el('div', 'bf-card bf-table-card bf-scroll', h('table', { className: 'bf-table bf-lib-fin-table' },
        head(['年度','文件','类型','持有单位','状态','操作'],[9,23,12,18,13,25]),
        h('tbody',null,reports.map(row=>{
          const view=()=>go('finance',{record:row.file});
          return h('tr',{key:row.file},
            h('th',{scope:'row'},link(confirmed(row) && row.year || '待核对',view)),
            h('td',null,link(row.file,view),el('div','bf-table-detail',size(row))),
            h('td',null,confirmed(row) ? row.type : '待核对',row.sample && pill(t('测试样例'),'bf-pill-amber')),
            h('td',null,value(row,'持有单位') || '待核对'),
            h('td',null,status(row)),
            h('td',null,el('div','bf-row',controls(row,true))));
        }))),
        !reports.length && el('p', 'bf-side-card bf-empty', data.finance.length ? '没有匹配的财务报表。' : '还没有财务报表。')),
      el('div','bf-small bf-muted','请核对年度、是否审计报告和持有单位。只有已确认的报表可供项目使用。')));
}
