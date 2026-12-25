import { MoreMenu } from './MoreMenu.jsx';
import { InterpretOverview, ScoreSummary, ScoreDetails, UnitSearch, scoreView } from './InterpretViews.jsx';
import { GateBar, gateAt, gateList } from './GateBar.jsx';
import { CreationSummary, needsLotChoice, Duplicates, Lots, ProjectFiles, fileLocale, originLabel, moveSection } from './FilePages.jsx';
import { createElement as h, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { PreviewPanel } from './PreviewPanel.tsx';
import previewCss from './preview.css?inline';
import { connectPreview } from './remote.ts';
import { locateParagraph, locatePassage } from './pdf/locate.ts';
import { emptyTabs, openTab, selectTab, previewFormat, previewWidth, rememberWidth, resolvePreview } from './model.js';
import { SourceLocations, sourceChapterPath, sourceIndex, sourceLocations } from './SourceLocations.js';
import { OutlineDialog, OutlinePage, outlineLocale } from './OutlinePage.js';
import { ProjectSettings, ProjectFields, OrganizationDialog, PickPage, organizationLocale, pickCounts } from './OrganizationPages.js';
import { ReviewPage, AssemblePage, VolumesPage, moveChapter } from './DeliveryPages.jsx';
import { deliveryLocale } from './delivery-locale.js';
import { LibraryPage } from './LibraryPages.js';
import { uploadEach } from './PeopleIntake.jsx';
import { PickUpload } from './PickUpload.jsx';
import { libraryLocale } from './library-locale.js';
import { knowledgeLocale } from './knowledge-locale.js';
import { WikiPage } from './WikiPage.js';
import { GrowthPage, growthGroups } from './GrowthPage.js';
import { DocumentPage, FillPage, PersonDialog, personValues, fillSummary, paragraphLabel, tableRecordValues, tableRoleValues, statedRole, writtenLocale } from './WrittenPages.js';
import { Pagination, paginate, pageSizes } from './Pagination.js';

const panel = 'bidflow';
const zh = {
  ...fileLocale,
  ...outlineLocale,
  ...organizationLocale,
  ...libraryLocale,
  ...knowledgeLocale,
  ...writtenLocale,
  ...deliveryLocale,
  entry: 'bidflow', global: '全局', projects: '项目', library: '企业资料库', wiki: '方法论知识库', growth: '一同成长',
  globalSearch: '搜索项目、资料、知识页', create: '新建项目', placeholder: '此页面将在后续批次实现',
  progress: '进度', interpret: '解读', outline: '目录', bidder: '项目设置', pick: '资料',
  fill: '补填', review: '审查 · 可选', assemble: '终稿', document: '成品',
  files: '招标文件', projectFlow: '项目流程', flow: '端到端流程', archiveTab: '已归档',
  titleSource: '招标原文', titleInterpret: '确认解读', titleOutline: '确认目录',
  titlePick: '确认资料选用', titleFill: '补填待补信息', titleReview: '处理审查结论（可选）', titleAssemble: '确认终稿',
  titleVolumes: '分册与份数', replaceFiles: '更换招标文件…', download: '合册下载',
  deadline: '递交截止 {date}', deadlineConflict: '前后不一致', sourceFiles: '招标文件 {count} 份', current: '当前：{step}',
  originals: '原文 ▾', viewOriginal: '查看原文', filesAndLots: '文件与分包 ›',
  finalConfirmed: '⑥ 确认终稿 · 已确认', pause: '暂停', resume: '继续', stop: '停止', archive: '归档',
  chat: '打开总控会话 ↗', more: '更多', rerun: '从某一步重跑…', register: '登记投标结果…',
  registerTitle: '登记投标结果', resultDate: '结果公布日期', resultAmount: '中标金额（选填）',
  resultNotes: '备注（选填）', resultAmountHint: '万元/年', resultNotesHint: '如：综合排名第 1',
  resultHelp: '登记后计入总览“投标结果”统计，可随时修改。', save: '保存', cancel: '取消',
  won: '中标', lost: '未中标', not_submitted: '未递交', unregistered: '未登记',
  waitingForYou: '待你处理', viewDetails: '查看详情', hideDetails: '收起', noPending: '现在没有要你处理的关口。', waitingGate: '{number} 等你处理',
  autoRunning: '另有 {count} 个项目正在自动运行，不需要你操作。', otherPaused: '另有 {count} 个暂停：{names}',
  daysLeft: '还有 {days} 天', overdue: '已过截止',
  goInterpret: '去确认解读', goOutline: '去确认目录', goPick: '去确认资料选用',
  goFill: '去补填', goReview: '去审查', goAssemble: '去确认终稿',
  shortInterpret: '等你确认解读', shortOutline: '等你确认目录',
  shortPick: '等你确认资料选用', shortFill: '等你补填', shortReview: '等你处理审查', shortAssemble: '等你确认终稿',
  confirmed: '已确认', automatic: '自动通过', skipped: '已跳过',
  gateHelp1: '确认后流程进入目录编排。', gateHelp2: '确认目录后，流程继续分节和选用资料。',
  gateHelp3: '确认资料选用后开始分章写作。', gateHelp4: '补填完成后可以直接合册，或先做审查。',
  gateHelp5: '处理审查结论后，流程进入回写和复审。', gateHelp6: '确认终稿后可以登记投标结果。', holesSummary: '全文 {count} 处待补，分布在 {chapters} 章',
  holesShort: '全文 {count} 处待补', holesTop: '“{title}”{count} 处', leaveBlank: '留空并批注，继续',
  skipReview: '跳过审查，直接合册',
  confirmAndDownload: '确认终稿并下载', reviewOptional: '可选 · 审查',
  generateWord: '生成 Word', phaseRead: '解读', phaseOrganize: '组织',
  phaseWrite: '写作', phaseAssemble: '合册', inProgress: '进行中', completed: '已完成', done: '完成', notStarted: '未开始',
  waiting: '待领', pending: '排队中', issued: '进行中', leased: '进行中', gave_up: '已放弃', paused: '已暂停', failed: '出错', running: '运行中',
  finished: '已出终稿', stats: '投标统计', grain: '统计粒度', monthMode: '按月', yearMode: '按年', time: '时间',
  monthLabel: '{year} 年 {month} 月', monthShort: '{month}月', yearLabel: '{year} 年', allTime: '全部时间',
  bidProjects: '投标项目', createdPeriod: '{period}新建', phaseCount: '{phase} {count}', finalCountNote: '⑥ 确认后计入',
  bidResult: '投标结果', resultCounts: '中标 {won} · 未中 {lost} · 未登记 {unregistered}',
  resultUnsubmitted: '未递交 {count}', monthlyChart: '每月新建项目 · {year} 年', yearlyChart: '每年新建项目',
  chartHint: '点柱子筛选上方列表', chartFilter: '筛选：{period}新建', clearFilter: '清除',
  showChart: '展开图表 ▾', hideChart: '收起图表 ▴',
  statsLine: '本月新建 {month} · 进行中 {open} · 已出终稿 {done} · 中标 {won} / 未中 {lost} / 未登记 {unregistered}',
  chartCount: '{period} · {count} 个项目', allProjects: '全部项目', statusFilter: '项目状态', counted: '{text} {count}',
  projectSearch: '搜索项目', projectSearchHint: '搜索项目名称、采购人', archivePicked: '归档所选（{count}）',
  pickFirst: '先勾选项目', selectAll: '全选本页', selectRow: '选择 {project}', currentColumn: '当前',
  resultColumn: '结果', operation: '操作', start: '开始',
  projectCount: '共 {count} 个项目', perPage: '每页', rowsUnit: '条', pager: '翻页', previous: '上一页', next: '下一页',
  pageOf: '第 {page} / {pages} 页', jumpTo: '跳至', jumpPage: '跳转页码', pageUnit: '页',
  sampleCount: '训练样本 {count} 条', knowledgeCount: '方法论 {pages} 页 · 待审 {pending} 条', viewMore: '查看 ›',
  sourceSection: '1　招标文件', sourceReady: '已读取 · {segments} 段 · {chapters} 章', sourceChoose: '选择招标文件',
  sourceEmpty: '拖入全部招标文件和需求附件，或点击选择。', pdfPending: 'PDF 解析开发中，请先用 .docx',
  sourceChecking: '正在读取招标文件…', changeFile: '更换', supplemental: '补充文件',
  sourceFormats: '支持 .doc、.docx、.xls、.xlsx，每份不超过 50 MB。',
  shortName: '项目简称', bidderSection: '2　投标设置',
  gatesSection: '3　在哪些关口停下等你', gatesNote: '④ 补填和 ⑥ 终稿必须停。⑤ 审查默认跳过，补填后可选择审查。勾选表示到达时停下确认。',
  openAfterStart: '开始后打开总控会话', createAndStart: '创建并开始', afterStart: '开始后会怎样',
  startNote1: '引擎解析文件，AI 逐段标注、整理项目概况和台账。',
  startNote2: '停下等你确认解读。首页“待你处理”会出现这一项。',
  startNote3: '之后按勾选的关口停下。④ 补填后可选审查，⑥ 确认终稿。',
  startNote4: 'AI 在做什么，随时可以在总控会话里看；中途可以暂停，或从某一步重跑。',
  viewFlow: '查看完整流程 ›', noBidder: '公司档案中暂无投标主体。', readError: '读取失败', empty: '暂无项目。',
  fileLimit: '请选择 Word 或 Excel 文件，每份大小不超过 50 MB。', nameInvalid: '项目简称必须是单个有效的目录名，且不能以点开头。',
  taskTitle: '{step} · 子任务', taskComplete: '完成 {done} / {total}', retryTasks: '重试失败的子任务',
  rerunStep: '从这一步重跑…', chapter: '章节', taskName: '名称', status: '状态', seconds: '耗时', holes: '待补',
  timeCost: '{value} 秒', holesCount: '{count} 处', holesFields: '{count} 处 · {fields} 个字段',
  taskFolded: '另有 {names} 已完成，已折叠', noTasks: '本步骤暂无子任务。',
  progressFlow: '流程', progressGate: '等你处理', progressWait: '待进行', progressSkip: '跳过', skippedRound: '本轮已跳过',
  progressLedger: '台账 {count} 条', progressViews: '{count} 份解读', progressOutline: '{volumes} 卷 {chapters} 章',
  progressSections: '正文 {count} 节', progressGroups: '审查结论 {count} 组',
  progressDone: '终稿已确认', progressResult: '结果公布后登记中标与否，计入统计。',
  progressRunning: '流程正在运行', nextGate: '{step}，到下一个关口会停下来叫你。', progressError: '流程出错',
  progressBidder: '投标人', progressSubject: '投标主体', progressDate: '投标日期', selfSign: '法定代表人亲自签署', modifyBidder: '修改…',
  stoppedAtGate: '已停下，等你处理', runNote: '流程自动运行，到关口才停。AI 在做什么，可以', inChat: '在对话里看',
  runDetails: '运行详情', stepError: '{step}失败', autoRetries: '已自动重试 {count} 次',
  failureMissing: '有 {count} 项未通过核对。', failureReason: '原因：{reason}', failureUnknown: '未记录具体原因。',
  filesHeading: '文件', sourceMeta: '{count} 段', sourceLabeled: '{count} 段 · 已标注',
  supplementalCount: '补充文件 · {count} 份', supplementalTypes: '澄清、答疑、更正公告', view: '查看',
  interpretationOutputs: '解读产出', outputCount: '{count} 份 · 废标、资格、评分…',
  draft: '响应文件草稿', finalDocument: '响应文件（终稿）', draftCount: '{chapters} 章 · {count} 处待补', fileAbsent: '—',
  thisRun: '本次运行', runStart: '开始', lastActivity: '最近活动', tasks: '子任务', eventCount: '{tasks} 个 · {count} 个事件',
  projectSamples: '本项目训练样本', sampleUnit: '{count} 条',
  archiveSingle: '归档“{project}”？', archiveMany: '归档所选的 {count} 个项目？', archiveAfter: '归档后：',
  archiveNote1: '· 从进行中列表移走，不计入“进行中”统计，仍计入“投标项目”总数',
  archiveNote2: '· 招标文件、已生成的内容、总控会话都保留', archiveNote3: '· 已有的训练样本保留',
  archiveNote4: '· 在“已归档”里可以随时恢复', stopWithArchive: '同时停止它正在运行的流程',
  rerunTitle: '从某一步重跑', chooseStep: '选择步骤', rerunHelp: '这一步及其下游的旧产出将移入历史记录。', rerunApply: '重跑',
  loading: '正在读取…', connectionError: '无法连接项目服务。', requestError: '请求失败（HTTP {status}）。',
  timeout: '请求超时，请重试。', sessionTitle: 'bidflow · {project}', sessionUnavailable: '暂时无法读取会话列表。',
  sessionConflict: '项目会话记录已变化，请重新打开。', noWord: '暂无招标文件。',
  pvTitle: '文件预览', pvResize: '调整预览宽度', pvRefresh: '刷新',
  pvOpen: '用系统应用打开', pvClose: '关闭预览', pvConverting: '正在转换…', pvLoading: '正在加载预览…',
  pvLocated: '已定位到第 {page} 页，原文已高亮',
  pvLocatedNamed: '已定位到{label}（第 {page} 页），原文已高亮', pvNotLocated: '未能定位到所选原文',
  pvConvertFailed: '转换失败。', pvReadFailed: '无法读取预览。', pvOpenFailed: '无法用系统应用打开文件。',
  pvUnavailable: '文件预览服务暂不可用。', pvChanged: '文件已变化，请刷新预览。',
  pvBusy: '正在处理其他预览，请稍后重试。', pvTooLarge: '文件超过预览大小限制。',
  pvUnsupported: '此文件格式暂不支持预览。',
  correctLabel: '修正标注', assignUnit: '改写进哪章…', assignLocked: '② 确认目录后可用',
  alreadyAudit: '交给逐条审查核对，不写进文件',
  factView: '项目概况', rejectView: '废标条款', qualifyView: '资格要求', scoreView: '评分标准',
  deliveryView: '递交要求', businessView: '商务技术要求', formatView: '格式要求',
  consequenceView: '履约后果', clarifyView: '待澄清清单', fact: '事实', reject: '废标', qualify: '资格', score: '评分',
  delivery: '递交', business: '商务技术', format: '格式', consequence: '履约后果', clarify: '待澄清',
  noLabel: '无', otherLabel: '其他', unansweredLabel: '未答',
  interpretationDone: '自动解读完成：台账 {ledger} 条，{total} 份解读。废标、资格、评分是重点；已看过 {checked} / {total} 份。',
  redoOne: '退回重做某一份…', confirmInterpret: '确认解读，继续', reviewed: '✓ 已看',
  entriesCount: '{count} 条', markReviewed: '标为已看', undoReviewed: '撤销', markdownPreview: '在侧栏看 Markdown',
  fieldsWithSources: '{count} 个字段 · 每个都带原文依据', entriesWithSources: '{count} 条 · 每条都带原文依据',
  fieldsEdit: '修改字段', editingFields: '编辑中', fieldColumn: '字段', contentColumn: '内容', basisColumn: '原文依据',
  sourceLocation: '位置{number}', moreLocations: '等 {count} 处',
  entryNumber: '编号', entrySummary: '摘要', redoTitle: '退回重做',
  afterInterpretationHint: '流程自动编排目录骨架、把台账条目归到各章，然后停在 ② 等你确认目录。',
  noInterpretation: '解读产出还未生成。', noEntries: '暂无条目。',
  manualLedger: '手工新增的台账条目', handleColumn: '处理',
  manualUndo: '撤销新增', manualConfirm: '确认撤销', manualImpact: '撤销 {no} 会移除该条及其归章。',
  manualRerun: '“{step}”及后续步骤的旧产出将移入历史记录。撤销后点“继续”重跑。',
  manualNoRerun: '无需重跑。', manualPause: '请先暂停运行再撤销。',
  redoDialog: '退回重做某一份', redoScope: '只重做选中的这一份，其余解读保留。',
  redoWhich: '重做哪一份', redoOpinion: '哪里不对（会作为 AI 重做时的意见，并进入方法论待审）',
  redoRunning: '正在重做：{name}', redoIncomplete: '{name}重做未完成，请重试。', redoResume: '继续重做',
  labelDialog: '{chapter}的标注', labelNote: '为什么这样改', assignDialog: '把这一段写进哪一章',
  assignHelp: '也可以选“交给逐条审查核对，不写进文件”。', confirm: '确定',
  factName: '项目名称', factCode: '项目编号', factBuyer: '采购人', factMethod: '采购方式', factPrice: '最高限价',
  factLots: '包划分', factDeadline: '递交截止', factDelivery: '递交方式', factDeposit: '投标保证金', factPerformanceDeposit: '履约保证金',
  factValidity: '有效期', factService: '服务期', factComposition: '响应文件组成', factVolumes: '分册要求',
  factContact: '联系人', factOpening: '开标或磋商时间', factAgency: '采购代理机构',
};

const colors = Object.freeze({
  bg: '#F5F6F7', card: '#FFFFFF', text: '#0F1115', muted: '#61666B', secondary: '#3D4247',
  link: '#2F63D6', blue: '#E4EDFD', amber: '#FEF5E7', warning: '#9A5B12', dot: '#C27215',
  green: '#15803D', lightGreen: '#E6FAED', progress: '#22A35A', progressActive: '#F59E0B',
  progressEmpty: '#E1E5EE', header: '#F9FAFB', segment: '#EBEEF2', quiet: '#F1F3F5',
  disabled: '#8A9099', dashed: '#A0A6AD',
  active: 'rgba(38,49,72,0.1)', faint: 'rgba(0,0,0,0.08)', rule: 'rgba(0,0,0,0.1)',
  ring: 'rgba(0,0,0,0.12)', button: 'rgba(0,0,0,0.16)', input: 'rgba(0,0,0,0.2)',
  warm: 'rgba(221,134,41,0.35)', warmStrong: 'rgba(221,134,41,0.6)', mask: 'rgba(15,17,21,0.32)',
  red: '#B91C1C', lightRed: '#FDECEC', purple: '#6D28D9', sourceSelected: '#EEF3FD',
  amberText: '#5C3A0E',
  orgBlue: '#F6F8FB', orgGreen: '#F3FBF6',
  libraryPicture: '#EEF1F5', libraryInk: '#1A1A18',
  'written-prefill-ring': 'rgba(21,128,61,0.35)',
  'written-fold': '#F6F7F9',
  'written-sentence-selection': 'rgba(47,99,214,0.08)', 'written-issue-ring': 'rgba(0,0,0,0.25)',
});

const reviewSteps = ['review', 'group', 'rewrite', 'rereview'];
const phases = [
  ['phaseRead', ['parse', 'map', 'label', 'facts', 'ledger', 'focus', 'views']],
  ['phaseOrganize', ['outline', 'assign', 'sections', 'pick']],
  ['phaseWrite', ['write', 'check', 'holes']],
  ['phaseAssemble', [...reviewSteps, 'assemble']],
];
const phaseOrder = ['phaseWrite', 'phaseOrganize', 'phaseRead', 'phaseAssemble'];
const pdfFileName = /\.pdf$/iu;
const storageKey = 'bidflow.overview.v2';
const tabs = [['open', 'inProgress'], ['done', 'completed'], ['archived', 'archiveTab']];
const resultKinds = ['won', 'lost', 'not_submitted'];
const groupFor = p => p.meta?.archived ? 'archived' : p.done ? 'done' : 'open';
const shortName = p => p.meta?.short_name || p.name;
const pad = n => String(n).padStart(2, '0');
const monthKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1);
const creationKey = p => p.meta?.created_at != null ? monthKey(new Date(p.meta.created_at * 1000)) : '';
const countHoles = holes => (holes ?? []).reduce((sum, row) => sum + row.count, 0);

function formatTime(value, full = false) {
  if (value == null) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const day = pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  return full ? date.getFullYear() + '-' + day : day + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}

function filtersFrom(storage, now = new Date()) {
  const defaults = { tab: 'open', mode: 'month', month: monthKey(now), year: String(now.getFullYear()),
    chart: '', query: '', size: 10, page: 1 };
  let value;
  try { value = JSON.parse(storage?.getItem(storageKey)); } catch {}
  if (!value || typeof value !== 'object') return defaults;
  return {
    tab: tabs.some(([key]) => key === value.tab) ? value.tab : defaults.tab,
    mode: value.mode === 'year' ? 'year' : 'month',
    month: typeof value.month === 'string' && /^(?:\d{4}-(?:0[1-9]|1[0-2])|all)$/u.test(value.month) ? value.month : defaults.month,
    year: typeof value.year === 'string' && /^(?:\d{4}|all)$/u.test(value.year) ? value.year : defaults.year,
    chart: typeof value.chart === 'string' && /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/u.test(value.chart) ? value.chart : '',
    query: typeof value.query === 'string' ? value.query : '',
    size: pageSizes.includes(value.size) ? value.size : defaults.size,
    page: Number.isSafeInteger(value.page) && value.page > 0 ? value.page : defaults.page,
  };
}

function rememberFilters(storage, value) {
  try { storage?.setItem(storageKey, JSON.stringify(value)); } catch {}
}

function phaseFor(p) {
  if (p.done) return 'phaseAssemble';
  const current = gateAt(p.gate)?.[2] || currentStep(p)?.name;
  return phases.find(([, ids]) => ids.includes(current))?.[0] ?? 'phaseRead';
}

function projectState(p) {
  if (p.done) return 'finished';
  if (p.gate) return gateAt(p.gate)[5];
  if (p.runState === 'running') return 'running';
  if (p.error || p.runState === 'error') return 'failed';
  if (p.completed > 1 || p.activeSteps?.length || p.runState === 'stopped') return 'paused';
  return 'notStarted';
}

function statistics(projects, filters, now = new Date()) {
  const keys = projects.map(creationKey).filter(Boolean);
  const currentMonth = monthKey(now);
  const months = [...new Set([currentMonth, ...keys, ...(filters.month === 'all' ? [] : [filters.month])])].sort().reverse();
  const years = [...new Set([...months.map(m => m.slice(0, 4)), ...(filters.year === 'all' ? [] : [filters.year])])].sort().reverse();
  const period = filters[filters.mode];
  const within = (p, period) => period === 'all' || creationKey(p).startsWith(period);
  const cohort = projects.filter(p => within(p, period));
  const counts = { open: 0, done: 0, archived: 0 };
  const stages = Object.fromEntries(phaseOrder.map(phase => [phase, 0]));
  const results = { won: 0, lost: 0, not_submitted: 0, unregistered: 0 };
  // 摘要跟随全局页签，结果只统计已完成项目。展开的指标沿用所选时间段的口径。
  const summary = { ...results, month: keys.filter(key => key === currentMonth).length };
  for (const p of projects) {
    const tab = groupFor(p);
    counts[tab]++;
    if (tab === 'done') summary[p.meta?.result?.kind ?? 'unregistered']++;
  }
  for (const p of cohort) {
    if (groupFor(p) === 'open') stages[phaseFor(p)]++;
    results[p.meta?.result?.kind ?? 'unregistered']++;
  }
  const year = filters.month === 'all' ? String(now.getFullYear()) : filters.month.slice(0, 4);
  const chartKeys = filters.mode === 'year' ? [...years].reverse() : Array.from({ length: 12 }, (_, i) => year + '-' + pad(i + 1));
  const chart = chartKeys.map(key => ({ key, count: projects.filter(p => within(p, key)).length }));
  const query = filters.query.trim().toLocaleLowerCase();
  const rows = projects.filter(p => groupFor(p) === filters.tab && within(p, filters.chart || period)
    && [p.name, shortName(p), p.fields?.title, p.fields?.buyer, p.fields?.code]
      .some(s => s?.toLocaleLowerCase().includes(query)))
    .sort((a, b) => (b.meta?.created_at ?? 0) - (a.meta?.created_at ?? 0) || a.name.localeCompare(b.name, 'zh-CN'));
  return { months, years, period, year, chart, counts, stages, results, summary: { ...counts, ...summary }, projects: cohort.length,
    final: cohort.filter(p => p.done).length, inProgress: cohort.filter(p => groupFor(p) === 'open').length, rows };
}

const css = `
  .bf {
    ${Object.entries(colors).map(([key, value]) => '--bf-' + key + ':' + value).join(';')};
    position:relative; box-sizing:border-box; height:100%; overflow:hidden; display:flex; flex-direction:column; color-scheme:light;
    font:14px -apple-system,'PingFang SC','Microsoft YaHei',system-ui,sans-serif;
    background:var(--bf-bg); color:var(--bf-text); accent-color:var(--bf-text);
  }
  .bf-scroll-root { flex:1; min-width:0; min-height:0; overflow:auto; container:bf-project / inline-size }
  .bf-preview-top { padding:8px 32px 0 }
  .bf-preview-top .bf-appbar { max-width:1200px; margin:0 auto }
  .bf-preview-open .bf-project-mainline { padding:8px 10px; border-radius:10px; background:var(--bf-card);
    box-shadow:inset 0 0 0 .5px var(--bf-ring) }
  .bf :is(h1,h2,h3,p) { margin:0 }
  .bf a { color:var(--bf-link); text-decoration:none }
  .bf a:hover { text-decoration:underline }
  .bf :is(button,input,select,textarea) { font:inherit; color:inherit }
  .bf :is(input,select,textarea) { box-sizing:border-box }
  .bf :is(button,a,input,select,textarea):focus-visible { outline:2px solid var(--bf-link); outline-offset:2px }
  .bf button { cursor:pointer }
  .bf button:disabled { cursor:default; color:var(--bf-disabled) }
  .bf .bf-shell { box-sizing:border-box; min-height:100%; padding:8px 32px 48px }
  .bf .bf-shell-project { padding-top:0 }
  .bf-preview-open .bf-shell-project { padding-top:10px }
  .bf .bf-frame { max-width:1200px; margin:0 auto; display:flex; flex-direction:column; gap:26px }
  .bf-shell-new .bf-frame { max-width:1000px; gap:16px }
  .bf-row { display:flex; flex-wrap:wrap; align-items:center; gap:10px }
  .bf-stack { display:flex; flex-direction:column; gap:12px }
  .bf-grow { flex:1 }
  .bf .bf-h1 { font-size:22px; line-height:30px; font-weight:600 }
  .bf .bf-h2 { font-size:16px; line-height:1.6; font-weight:600 }
  .bf .bf-h3 { font-size:14px; font-weight:600 }
  .bf-muted { color:var(--bf-muted) }
  .bf-secondary { color:var(--bf-secondary) }
  .bf-green { color:var(--bf-green) }
  .bf-warn { color:var(--bf-warning) }
  .bf-small { font-size:12px }
  .bf-smallest { font-size:11px }
  .bf-med { font-size:13px }
  .bf-weight { font-weight:600 }
  .bf-card,.bf-soft,.bf-warm { border-radius:12px; background:var(--bf-card); box-shadow:0 0 0 .5px var(--bf-button) }
  .bf-soft { background:var(--bf-header) }
  .bf-warm { background:var(--bf-amber); box-shadow:0 0 0 1px var(--bf-warm) }
  .bf-notice { padding:10px 14px; border-radius:10px; background:var(--bf-amber);
    color:var(--bf-warning); font-size:13px; line-height:1.6; overflow-wrap:anywhere }
  .bf-empty { font-size:13px; line-height:1.6; color:var(--bf-muted) }
  .bf .bf-appbar { box-sizing:border-box; width:100%; display:flex; flex-wrap:wrap; align-items:center; gap:8px 16px;
    padding:12px 0; border-bottom:.5px solid var(--bf-ring); background:var(--bf-bg) }
  .bf .bf-brand { display:inline-flex; align-items:center; gap:8px; font-size:16px; font-weight:700; color:var(--bf-text) }
  .bf-brand span { width:22px; height:22px; border-radius:6px; background:var(--bf-text); color:var(--bf-card);
    display:grid; place-items:center; font-size:12px }
  .bf-appbar nav { display:flex; flex-wrap:wrap; gap:2px; flex:1 1 420px }
  .bf .bf-appbar nav a { display:inline-flex; align-items:center; height:32px; padding:0 12px; border-radius:8px;
    font-size:14px; color:var(--bf-secondary); text-decoration:none }
  .bf .bf-tab-on { background:var(--bf-active); color:var(--bf-text) !important; font-weight:600 }
  .bf .bf-appbar .bf-tab-on { font-weight:500 }
  .bf .bf-button { box-sizing:border-box; display:inline-flex; align-items:center; justify-content:center; gap:6px;
    border:0; border-radius:8px; height:34px; padding:0 14px; background:var(--bf-card);
    box-shadow:0 0 0 .5px var(--bf-button); font-size:13px; color:var(--bf-text); text-decoration:none; white-space:nowrap }
  .bf .bf-primary { background:var(--bf-text); color:var(--bf-card); box-shadow:none }
  .bf .bf-quiet { color:var(--bf-secondary); background:transparent; box-shadow:none }
  .bf .bf-compact { height:28px; padding:0 10px; border-radius:7px; font-size:12px }
  .bf :is(.bf-menu button,.bf-button,.bf-link).bf-danger:enabled { color:var(--bf-red) }
  .bf .bf-button.bf-primary:hover:not(:disabled) { opacity:.88; text-decoration:none }
  .bf :where(.bf-button:not(.bf-primary)):hover:enabled { background:var(--bf-quiet); text-decoration:none }
  .bf .bf-button:disabled { color:var(--bf-disabled) }
  .bf .bf-button.bf-primary:disabled { background:var(--bf-segment) }
  .bf .bf-input { height:34px; padding:0 10px; border:0; border-radius:8px;
    box-shadow:0 0 0 .5px var(--bf-input); font-size:13px; background:var(--bf-card); color:var(--bf-text) }
  .bf .bf-search { width:220px; padding:0 12px }
  .bf .bf-input::placeholder { color:var(--bf-muted) }
  .bf-pill { display:inline-flex; align-items:center; gap:4px; width:fit-content; border-radius:999px; min-height:22px; padding:0 9px;
    background:var(--bf-active); color:var(--bf-secondary); font-size:12px; font-weight:400; white-space:nowrap }
  .bf-pill-amber { background:var(--bf-amber); color:var(--bf-warning) }
  .bf-pill-green { background:var(--bf-lightGreen); color:var(--bf-green) }
  .bf-pill-blue { background:var(--bf-blue); color:var(--bf-link) }
  .bf-pill-red { background:var(--bf-lightRed); color:var(--bf-red) }
  .bf .bf-segments { display:flex; padding:3px; border-radius:9px; background:var(--bf-segment) }
  .bf .bf-segments button { height:28px; padding:0 14px; border:0; border-radius:7px; background:transparent;
    color:var(--bf-secondary); font-size:13px }
  .bf .bf-segments button[aria-checked=true] { background:var(--bf-card); color:var(--bf-text); font-weight:600;
    box-shadow:0 1px 2px var(--bf-faint) }
  .bf :is(.bf-shell-home,.bf-shell-project,.bf-shell-new,.bf-shell-lots),
  .bf :is(.bf-shell-home,.bf-shell-project,.bf-shell-new,.bf-shell-lots,.bf-preview-top) .bf-appbar,
  .bf-preview-top { background:var(--bf-card); line-height:1.6 }
  .bf :is(.bf-shell-project,.bf-shell-lots) .bf-frame { gap:20px }
  .bf :is(.bf-shell-project,.bf-shell-new,.bf-shell-lots) { overflow-wrap:anywhere }
  .bf-home { gap:28px; line-height:1.6; overflow-wrap:anywhere }
  .bf-todo { padding:14px 18px }
  .bf-todo + .bf-todo { border-top:.5px solid var(--bf-warm) }
  .bf-todo-text { flex:1 1 260px; min-width:0 }
  .bf-todo-empty { padding:16px 18px }
  .bf .bf-todo .bf-primary { margin-left:auto }
  .bf-home-projects { gap:10px }
  .bf-home-stats { padding:14px 18px }
  .bf .bf-stats-toggle { color:var(--bf-link); border:0; background:transparent; font-size:13px; padding:4px 8px }
  .bf-home-stats .bf-stat { padding:12px 14px }
  .bf-home-stats .bf-stat b { font-size:24px; line-height:32px }
  .bf-stats { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px }
  .bf-stat { padding:14px 16px }
  .bf-stat b { display:block; font-size:28px; line-height:36px; font-weight:600 }
  .bf-chart { padding:16px 18px; gap:10px }
  .bf-chart-title { display:flex; justify-content:space-between; gap:8px; font-size:13px }
  .bf-chart-grid { display:grid; grid-template-columns:repeat(var(--bf-columns,12),minmax(0,1fr)); gap:6px }
  .bf-bars { align-items:end; height:120px; padding-top:8px }
  .bf .bf-bar { display:flex; flex-direction:column; align-items:center; justify-content:flex-end; min-height:30px; gap:4px; border:0; padding:0;
    background:transparent; color:var(--bf-text); font-size:12px; font-weight:600 }
  .bf-bar span:last-child { width:100%; max-width:28px; height:var(--bf-bar-height); border-radius:4px 4px 0 0; background:var(--bf-link); opacity:.75 }
  .bf-bar.bf-zero span:last-child { height:2px; border-radius:2px; background:var(--bf-progressEmpty) }
  .bf-bar:hover span:last-child,.bf-bar[aria-pressed=true] span:last-child { opacity:1; box-shadow:0 0 0 1px var(--bf-link) }
  .bf-chart-labels { font-size:11px; color:var(--bf-muted); text-align:center }
  .bf-chart-labels b { color:var(--bf-text); font-weight:600 }
  .bf-chips { display:flex; flex-wrap:wrap; gap:2px }
  .bf .bf-chips :is(a,button) { border:0; padding:4px 10px; border-radius:7px; font:inherit; font-size:13px;
    line-height:1.6; color:var(--bf-secondary); background:transparent; text-decoration:none }
  .bf .bf-chips :is(a,button):hover:not(:disabled),.bf-home .bf-stats-toggle:hover { background:var(--bf-quiet) }
  .bf .bf-chips :is(a,button):is([aria-current],[aria-pressed=true],[aria-selected=true],[aria-checked=true]) {
    background:var(--bf-active); color:var(--bf-text) }
  .bf-table { width:100%; border-collapse:separate; border-spacing:0; overflow:clip; background:var(--bf-card); font-size:13px; line-height:1.6 }
  .bf-table :is(td,th) { border-bottom:.5px solid var(--bf-rule); padding:11px 14px;
    text-align:left; vertical-align:middle; font-weight:400 }
  .bf-table thead th { background:var(--bf-header); padding:8px 14px; font-size:12px; color:var(--bf-muted) }
  .bf-table tbody:last-child tr:last-child > * { border-bottom:0 }
  .bf-project-table { min-width:680px }
  .bf-project-table thead th { white-space:nowrap }
  .bf-project-table .bf-col-check { width:4% }
  .bf-project-table thead th:nth-last-child(4) { width:24% }
  .bf-project-table thead th:is(:nth-last-child(3),:nth-last-child(2)) { width:12% }
  .bf-project-table thead th:last-child { width:8% }
  .bf .bf-project-table th[scope=rowgroup] { background:var(--bf-header); font-weight:500 }
  .bf .bf-project-lot th[scope=row] { padding-left:28px }
  .bf-project-state { gap:6px }
  .bf-table-card { overflow:hidden }
  .bf-scroll { overflow-x:auto }
  .bf-project-table th[scope=row] { font-weight:500 }
  .bf .bf-project-table th[scope=row] a { color:var(--bf-text) }
  .bf-table-detail { margin-top:2px; font-size:12px; font-weight:400; color:var(--bf-muted) }
  .bf-pagination { gap:10px 16px; padding:12px 14px; border-top:.5px solid var(--bf-rule); color:var(--bf-secondary); font-size:13px }
  .bf-pagination nav { display:flex; align-items:center; gap:4px }
  .bf .bf-page-button { min-width:30px; height:30px; border:0; border-radius:7px; background:var(--bf-quiet); font-size:13px }
  .bf .bf-page-button[aria-current=page] { background:var(--bf-text); color:var(--bf-card) }
  .bf .bf-pagination .bf-input { height:30px; padding:0 8px; border-radius:7px }
  .bf-jump { display:flex; align-items:center; gap:6px }
  .bf-jump input { width:44px }
  .bf-home .bf-pagination { gap:10px; padding:12px 2px 0; border:0 }
  .bf-home .bf-jump input { width:52px }
  .bf .bf-home .bf-page-button:not([aria-current]) { background:transparent }
  .bf .bf-home .bf-page-button:not([aria-current]):enabled:hover { background:var(--bf-active) }
  @container (max-width:620px) {
    .bf-todo-text { flex-basis:100% }
    .bf-home .bf-chart { overflow:auto }
    .bf-home .bf-chart-grid { min-width:360px }
  }
  .bf .bf-growth { gap:8px 24px; padding:14px 16px; color:var(--bf-text); text-decoration:none }
  .bf .bf-growth .bf-view-more { margin-left:auto; color:var(--bf-link) }
  .bf-new-columns { display:flex; flex-wrap:wrap; gap:16px; align-items:flex-start }
  .bf-new-main { flex:999 1 520px; min-width:0 }
  .bf-new-card { padding:20px; min-width:0 }
  .bf .bf-new-card h2 { font-size:16px }
  .bf-settings { box-sizing:border-box; width:min(100%,600px) }
  .bf-project-fields { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr)); gap:14px }
  .bf-new-main .bf-check { gap:6px }
  .bf-new-main > :first-child .bf-labeled { max-width:320px }
  .bf-new-gates { gap:10px }
  .bf-new-aside { flex:1 1 280px; min-width:0; padding:18px; font-size:13px; line-height:20px }
  .bf-new-source { display:flex; align-items:center; gap:12px; flex-wrap:wrap; padding:12px 14px; border-radius:10px;
    background:var(--bf-header); border:1.5px dashed var(--bf-button) }
  .bf-file-label { flex:1; min-width:0; overflow-wrap:anywhere }
  .bf-doc-icon { display:grid; place-items:center; flex:none; width:28px; height:28px; border-radius:6px;
    background:var(--bf-blue); color:var(--bf-link); font-size:11px; font-weight:700 }
  .bf-new-source .bf-doc-icon { width:36px; height:36px; border-radius:8px; font-size:13px }
  .bf-labeled { min-width:0; display:flex; flex-direction:column; gap:6px; font-size:13px; color:var(--bf-secondary) }
  .bf .bf-labeled .bf-input { min-width:0; height:36px; font-size:13px }
  .bf-checks { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px 16px; font-size:13px }
  .bf-checks label,.bf-check { display:flex; align-items:center; gap:8px }
  .bf-new-side-row { display:flex; gap:10px }
  .bf-new-bullet { width:20px; height:20px; flex:none; border-radius:50%; background:var(--bf-segment);
    display:grid; place-items:center; font-size:11px }
  .bf-new-bullet.bf-warn { background:var(--bf-amber) }
  .bf-horizontal-rule { height:.5px; background:var(--bf-rule) }
  .bf-project-header { display:flex; flex-direction:column; gap:12px; min-width:0 }
  .bf-project-mainline { gap:10px 12px }
  .bf-title-line { flex:1 1 360px; gap:6px 10px }
  .bf-flow { display:flex; gap:18px; overflow-x:auto; scrollbar-width:none; border-bottom:1px solid var(--bf-rule) }
  .bf .bf-flow a { display:inline-flex; margin-bottom:-1px; align-items:center; gap:4px; padding:10px 1px; border-bottom:2px solid transparent;
    font-size:13px; color:var(--bf-secondary); text-decoration:none; white-space:nowrap }
  .bf .bf-flow a[aria-current] { border-color:var(--bf-text); color:var(--bf-text); font-weight:500 }
  .bf .bf-flow a:focus-visible { outline-offset:-2px }
  .bf-dot { color:var(--bf-dot) }
  .bf-dashed { border:1px dashed var(--bf-dashed) }
  .bf-flow-divider { flex:none; width:1px; margin:10px 0; background:var(--bf-rule) }
  .bf-menu-anchor { position:relative }
  .bf .bf-more { width:34px; padding:0; font-size:18px; vertical-align:middle }
  .bf-menu { box-sizing:border-box; background:var(--bf-card); padding:4px; border:0; border-radius:10px;
    color:var(--bf-text); text-align:left; line-height:1.6; box-shadow:0 0 0 .5px var(--bf-button),0 8px 24px var(--bf-button) }
  .bf-menu[popover] { position:fixed; text-indent:0; inset:auto; margin:4px 0; position-area:bottom span-left;
    position-try-fallbacks:flip-block,flip-inline,flip-block flip-inline; width:190px; max-height:75vh; overflow:auto }
  .bf .bf-menu button { display:block; width:100%; text-align:left; padding:8px 12px; border-radius:7px;
    background:transparent; border:0; font-size:13px }
  .bf .bf-menu button:is(:hover,:focus-visible):enabled { background:var(--bf-quiet) }
  .bf .bf-menu .bf-horizontal-rule { margin:4px 0 }
  .bf-original-menu { position:absolute; z-index:2; right:0; top:calc(100% + 6px); width:220px; max-height:55vh; overflow:auto; overflow-wrap:anywhere }
  .bf .bf-original-menu button { white-space:normal }
  @container bf-project (width < 940px) {
    .bf-title-line { flex-basis:100% }
    .bf-original-menu { left:0; right:auto; max-width:calc(100cqw - 64px) }
  }
  .bf-progress-columns { display:flex; flex-wrap:wrap; gap:20px; align-items:flex-start }
  .bf-progress-main { flex:999 1 520px; min-width:0; gap:16px }
  .bf-progress-side { flex:1 1 300px; min-width:0; gap:16px }
  .bf-gate-card { gap:12px; padding:16px 20px; line-height:1.6 }
  .bf-gate-text { flex:1 1 300px; gap:2px; min-width:0 }
  .bf-gate-title { font-size:13px; font-weight:400 }
  .bf-progress-main .bf-gate-title { font-size:18px; line-height:1.5; font-weight:600 }
  .bf-progress-complete .bf-gate-card { background:var(--bf-lightGreen) }
  .bf-progress-flow { padding:8px 20px }
  .bf-progress-flow .bf-h2 { margin:8px 0 }
  .bf-progress-row { display:grid; grid-template-columns:22px 136px 1fr auto; gap:12px; align-items:center; padding:10px 0 }
  .bf-progress-row + .bf-progress-row { border-top:.5px solid var(--bf-rule) }
  .bf-progress-row a { color:var(--bf-text) }
  .bf-progress-row:is([data-state=waiting],[data-state=skipped]) a { color:var(--bf-muted) }
  .bf-progress-dot { width:22px; height:22px; border-radius:50%; display:grid; place-items:center;
    font-size:12px; box-shadow:inset 0 0 0 1px var(--bf-ring); color:var(--bf-muted) }
  .bf-progress-row:is([data-state=confirmed],[data-state=automatic]) .bf-progress-dot {
    box-shadow:none; background:var(--bf-lightGreen); color:var(--bf-green) }
  .bf-progress-row[data-state=gate] a { font-weight:600 }
  .bf-progress-row[data-state=gate] .bf-progress-dot { box-shadow:none; background:var(--bf-dot); color:var(--bf-card) }
  @container (max-width:560px) {
    .bf-progress-flow { padding-inline:14px }
    .bf-progress-row { grid-template-columns:22px 1fr auto; gap:4px 8px }
    .bf-progress-row .bf-med { grid-area:2 / 2 / auto / -1 }
    .bf-progress-row .bf-med:empty { display:none }
  }
  .bf-gate-note { font-size:13px; line-height:1.6; color:var(--bf-secondary) }
  .bf-gate-card > .bf-row { min-width:0 }
  .bf-phase { padding:14px; gap:7px; font-size:13px }
  .bf-phase-active { box-shadow:0 0 0 .5px var(--bf-warmStrong) }
  .bf-phase-head { display:flex; justify-content:space-between; gap:3px; font-weight:600 }
  .bf-phase-head span+span { font-weight:400 }
  .bf-review-branch { margin-top:4px; padding:8px 10px; border-radius:8px; gap:5px }
  .bf-task-table { min-width:560px }
  .bf-task-table thead th { width:16% }
  .bf-task-table thead th:nth-child(2) { width:38% }
  .bf-task-table thead th:nth-child(4) { width:14% }
  .bf-task-footer a.bf-muted { color:var(--bf-muted) }
  .bf-side-card.bf-side-files { gap:4px }
  .bf-task-title { padding:14px 16px; border-bottom:.5px solid var(--bf-rule) }
  .bf-task-footer { padding:10px 16px; font-size:12px; color:var(--bf-muted); border-top:.5px solid var(--bf-rule) }
  .bf .bf-task-id { font:12px ui-monospace,Menlo,monospace; color:var(--bf-muted) }
  .bf-side-card { padding:14px 18px; gap:8px }
  .bf-progress-bidder { display:grid; grid-template-columns:5em 1fr; gap:8px 12px }
  .bf-progress-bidder,.bf-progress-bidder dd { margin:0 }
  .bf-side-card > a { align-self:flex-start }
  .bf-side-file { display:flex; align-items:center; gap:10px; padding:6px 0 }
  .bf-side-file .bf-pill { padding:0; width:34px; justify-content:center }
  .bf-progress-state { gap:6px }
  .bf-progress-state h2 { gap:8px }
  .bf-progress-state h2::before { content:""; width:8px; height:8px; border-radius:50%; background:var(--bf-disabled) }
  .bf-progress-state [data-state=stoppedAtGate]::before { background:var(--bf-dot) }
  .bf-progress-state [data-state=running]::before { background:var(--bf-link) }
  .bf-progress-state [data-state=completed]::before { background:var(--bf-green) }
  .bf-progress-state [data-state=failed]::before { background:var(--bf-red) }
  .bf .bf-details-toggle { align-self:flex-start; color:var(--bf-link); padding:0; background:none; border:0; font-size:13px }
  .bf-details-toggle::before { display:inline-block; content:"▸"; margin-right:6px }
  .bf-details-toggle[aria-expanded=true]::before { transform:rotate(90deg) }
  .bf-details-toggle:hover { text-decoration:underline }
  .bf-progress-error { background:var(--bf-lightRed); box-shadow:none }
  .bf-progress-error .bf-row { gap:6px }
  .bf-step-error { color:var(--bf-red) }
  #bf-run-details { flex:1 1 100%; min-width:0 }
  .bf-run-data { gap:10px 24px; padding:14px 16px; font-size:13px }
  .bf-overlay { position:absolute; inset:0; overflow:auto;
    background:var(--bf-mask); display:flex; justify-content:center; align-items:flex-start; z-index:5 }
  .bf-dialog { box-sizing:border-box; width:min(520px,calc(100% - 32px)); max-height:90%; overflow:auto;
    margin:auto; padding:20px; border-radius:14px; font-size:13px; line-height:1.6;
    color:var(--bf-text); background:var(--bf-card); box-shadow:0 12px 40px var(--bf-input) }
  .bf .bf-dialog :is(h2,h3) { font-size:16px; font-weight:600 }
  .bf-modal { gap:14px }
  .bf-modal-copy { gap:6px; font-size:14px; line-height:22px; color:var(--bf-secondary) }
  .bf-dialog-actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:8px; margin-top:16px }
  .bf-modal .bf-dialog-actions { margin-top:4px }
  .bf-modal-result { gap:0 }
  .bf-result-help { margin-top:10px; line-height:20px }
  .bf-modal-result .bf-segments { margin:14px 0 }
  .bf-modal-result .bf-segments button { flex:1 }
  .bf-modal-result .bf-labeled { line-height:normal; margin:10px 0 0; color:var(--bf-muted) }
  .bf-modal-result .bf-input { height:34px; font-size:13px; box-shadow:0 0 0 .5px var(--bf-button) }
  .bf-modal-result .bf-dialog-actions { margin-top:18px }
  .bf-alert { font-size:13px; color:var(--bf-warning) }
  .bf-red { color:var(--bf-red) }
  .bf-read-divider { height:.5px; background:var(--bf-rule); margin:4px 0 }
  .bf-read-bar { display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:12px 14px;
    border-bottom:.5px solid var(--bf-rule) }
  .bf-read-table-wrap { overflow-x:auto }
  .bf-read-table { min-width:560px; table-layout:fixed }
  .bf-entries thead th:first-child { width:10% }
  .bf-facts thead th:first-child { width:20% }
  .bf-manual thead th:nth-child(2) { width:22% }
  .bf-manual thead th:last-child { width:120px }
  :is(.bf-facts,.bf-entries) thead th:last-child { width:28% }
  .bf-read-table tr.bf-evidence-target { background:var(--bf-sourceSelected) }
  .bf :is(.bf-location-link,.bf-link) { border:0; padding:0; background:transparent; color:var(--bf-link);
    font:inherit; text-align:left }
  .bf .bf-location-link { white-space:nowrap }
  .bf .bf-link:disabled { color:var(--bf-disabled) }
  .bf :is(.bf-location-link,.bf-link):hover { text-decoration:underline }
  .bf .bf-location-more { margin-left:4px }
  .bf .bf-location-tooltip { inset:auto; box-sizing:border-box; margin:0; padding:8px 10px; border:0; border-radius:8px;
    width:min(320px, calc(100vw - 16px)); background:var(--bf-text); color:var(--bf-card);
    font-family:inherit; font-size:12px; line-height:18px; text-align:left;
    white-space:normal; overflow-wrap:anywhere; pointer-events:none }
  .bf-location-tooltip > span { display:block; font-weight:600 }
  .bf .bf-read-input { width:100%; height:30px; padding:0 8px; border-radius:7px }
  .bf .bf-read-textarea { height:70px; padding:6px 8px; resize:vertical }
  .bf-assign-help { margin-top:8px }
  .bf-read-dialog label,.bf-read-pop label { display:block; margin:12px 0 4px; color:var(--bf-muted); font-size:12px }
  .bf-read-sub { color:var(--bf-muted); font-size:13px; line-height:20px }
  .bf-label-row { display:flex; flex-wrap:wrap; gap:6px; align-items:center }
  .bf .bf-read-pop button.bf-pill { border:0; font-size:12px; line-height:1.6 }
  .bf .bf-read-pop .bf-pill[aria-pressed=true] { box-shadow:0 0 0 1.5px var(--bf-text) }
  .bf-assign-locked > button { pointer-events:none }
  .bf-label-action { position:relative; display:inline-flex }
  .bf .bf-label-action > button { height:28px; padding:0 8px; border:0; border-radius:7px; background:transparent;
    color:var(--bf-link); font-size:12px }
  .bf-read-pop { box-sizing:content-box; width:min(300px, 65vw); padding:12px; position:absolute; z-index:2; right:0; top:28px;
    background:var(--bf-card); border-radius:10px; box-shadow:0 0 0 .5px var(--bf-button),0 8px 24px var(--bf-ring);
    font-size:13px }
  .bf-read-pop .bf-label-row { gap:4px; row-gap:5px; margin-bottom:8px }
  .bf-read-pop-title { margin-bottom:8px; font-weight:600 }
  @container bf-project (width < 900px) {
    .bf .bf-shell-project { padding-inline:12px }
  }
  @container (max-width:700px) { .bf .bf-shell { padding-inline:16px } .bf-stats { grid-template-columns:repeat(2,minmax(0,1fr)) }
    .bf-chart-grid { gap:4px }
    .bf-flow { gap:10px }
    .bf .bf-flow a { gap:2px }
    .bf .bf-appbar { gap:8px }
    .bf .bf-appbar nav { flex-basis:auto }
    .bf .bf-appbar nav a { padding-inline:8px }
    .bf .bf-appbar .bf-search { width:160px }
    .bf .bf-gate-card { padding:14px 16px }
    .bf .bf-gate-card .bf-button { white-space:normal; height:auto; min-height:34px }
    .bf-preview-top { padding-inline:16px }
    .bf-new-card { padding:16px }
  }
`;

function link(label, action, props = {}) {
  return h('a', { href: props.href ?? '#', ...props, onClick: event => {
    if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      action();
    }
  } }, label);
}

function button(label, action, props = {}) {
  return h('button', { type: 'button', ...props, onClick: action }, label);
}

function btn(label, action, options = {}) {
  const { primary, quiet, className = '', ...props } = options;
  return button(label, action, { ...props, className: ['bf-button', primary && 'bf-primary', quiet && 'bf-quiet', className]
    .filter(Boolean).join(' ') });
}

function block(tag, className, ...children) {
  return h(tag, { className }, ...children);
}

function text(className, children) {
  return block('span', className, children);
}

function pill(label, state, props) {
  return h('span', { ...props, className: 'bf-pill' + (state ? ' bf-pill-' + state : '') }, label);
}

function segments(t, label, value, options, onChange) {
  return h('div', { className: 'bf-segments', role: 'radiogroup', 'aria-label': t(label), onKeyDown: event => {
    const offset = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
    if (!offset) return;
    event.preventDefault();
    const index = (options.findIndex(([key]) => value === key) + offset + options.length) % options.length;
    onChange(options[index][0]);
    event.currentTarget.children[index]?.focus();
  } },
    options.map(([key, title]) => button(t(title), () => onChange(key),
      { key, role: 'radio', tabIndex: key === value ? 0 : -1, 'aria-checked': key === value })));
}

function AppBar({ t, route, navigate, globalSearch }) {
  return block('header', 'bf-appbar',
    link(h(Fragment, null, h('span', { 'aria-hidden': true }, 'b'), t('entry')), () => navigate('main'), { className: 'bf-brand' }),
    h('nav', { 'aria-label': t('global') }, [['main', 'projects'], ['library', 'library'], ['wiki', 'wiki'], ['growth', 'growth']]
      .map(([id, label]) => {
        const active = route.page === id || (id === 'main' && !['library', 'wiki', 'growth'].includes(route.page));
        return link(t(label), () => navigate(id), { key: id, className: active ? 'bf-tab-on' : undefined,
          'aria-current': active ? 'page' : undefined });
      })),
    h('form', { onSubmit: event => { event.preventDefault(); globalSearch(event.currentTarget.elements.query.value); } },
      h('input', { name: 'query', type: 'search', className: 'bf-input bf-search',
        'aria-label': t('globalSearch'), placeholder: t('globalSearch') })),
    link(t('create'), () => navigate('new'),
      { className: 'bf-button bf-primary' }));
}

function placeholderTitle(t, page) {
  const gate = gateList.find(g => g[1] === page);
  const titles = { volumes: 'titleVolumes', replace: 'replaceFiles' };
  return gate ? gate[0] + ' ' + t(gate[3]) : t(titles[page] ?? page);
}

function Placeholder({ t, page }) {
  return block('section', 'bf-stack', block('h1', 'bf-h1', placeholderTitle(t, page)), h('p', null, t('placeholder')));
}

function projectGroups(rows) {
  const groups = new Map();
  for (const row of rows) {
    const name = row.meta?.parent || row.name;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(row);
  }
  return [...groups.values()].map(group => group.sort((a, b) =>
    (a.meta?.lot ?? '').localeCompare(b.meta?.lot ?? '', 'zh-CN', { numeric: true })));
}

function periodLabel(t, key) {
  if (key === 'all') return t('allTime');
  const [year, month] = key.split('-');
  return month ? t('monthLabel', { year, month: Number(month) }) : t('yearLabel', { year });
}

function waitingLine(t, { gate, holes }) {
  if (gate === 4 && holes?.length) {
    const top = holes[0];
    return t('holesShort', { count: countHoles(holes) })
      + (top.title ? '，' + t('holesTop', top) : '');
  }
  return t('gateHelp' + gate);
}

function deadlineLine(t, value, now) {
  // 日差按本地日历计算，避免跨夏令时时把一天算成 23 或 25 小时。
  const date = value.slice(0, 10);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = (Date.parse(date) - today) / 86400000;
  const expired = days < 0 || (days === 0 && new Date(value.replace(' ', 'T')) < now);
  return t('deadline', { date: date.slice(5) }) + ' · ' + (expired ? t('overdue') : t('daysLeft', { days }));
}

function homeState(item) {
  if (item.meta?.archived) return 'archiveTab';
  const state = projectState(item);
  return state === 'notStarted' && item.meta?.run_intent === 'paused' ? 'paused' : state;
}

function WaitingProjects({ t, projects, navigate, now }) {
  const [shown, setShown] = useState(false);
  const open = projects.filter(item => groupFor(item) === 'open' && !item.error);
  const pending = open.filter(item => item.gate)
    .sort((a, b) => (b.meta?.created_at ?? 0) - (a.meta?.created_at ?? 0));
  const paused = open.filter(item => homeState(item) === 'paused');
  const running = open.filter(item => homeState(item) === 'running');
  return block('section', 'bf-stack',
    h('div', { className: 'bf-row' },
      block('h2', 'bf-h2', t('waitingForYou'), ' ', text('bf-warn', pending.length)),
      pending.length > 0 && button(t(shown ? 'hideDetails' : 'viewDetails'), () => setShown(!shown), { 'aria-expanded': shown })),
    shown && (pending.length ? block('div', 'bf-warm', pending.map(item => {
      const [number, page, , label, go] = gateAt(item.gate);
      const deadline = item.fields?.deadline;
      return h('div', { key: item.name, className: 'bf-row bf-todo' },
        block('div', 'bf-todo-text', block('b', 'bf-weight', shortName(item)),
          text('bf-secondary', ' · ' + number + ' ' + t(label)),
          block('div', 'bf-med bf-muted', waitingLine(t, item))),
        deadline && h('time', { className: 'bf-small bf-muted', title: deadline, dateTime: deadline.replace(' ', 'T') },
          deadlineLine(t, deadline, now)),
        link(t(go), () => navigate(page, item.name), { className: 'bf-button bf-primary' }));
    })) : block('p', 'bf-card bf-todo-empty bf-empty', t('noPending'))),
    shown && block('p', 'bf-med bf-muted', t('autoRunning', { count: running.length }),
      paused.length > 0 && t('otherPaused', { count: paused.length, names: paused.map(shortName).join('、') })));
}

function archiveCheckpoint(t, item) {
  const at = item.meta.archived_at_step;
  if (!at) return '—';
  if (at.gate) {
    const [number, , , label] = gateAt(at.gate);
    return number + ' ' + t(label);
  }
  if (at.done) return '⑥ ' + t('finished');
  return item.steps?.find(s => s.name === at.step)?.title ?? t('notStarted');
}

function projectCells(t, item, index, { busy, run, archive, restore, register, navigate }) {
  const archived = item.meta?.archived;
  const state = homeState(item);
  const gate = !archived && gateAt(item.gate);
  const label = gate ? t('waitingGate', { number: gate[0] }) : t(state);
  const tone = gate ? 'amber' : state === 'finished' ? 'green' : state === 'running' ? 'blue' : '';
  const name = shortName(item);
  const title = item.fields?.title || item.name;
  const deadline = item.fields?.deadline;
  const result = item.done && item.meta?.result?.kind;
  const menu = 'bf-project-actions-' + index;
  const action = (key, fn) => button(t(key), fn, { role: 'menuitem', disabled: busy });
  const resume = () => run(item, 'resume');
  return h(Fragment, null,
    h('th', { scope: 'row' },
      archived ? name : link(name, () => navigate('progress', item.name)),
      title !== name && block('div', 'bf-table-detail', title),
      archived && block('div', 'bf-table-detail', t('归档于'), ' ',
        item.meta.archived_at ? formatTime(item.meta.archived_at * 1000, true) : '—')),
    h('td', null,
      block('div', 'bf-row bf-project-state', pill(label, tone),
        state === 'paused' && !busy && link(t('resume'), resume)),
      archived && block('div', 'bf-table-detail', t('归档时停在'), ' ', archiveCheckpoint(t, item)),
      state === 'running' && block('div', 'bf-table-detail', currentStep(item)?.title)),
    h('td', null, deadline ? h('time', { title: deadline, dateTime: deadline.replace(' ', 'T') }, deadline.slice(5, 10)) : '—'),
    h('td', { className: result ? '' : 'bf-muted' }, item.done ? t(result || 'unregistered') : '—'),
    h('td', null,
      h(MoreMenu, { id: menu, label: t('more') + ' · ' + name, name, disabled: busy },
      archived ? action('恢复', () => restore(item)) : h(Fragment, null,
        state === 'running' && action('pause', () => run(item, 'pause')),
        !item.error && ['paused', 'failed', 'notStarted'].includes(state)
          && action(state === 'notStarted' ? 'start' : 'resume', resume),
        item.done && action('register', () => register(item)),
        action('archive', () => archive([item.name]))))));
}

function BidCharts({ t, stats, filters, change, navigate, growth }) {
  const period = periodLabel(t, stats.period);
  const monthMode = filters.mode === 'month';
  const max = Math.max(3, ...stats.chart.map(bar => bar.count));
  const stageCounts = phaseOrder.filter(phase => stats.stages[phase])
    .map(phase => t('phaseCount', { phase: t(phase), count: stats.stages[phase] })).join(' · ');
  const result = stats.results;
  const resultCaption = t('resultCounts', result) + (result.not_submitted ? ' · ' + t('resultUnsubmitted', { count: result.not_submitted }) : '');
  const metrics = [
    ['bidProjects', stats.projects, t('createdPeriod', { period })], ['inProgress', stats.inProgress, stageCounts || '—'],
    ['finished', stats.final, t('finalCountNote')],
    ['bidResult', result.won + result.lost + result.not_submitted || '—', resultCaption],
  ];
  return h(Fragment, null,
    block('div', 'bf-row',
      segments(t, 'grain', filters.mode, [['month', 'monthMode'], ['year', 'yearMode']],
        mode => change({ mode, chart: '', page: 1 })),
      h('label', { htmlFor: 'bf-period', className: 'bf-med bf-muted' }, t('time')),
      h('select', { id: 'bf-period', className: 'bf-input', value: stats.period,
        onChange: event => change({ [filters.mode]: event.target.value, chart: '', page: 1 }) },
      [...(monthMode ? stats.months : stats.years), 'all'].map(key => h('option', { key, value: key }, periodLabel(t, key))))),
    block('div', 'bf-stats', metrics.map(([label, value, caption]) => h('div', { key: label, className: 'bf-card bf-stat' },
      block('div', 'bf-small bf-muted', t(label)), h('b', null, value), block('div', 'bf-small bf-muted', caption)))),
    h('div', { className: 'bf-card bf-stack bf-chart', style: { '--bf-columns': stats.chart.length } },
      block('div', 'bf-chart-title',
        text('bf-weight', monthMode ? t('monthlyChart', { year: stats.year }) : t('yearlyChart')),
        text('bf-muted', t('chartHint'))),
      block('div', 'bf-chart-grid bf-bars',
        stats.chart.map(({ key, count }) => button(h(Fragment, null, count > 0 && h('span', null, count), h('span')),
          () => change({ chart: filters.chart === key ? '' : key, page: 1 }),
          { key, className: 'bf-bar' + (count ? '' : ' bf-zero'), 'aria-pressed': filters.chart === key,
            'aria-label': t('chartCount', { period: periodLabel(t, key), count }),
            style: { '--bf-bar-height': Math.round(90 * count / max) + 'px' } }))),
      block('div', 'bf-chart-grid bf-chart-labels', stats.chart.map(({ key }) => {
        const on = (filters.chart || stats.period) === key;
        return h(on ? 'b' : 'span', { key }, monthMode ? t('monthShort', { month: Number(key.slice(5)) }) : key);
      }))),
    link(h(Fragment, null, text('bf-weight', t('growth')),
      text('bf-med bf-secondary', t('sampleCount', { count: growth.samples })),
      text('bf-med bf-secondary', t('knowledgeCount', growth)),
      text('bf-med bf-view-more', t('viewMore'))), () => navigate('growth'), { className: 'bf-row bf-card bf-growth' }));
}

function Overview({ t, data, filters, change, ...actions }) {
  const { navigate, busy, archive } = actions;
  const now = new Date();
  const projects = data.projects.filter(p => !p.meta?.children);
  const stats = statistics(projects, filters, now);
  const groups = projectGroups(stats.rows);
  const paging = paginate(groups, filters.page, filters.size);
  const pageRows = paging.items.flat();
  const done = filters.tab === 'done';
  const archived = filters.tab === 'archived';
  const [checked, setChecked] = useState([]);
  const [expanded, setExpanded] = useState(false);
  const checkAll = useRef(null);
  const pageIds = pageRows.map(p => p.name);
  const selected = checked.filter(id => pageIds.includes(id));
  const all = pageIds.length > 0 && selected.length === pageIds.length;
  useEffect(() => { if (checkAll.current) checkAll.current.indeterminate = Boolean(selected.length && !all); }, [selected.length, all]);
  useEffect(() => setChecked([]), [filters.tab, filters.mode, filters.month, filters.year, filters.chart, filters.query, filters.page, filters.size]);
  useEffect(() => { if (filters.page !== paging.page) change({ page: paging.page }); }, [filters.page, paging.page]);
  const columns = ['projects', 'currentColumn', 'factDeadline', 'resultColumn', 'operation'];
  const span = columns.length + Number(done);
  const period = filters.chart || stats.period;
  const { summary } = stats;
  return block('div', 'bf-stack bf-home',
    h(WaitingProjects, { t, projects, navigate, now }),
    block('section', 'bf-stack bf-home-projects',
      block('div', 'bf-row',
        block('h2', 'bf-h2', t('allProjects')),
        h('nav', { className: 'bf-chips', 'aria-label': t('statusFilter') },
          tabs.map(([key, label]) => link(t('counted', { text: t(label), count: stats.counts[key] }),
            () => change({ tab: key, page: 1 }),
            { key, 'aria-current': filters.tab === key ? 'page' : undefined }))),
        h('span', { className: 'bf-grow' }),
        done && btn(t('archivePicked', { count: selected.length }), () => archive(selected),
          { disabled: busy || !selected.length, title: !selected.length ? t('pickFirst') : undefined, className: 'bf-compact' }),
        h('input', { type: 'search', className: 'bf-input bf-search', value: filters.query,
          'aria-label': t('projectSearch'), placeholder: t('projectSearchHint'),
          onChange: event => change({ query: event.target.value, page: 1 }) })),
      archived && block('p', 'bf-med bf-muted', t('归档的项目不出现在进行中列表和“进行中”统计里；文件、总控会话和训练样本都还在，随时可以恢复。')),
      period !== 'all' && block('div', 'bf-row bf-med bf-secondary',
        h('span', null, t('chartFilter', { period: periodLabel(t, period) })),
        link(t('clearFilter'), () => change({ chart: '', [filters.mode]: 'all', page: 1 }))),
      block('div', 'bf-card bf-table-card bf-scroll',
        h('table', { className: 'bf-table bf-project-table' },
          h('thead', null, h('tr', null,
            done && h('th', { scope: 'col', className: 'bf-col-check' },
              h('input', { ref: checkAll, type: 'checkbox', checked: all, 'aria-label': t('selectAll'),
                disabled: !pageIds.length, onChange: () => setChecked(all ? [] : pageIds) })),
            columns.map(key => h('th', { key, scope: 'col' }, t(key))))),
          h('tbody', null, pageRows.length ? pageRows.map((item, i) => {
            const parent = item.meta?.parent;
            return h(Fragment, { key: item.name },
              parent && parent !== pageRows[i - 1]?.meta?.parent && h('tr', null,
                h('th', { colSpan: span, scope: 'rowgroup' }, parent, '　', text('bf-small bf-muted', t('shareShort')))),
              h('tr', { className: parent ? 'bf-project-lot' : undefined },
                done && h('td', null, h('input', { type: 'checkbox', checked: checked.includes(item.name),
                  'aria-label': t('selectRow', { project: shortName(item) }),
                  onChange: () => setChecked(prev => prev.includes(item.name) ? prev.filter(x => x !== item.name) : [...prev, item.name]) })),
                projectCells(t, item, i, actions)));
          }) : h('tr', null, h('td', { colSpan: span, className: 'bf-empty' },
            t(archived && !stats.counts.archived ? '还没有归档的项目' : 'empty')))))),
      h(Pagination, { t, label: t('projectCount', { count: groups.length }), paging, size: filters.size, change })),
    block('section', 'bf-soft bf-stack bf-home-stats',
      block('div', 'bf-row', block('b', 'bf-weight', t('stats')),
        text('bf-med bf-secondary', t('statsLine', summary)
          + (summary.not_submitted ? ' / ' + t('resultUnsubmitted', { count: summary.not_submitted }) : '')),
        h('span', { className: 'bf-grow' }),
        button(t(expanded ? 'hideChart' : 'showChart'), () => setExpanded(!expanded),
          { className: 'bf-stats-toggle', 'aria-expanded': expanded })),
      expanded && h(BidCharts, { t, stats, filters, change, navigate, growth: data.growth })));
}

function NewProject({ t, model, setModel, chooseFile, createProject, navigate, busy, preview }) {
  const input = useRef(null);
  const { name, file, files, inspected, checking, gates, open } = model;
  const more = useRef(null);
  const lots = inspected && needsLotChoice(inspected);
  const pick = event => {
    const picked = Array.from(event.target.files);
    event.target.value = '';
    if (picked.length) chooseFile(event.target === more.current ? [...files, ...picked] : picked);
  };
  const pdf = pdfFileName.test(file?.name ?? '');
  const patch = changes => setModel(old => ({ ...old, ...changes }));
  return h(Fragment, null, block('h1', 'bf-h1', t('create')),
    block('div', 'bf-new-columns',
      h('form', { className: 'bf-stack bf-new-main', onSubmit: event => { event.preventDefault(); createProject(); } },
        h('section', { className: 'bf-card bf-stack bf-new-card',
          onDragOver: event => event.preventDefault(), onDrop: event => {
            event.preventDefault();
            if (!busy && event.dataTransfer.files.length) chooseFile([...files, ...Array.from(event.dataTransfer.files)]);
          } },
          block('h2', 'bf-h3', t('sourceSection')),
          [input, more].map((ref, key) => h('input', { key, type: 'file', multiple: true, hidden: true,
            accept: '.docx,.doc,.xlsx,.xls,.pdf', ref, onChange: pick })),
          block('div', 'bf-new-source', text('bf-doc-icon', pdf ? 'PDF' : /\.xlsx?$/iu.test(file?.name) ? 'X' : 'W'),
            block('div', 'bf-file-label',
            files.length ? files.map((entry, i) => h('div', { key: i }, entry.name)) : t('sourceEmpty'),
            pdf && h('div', { className: 'bf-small bf-warn', role: 'status' }, t('pdfPending')),
            checking && block('div', 'bf-small bf-muted', t('sourceChecking')),
            inspected && block('div', 'bf-small bf-green', t('sourceReady', inspected))),
          btn(t(file ? 'changeFile' : 'sourceChoose'), () => input.current?.click(),
            { className: 'bf-compact', disabled: busy })),
          file && !pdf && block('div', 'bf-row',
            smallButton(t('sourceAdd'), () => more.current?.click(), { disabled: busy || checking }),
            inspected && !lots && smallButton(t('lotEdit'), () => patch({ lotPage: true, editLot: true }), { disabled: busy })),
          inspected && h(CreationSummary, { t, data: inspected, preview }),
          h(Duplicates, { t, rows: inspected?.duplicates }),
          block('div', 'bf-small bf-muted', t('sourceFormats')),
          block('label', 'bf-labeled', t('shortName'), h('input', { className: 'bf-input', required: true,
            value: name, onChange: event => patch({ name: event.target.value }) }))),
        block('section', 'bf-card bf-stack bf-new-card',
          block('h2', 'bf-h3', t('bidderSection')),
          block('div', 'bf-project-fields', h(ProjectFields, { t, subjects: model.subjects, representatives: model.representatives,
            subject: model.subject, representative: model.representative, bidDate: model.bidDate, patch,
            disabled: busy, dateDisabled: !inspected })),
          model.bidDate && model.bidDate === inspected?.recognition.deadline?.time.slice(0, 10)
            && block('div', 'bf-small bf-muted', t('dateDefault'))),
        block('section', 'bf-card bf-stack bf-new-card bf-new-gates',
          block('h2', 'bf-h3', t('gatesSection')), block('div', 'bf-small bf-muted', t('gatesNote')),
          block('div', 'bf-checks', gateList.map(([symbol, , , title], i) => {
            const n = i + 1;
            const locked = n === 4 || n === 6;
            return h('label', { key: n, className: locked ? 'bf-muted' : undefined },
              h('input', { type: 'checkbox', checked: gates.includes(n), disabled: locked,
                onChange: () => patch({ gates: gates.includes(n) ? gates.filter(g => g !== n) : [...gates, n] }) }),
              symbol + ' ' + t(title));
          }))),
        block('div', 'bf-row',
          h('label', { className: 'bf-check bf-med bf-secondary' },
            h('input', { type: 'checkbox', checked: open, onChange: event => patch({ open: event.target.checked }) }),
            t('openAfterStart')), h('span', { className: 'bf-grow' }),
          btn(t('cancel'), () => navigate('main'), { quiet: true }),
          h('button', { type: 'submit', className: 'bf-button bf-primary',
            disabled: busy || !inspected || !model.subject || !model.representative }, t(lots ? 'lotChoose' : 'createAndStart')))),
      block('aside', 'bf-soft bf-stack bf-new-aside',
        block('h2', 'bf-h3', t('afterStart')),
        ...[['1', 'startNote1'], ['①', 'startNote2'], ['…', 'startNote3']].map(([bullet, label]) =>
          h('div', { key: bullet, className: 'bf-new-side-row' },
            text('bf-new-bullet' + (bullet === '①' ? ' bf-warn' : ''), bullet), h('div', null, t(label)))),
        h('div', { className: 'bf-horizontal-rule' }), block('div', 'bf-secondary', t('startNote4')),
        link(t('viewFlow'), () => navigate('flow')))));
}

function openOriginal(item, preview, navigate) {
  return item.source.length === 1 ? preview() : navigate('files', item.name);
}

function ProjectHeader({ t, item, page, navigate, run, download, openSession, archive, rerun, register, busy, preview }) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef(null);
  const originals = item.source ?? [];
  const chooseFile = originals.length > 1 || Boolean(item.meta?.parent || item.meta?.children);
  useEffect(() => {
    if (!menu) return;
    const outside = event => { if (!menuRef.current?.contains(event.target)) setMenu(false); };
    const escape = event => { if (event.key === 'Escape') setMenu(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);
  const action = onClick => () => { setMenu(false); onClick(); };
  const running = item.run?.state === 'running';
  const fields = item.fields ?? {};
  const current = item.gate && gateAt(item.gate);
  const meta = [
    fields.title, fields.code, fields.deadline && h(Fragment, null, t('deadline', { date: fields.deadline }),
      fields.deadlineConflict && ' ', fields.deadlineConflict && pill(t('deadlineConflict'), 'amber', { title: fields.deadlineConflict })),
    originals.length > 0 && link(t('sourceFiles', { count: originals.length }), () => openOriginal(item, preview, navigate)),
  ].filter(Boolean);
  const tab = id => link(t(id), () => navigate(id, item.name), { key: id,
    'aria-current': page === id ? 'page' : undefined });
  const divider = () => h('span', { className: 'bf-flow-divider', 'aria-hidden': true });
  return block('div', 'bf-project-header',
    block('div', 'bf-row bf-project-mainline',
      block('div', 'bf-row bf-title-line', block('h1', 'bf-h1', shortName(item)),
        current ? pill(t('current', { step: current[0] + ' ' + t(current[3]) }), 'amber')
          : item.done ? pill(t('current', { step: t('finalConfirmed') }), 'green') : null,
        meta.length > 0 && text('bf-med bf-muted', meta.map((value, i) => h(Fragment, { key: i }, i > 0 && ' · ', value)))),
      h('div', { className: 'bf-menu-anchor', ref: menuRef },
        btn(t('originals'), () => chooseFile ? setMenu(!menu) : preview(), {
          disabled: busy || !originals.length, 'aria-expanded': chooseFile ? menu : undefined }),
        menu && block('div', 'bf-menu bf-original-menu',
          originals.map(file => button(file, action(() => preview({ folder: 'source', file })), { key: file })),
          h('div', { className: 'bf-horizontal-rule' }),
          button(t('filesAndLots'), action(() => navigate('files', item.name))))),
      btn(t('bidder'), () => navigate('bidder', item.name), { disabled: busy }),
      btn(t('download'), () => download(item), { disabled: busy || !item.steps?.some(s => s.name === 'write' && s.status === 'done') }),
      btn(t(running ? 'pause' : 'resume'), () => run(item, running ? 'pause' : 'resume'),
        { disabled: busy || (item.done && !running) || (!running && Boolean(item.gate) && item.meta?.run_intent === 'running') }),
      h(MoreMenu, { label: t('more'), framed: true, disabled: busy },
        button(t('rerun'), () => rerun(item), { role: 'menuitem' }),
        button(t('replaceFiles'), () => navigate('replace', item.name), { role: 'menuitem' }),
        button(t('stop'), () => run(item, 'stop'), { role: 'menuitem', className: 'bf-danger' }),
        button(t('archive'), () => archive([item.name]), { role: 'menuitem', disabled: item.meta?.archived }),
        h('div', { className: 'bf-horizontal-rule' }),
        button(t('register'), () => register(item), { role: 'menuitem', disabled: !item.done })),
      btn(t('chat'), () => openSession(item), { disabled: busy })),
    h('nav', { className: 'bf-flow', 'aria-label': t('projectFlow') },
      tab('progress'), divider(),
      ...gateList.map(([number, id], i) => {
        const state = item.gates?.[i + 1];
        const done = state === 'confirmed' || state === 'automatic';
        const current = state === 'gate';
        return link(h(Fragment, null,
          h('span', { 'aria-hidden': true, className: done ? 'bf-green' : current ? 'bf-dot' : 'bf-muted' },
            done ? '✓' : current ? '●' : '○'), h('span', null, number + ' ' + t(id))),
          () => navigate(id, item.name), { key: id, 'aria-current': page === id ? 'page' : undefined });
      }),
      divider(), tab('document')));
}

function gateDescriptions(t, item, views) {
  const count = (key, value) => value != null && t(key, { count: value });
  return [
    [count('progressLedger', item.ledger_count), views && count('progressViews', views)].filter(Boolean).join(' · '),
    item.outline_volumes != null && t('progressOutline', { volumes: item.outline_volumes, chapters: item.outline_chapters }),
    count('progressSections', item.body_sections),
    item.holes?.length ? t('holesSummary', { count: countHoles(item.holes), chapters: item.holes.length })
      : item.written_chapters > 0 && item.holes && t('holesShort', { count: 0 }),
    count('progressGroups', item.review_groups),
  ];
}

function ProgressStatus({ t, item, notes, navigate, leaveBlank, register, run, busy, state }) {
  const number = item.gate;
  if (number) {
    const [, id, , label, go] = gateAt(number);
    return h(GateBar, { item, number, summary: t(label),
      detail: notes[number - 1] ? notes[number - 1] + '。' : t('gateHelp' + number) },
      link(t(go), () => navigate(id, item.name), { className: 'bf-button bf-primary' }),
      number === 4 && btn(t('leaveBlank'), leaveBlank, { disabled: busy || item.meta?.archived
        || item.chapter_rewrite === 'running' || item.steps.some(s => s.name === 'check' && s.status === 'active') }));
  }
  if (item.done) return h(GateBar, { item, summary: t('progressDone'), detail: t('progressResult') },
    btn(t('register'), () => register(item), { primary: true, disabled: busy }));
  const step = (state === 'failed' ? failedStep(item) : currentStep(item))?.title;
  if (state === 'running') return h(GateBar, { item, summary: t('progressRunning'), detail: t('nextGate', { step }) });
  return h(GateBar, { item, summary: t(state === 'failed' ? 'progressError' : 'paused'), detail: step },
    btn(t('resume'), () => run(item, 'resume'), { primary: true, disabled: busy }));
}

function ProgressFlow({ t, item, notes, navigate }) {
  return block('section', 'bf-card bf-progress-flow',
    block('h2', 'bf-h2', t('progressFlow')),
    gateList.map(([symbol, id, , label], i) => {
      const state = item.gates[i + 1];
      const done = state === 'confirmed' || state === 'automatic';
      const status = done ? state : state === 'gate' ? 'progressGate' : state === 'skipped' ? 'progressSkip' : 'progressWait';
      return h('div', { key: id, className: 'bf-progress-row', 'data-state': state },
        h('span', { className: 'bf-progress-dot', 'aria-hidden': true }, done ? '✓' : symbol),
        link(t(label), () => navigate(id, item.name)),
        text('bf-muted bf-med', state === 'skipped' ? t('skippedRound') : notes[i]),
        text('bf-small ' + (done ? 'bf-green' : state === 'gate' ? 'bf-warn' : 'bf-muted'), t(status)));
    }));
}

function PhaseCards({ t, item, failed }) {
  const steps = Object.fromEntries(item.steps.map(s => [s.name, s]));
  function row(name, label, groupState = null, number = undefined) {
    number ??= gateList.findIndex(g => g[2] === name) + 1;
    const gate = item.gates?.[number];
    const state = groupState ?? steps[name]?.status;
    const error = name === failed || steps[name]?.tasks?.gave_up > 0;
    const current = gate === 'gate' || state === 'active';
    const done = !current && state === 'done';
    const symbol = current ? '●' : done ? '✓' : '○';
    const labelClass = current ? 'bf-warn bf-weight' : done ? 'bf-secondary' : 'bf-muted';
    const note = gate === 'gate' ? t(gateAt(number)[5]) : ['confirmed', 'automatic', 'skipped'].includes(gate) ? t(gate) : '';
    return h('div', { key: name, className: error ? 'bf-step-error bf-weight' : labelClass },
      (error ? '×' : symbol) + ' ' + (label ?? steps[name]?.title),
      number > 0 && text('bf-smallest ' + (gate === 'confirmed' || gate === 'automatic' ? 'bf-green' : ''),
        ' · ' + gateAt(number)[0] + (note ? ' ' + note : '')));
  }
  const finalState = item.done ? 'done' : item.gate === 6 ? 'active' : 'waiting';
  return block('div', 'bf-stats', phases.map(([phase, ids]) => {
    const error = ids.includes(failed);
    const current = ids.some(id => steps[id]?.status === 'active' || gateAt(item.gate)?.[2] === id);
    const seal = phase === 'phaseAssemble';
    const done = seal ? item.done : ids.every(id => steps[id]?.status === 'done') && !current;
    const started = current || ids.some(id => steps[id]?.status === 'done');
    const style = error ? 'bf-step-error' : done ? 'bf-green' : started ? 'bf-warn' : 'bf-muted';
    return h('section', { key: phase, className: 'bf-card bf-stack bf-phase' + (current ? ' bf-phase-active' : '') },
      block('div', 'bf-phase-head', h('span', null, t(phase)), text(style, t(error ? 'failed' : done ? 'done' : started ? 'inProgress' : 'notStarted'))),
      ...(seal ? [
        row('assemble', t('generateWord'), steps.assemble?.status, 0),
        row('final', t('titleAssemble'), finalState, 6),
        block('div', 'bf-stack bf-dashed bf-review-branch',
          block('div', 'bf-small bf-muted bf-weight', t('reviewOptional')),
          ...reviewSteps.map(name => row(name))),
      ] : ids.map(name => row(name))));
  }));
}

function currentStep(item) {
  const name = gateAt(item?.gate)?.[2];
  const reviewing = item?.review && item.gates?.[5] !== 'skipped';
  return item?.steps?.find(s => s.name === name) ?? item?.steps?.find(s => s.status === 'active')
    ?? item?.steps?.find(s => s.status === 'waiting' && (reviewing || !reviewSteps.includes(s.name)))
    ?? item?.steps?.at(-1);
}

function failedStep(item) {
  if (item.run?.state === 'error') {
    return item.steps.find(s => s.name === item.run.failedStep) ?? item.steps.find(s => s.status === 'active') ?? currentStep(item);
  }
  return item.steps.find(s => s.tasks?.gave_up > 0);
}

function StepActions({ t, item, step, retry, rerun, busy }) {
  return h(Fragment, null,
    btn(t('retryTasks'), () => retry(item, step.name), { className: 'bf-compact', disabled: busy || !step.tasks?.gave_up }),
    btn(t('rerunStep'), () => rerun(item, step.name), { className: 'bf-compact', disabled: busy || step.status === 'waiting' }));
}

function TaskTable({ t, item, tasks, step, actions }) {
  const [expanded, setExpanded] = useState(false);
  const group = tasks?.name === step?.name ? tasks : null;
  const rows = group?.tasks ?? [];
  const completed = rows.filter(task => task.status === 'done').length;
  const isHoles = group?.name === 'holes';
  const priority = task => task.status === 'gave_up' ? 3 : task.status !== 'done' ? 2 : task.holes ? 1 : 0;
  const prioritized = [...rows].sort((a, b) => priority(b) - priority(a));
  const mandatory = prioritized.filter(task => task.status !== 'done');
  const shown = expanded ? prioritized : prioritized.slice(0, Math.max(5, mandatory.length));
  const rest = expanded ? [] : prioritized.slice(shown.length);
  const label = task => task.chapter || task.key.split('/').at(-1);
  if (!step) return null;
  return block('section', 'bf-card bf-table-card',
    block('header', 'bf-row bf-task-title',
      block('h2', 'bf-h3', t('taskTitle', { step: step.title })),
      text('bf-med bf-muted', t('taskComplete', { done: completed, total: rows.length })),
      h('span', { className: 'bf-grow' }),
      actions),
    block('div', 'bf-scroll',
      h('table', { className: 'bf-table bf-task-table' },
        h('thead', null, h('tr', null, ['chapter', 'taskName', 'status', 'seconds', 'holes'].map(key =>
          h('th', { key, scope: 'col' }, t(key))))),
        h('tbody', null, shown.length ? shown.map(task => {
          const waiting = isHoles && item.gate === 4 && task.holes?.count > 0;
          return h('tr', { key: task.key }, h('th', { scope: 'row', className: 'bf-task-id' }, label(task)),
            h('td', null, task.title ?? '—'), block('td', task.status === 'gave_up' ? 'bf-step-error' : waiting ? 'bf-warn' : task.status === 'done' ? 'bf-green' : '',
              t(waiting && task.status === 'done' ? 'shortFill' : task.status)),
            h('td', null, task.seconds == null ? '—' : t('timeCost', { value: task.seconds })),
            block('td', waiting ? 'bf-warn' : '',
              task.holes ? t('holesFields', task.holes) : task.missing ? t('holesCount', { count: task.missing }) : '—'));
        }) : h('tr', null, h('td', { colSpan: 5, className: 'bf-empty' }, t(group ? 'noTasks' : 'loading')))))),
    rest.length > 0 && block('div', 'bf-task-footer',
      link(t('taskFolded', { names: [...new Set(rest.map(label))].join('、') }), () => setExpanded(true),
        { className: 'bf-muted' })));
}

function ProgressFiles({ t, item, views, preview, navigate }) {
  const extra = item.supplemental;
  const files = [
    [item.source?.length > 1 ? t('sourceFiles', { count: item.source.length }) : t('files'),
      item.segments ? t(item.steps.find(s => s.name === 'label')?.status === 'done' ? 'sourceLabeled' : 'sourceMeta', { count: item.segments })
        : item.sourceFile || '—', () => openOriginal(item, preview, navigate)],
    [t('interpretationOutputs'), t('outputCount', { count: views }), () => navigate('interpret', item.name)],
    [t(item.done ? 'finalDocument' : 'draft'), item.written_chapters > 0 ? t('draftCount', { chapters: item.written_chapters, count: countHoles(item.holes) })
      : '—', () => navigate('document', item.name, { jump: 'first' })],
  ];
  return block('section', 'bf-card bf-stack bf-side-card bf-side-files',
    block('h2', 'bf-h3', t('filesHeading')),
    files.map(([title, desc, open], i) => h('div', { key: title, className: 'bf-side-file' },
      pill(i === 1 ? 'MD' : 'W', i === 1 ? '' : 'blue'),
      block('div', 'bf-file-label', block('div', 'bf-med', title), block('div', 'bf-small bf-muted', desc),
        i === 0 && extra?.length > 0 && link(t('supplementalCount', { count: extra.length }), () => extra.length === 1
          ? preview({ folder: 'supplemental', file: extra[0] }) : navigate('files', item.name),
        { className: 'bf-small', title: t('supplementalTypes') })),
      link(t(i === 0 ? 'viewOriginal' : 'view'), open, { className: 'bf-med' }))));
}

function ProgressError({ t, item, step, tasks, actions }) {
  const stopped = item.run.state === 'error';
  const task = !stopped && tasks?.name === step.name && tasks.tasks.find(row => row.status === 'gave_up');
  const reason = stopped ? item.run.recentError : task?.missing ? t('failureMissing', { count: task.missing }) : t('failureUnknown');
  const retries = stopped ? item.run.autoRetries : task && task.attempt - 1;
  return h('section', { className: 'bf-card bf-stack bf-side-card bf-progress-error', role: 'alert' },
    block('div', 'bf-med bf-step-error', h('strong', null, t('stepError', { step: [task?.chapter, step.title].filter(Boolean).join(' ') })),
      (stopped || task) && '（' + t('autoRetries', { count: retries }) + '）'),
    block('div', 'bf-small bf-secondary', stopped || task ? t('failureReason', { reason }) : t('loading')),
    block('div', 'bf-row', actions));
}

function ProgressAside({ t, item, views, navigate, openSession, preview, busy, state, expanded, toggle, error }) {
  const agent = item.meta?.representative?.id === '不委托' ? t('selfSign') : item.agent_name;
  return block('aside', 'bf-stack bf-progress-side',
    block('section', 'bf-card bf-stack bf-side-card',
      block('h2', 'bf-h3', t('progressBidder')),
      block('dl', 'bf-progress-bidder bf-med',
        ...[['progressSubject', item.meta?.bidder], ['agentLabel', agent], ['progressDate', item.bid_date]]
          .map(([key, value]) => h(Fragment, { key }, block('dt', 'bf-muted', t(key)), h('dd', null, value || '—')))),
      link(t('modifyBidder'), () => navigate('bidder', item.name), { className: 'bf-small' })),
    h(ProgressFiles, { t, item, views, navigate, preview }),
    block('section', 'bf-card bf-stack bf-side-card bf-progress-state',
      h('h2', { className: 'bf-row bf-h3', 'data-state': state }, t(state)),
      block('p', 'bf-med bf-muted', t('runNote'), link(t('inChat'), () => !busy && openSession(item), {
        'aria-label': t('chat'), 'aria-disabled': busy, title: t('chat') }), '。'),
      button(t('runDetails'), toggle, { className: 'bf-details-toggle', 'aria-expanded': expanded, 'aria-controls': 'bf-run-details' })),
    error);
}

function RunData({ t, item }) {
  const tasks = item.steps.reduce((total, s) => total + Object.values(s.tasks ?? {}).reduce((a, b) => a + b, 0), 0);
  return block('section', 'bf-card bf-row bf-run-data',
    block('h2', 'bf-h3', t('thisRun')),
    ...[
      ['runStart', formatTime(item.started_at == null ? item.run?.startedAt : item.started_at * 1000)],
      ['lastActivity', formatTime(item.activity_at == null ? null : item.activity_at * 1000)],
      ['tasks', t('eventCount', { tasks, count: item.events ?? 0 })], ['projectSamples', t('sampleUnit', { count: item.samples ?? 0 })],
    ].map(([label, value]) => h('div', { key: label }, text('bf-muted', t(label)), ' ', value)));
}

function Progress({ t, item, tasks, navigate, leaveBlank, run, register, retry, rerun, openSession, preview, busy }) {
  const failure = failedStep(item);
  const step = failure ?? currentStep(item);
  const [expanded, setExpanded] = useState(Boolean(failure));
  const state = item.gate ? 'stoppedAtGate' : item.done ? 'completed' : item.run?.state === 'running' ? 'running'
    : item.run?.state === 'error' ? 'failed' : 'paused';
  const views = item.views?.filter(name => /^0[1-9]-/u.test(name)).length ?? 0;
  const notes = gateDescriptions(t, item, views);
  const actions = h(StepActions, { t, item, step, retry, rerun, busy });
  return block('div', 'bf-progress-columns',
    block('div', 'bf-stack bf-progress-main' + (item.done ? ' bf-progress-complete' : ''),
      h(ProgressStatus, { t, item, notes, navigate, leaveBlank, register, run, busy, state }),
      h(ProgressFlow, { t, item, notes, navigate })),
    h(ProgressAside, { t, item, views, navigate, openSession, preview, busy, state, expanded, toggle: () => setExpanded(!expanded),
      error: failure && h(ProgressError, { t, item, step, tasks, actions }) }),
    h('section', { id: 'bf-run-details', 'aria-label': t('runDetails'), hidden: !expanded },
      expanded && block('div', 'bf-stack',
        h(PhaseCards, { t, item, failed: failure?.name }),
        h(TaskTable, { t, item, step, key: step?.name, tasks, actions }),
        h(RunData, { t, item }))));
}

function Modal({ t, model, close, submit, busy, error }) {
  const [stopRun, setStop] = useState(true);
  const [step, setStep] = useState(model.step ?? model.item?.steps?.[0]?.name ?? '');
  const [result, setResult] = useState(model.item?.meta?.result ?? { kind: 'won', date: '', amount: '', notes: '' });
  const ref = useRef(null);
  useEffect(() => {
    const focus = document.activeElement;
    const form = ref.current;
    form?.focus();
    return () => window.setTimeout(() => { if (focus?.isConnected) focus.focus(); }, 0);
  }, []);
  const archive = model.kind === 'archive';
  const recording = model.kind === 'result';
  const title = archive ? (model.names.length === 1 ? t('archiveSingle', { project: model.labels[0] })
    : t('archiveMany', { count: model.names.length })) : t(recording ? 'registerTitle' : 'rerunTitle');
  function submitForm(event) {
    event.preventDefault();
    if (!busy) submit(archive ? { stopRun } : recording ? result : { step, reselect: model.reselect });
  }
  function handleKeys(event) {
    if (event.key === 'Escape' && !busy) close();
    if (event.key !== 'Tab') return;
    const controls = Array.from(ref.current.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled)'));
    if (!controls.length || (event.shiftKey && [controls[0], ref.current].includes(document.activeElement))
      || (!event.shiftKey && document.activeElement === controls.at(-1))) {
      event.preventDefault();
      (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
    }
  }
  const resultField = (label, key, type = 'text', hint = undefined) => block('label', 'bf-labeled', t(label),
    h('input', { className: 'bf-input', type, required: key === 'date', value: result[key],
      placeholder: hint && t(hint), onChange: event => setResult({ ...result, [key]: event.target.value }) }));
  return block('div', 'bf-overlay',
    h('form', { className: 'bf-dialog bf-stack bf-modal' + (recording ? ' bf-modal-result' : ''), ref, tabIndex: -1,
      role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'bf-modal-title', onSubmit: submitForm, onKeyDown: handleKeys },
    h('h2', { id: 'bf-modal-title' }, title),
    archive ? h(Fragment, null,
      block('div', 'bf-modal-copy', t('archiveAfter')),
      block('div', 'bf-stack bf-modal-copy', ...[1, 2, 3, 4].map(n => h('div', { key: n }, t('archiveNote' + n)))),
      h('label', { className: 'bf-check' }, h('input', { type: 'checkbox', checked: stopRun, onChange: event => setStop(event.target.checked) }),
        t('stopWithArchive')))
      : recording ? h(Fragment, null,
        block('div', 'bf-gate-note bf-muted', [shortName(model.item), model.item.fields?.title, model.item.fields?.code].filter(Boolean).join(' · ')),
        segments(t, 'bidResult', result.kind, resultKinds.map(key => [key, key]), kind => setResult({ ...result, kind })),
        resultField('resultDate', 'date', 'date'), resultField('resultAmount', 'amount', 'text', 'resultAmountHint'),
        resultField('resultNotes', 'notes', 'text', 'resultNotesHint'),
        h('div', { className: 'bf-med bf-muted bf-result-help' }, t('resultHelp')))
        : h(Fragment, null,
          block('label', 'bf-labeled', t('chooseStep'), h('select', { className: 'bf-input', value: step,
            disabled: model.reselect,
            onChange: event => setStep(event.target.value) },
          model.item.steps.map(s => h('option', { key: s.name, value: s.name }, s.title)))),
          block('p', 'bf-med bf-muted', t('rerunHelp'), step === 'rewrite' && (model.reselect || model.item.meta.gates.includes(5)) && t('rerunReviewHelp'))),
    error && h('p', { className: 'bf-alert', role: 'alert' }, error),
    block('div', 'bf-dialog-actions',
      btn(t('cancel'), close, { quiet: true, disabled: busy }),
      h('button', { type: 'submit', className: 'bf-button bf-primary', disabled: busy },
      t(archive ? 'archive' : recording ? 'save' : 'rerunApply')))));
}

const factView = '01-项目概况';
const readViews = [
  [factView, 'factView'], ['06-废标条款', 'rejectView', '废标'], ['02-资格要求', 'qualifyView', '资格'],
  ['08-评分标准', 'scoreView', '评分'], ['03-递交要求', 'deliveryView', '递交'],
  ['04-商务技术要求', 'businessView', '商务技术'], ['05-格式要求', 'formatView', '格式'],
  ['07-履约后果', 'consequenceView', '履约后果'], ['09-待澄清清单', 'clarifyView', '待澄清'],
];
const editTypes = [
  ['事实', 'fact'], ['废标', 'reject'], ['资格', 'qualify'], ['评分', 'score'], ['递交', 'delivery'],
  ['商务技术', 'business'], ['格式', 'format'], ['履约后果', 'consequence'], ['待澄清', 'clarify'], ['无', 'noLabel'],
];
const labelKeys = new Map([...editTypes, ['其他', 'otherLabel'], ['未答', 'unansweredLabel']]);
const factKeys = new Map([
  ['项目名称', 'factName'], ['项目编号', 'factCode'], ['采购人', 'factBuyer'], ['采购方式', 'factMethod'],
  ['预算或最高限价', 'factPrice'], ['包划分', 'factLots'], ['递交截止时间', 'factDeadline'], ['递交方式和地点', 'factDelivery'],
  ['投标保证金', 'factDeposit'], ['履约保证金', 'factPerformanceDeposit'], ['投标有效期', 'factValidity'], ['服务期或交付期', 'factService'],
  ['响应文件组成', 'factComposition'], ['分册要求', 'factVolumes'], ['联系人和电话', 'factContact'],
  ['开标或磋商时间', 'factOpening'], ['采购代理机构', 'factAgency'],
]);
const labelText = (t, type) => labelKeys.has(type) ? t(labelKeys.get(type)) : type;
const factText = (t, field) => factKeys.has(field) ? t(factKeys.get(field)) : field;
const viewText = (t, view) => view === '重点提示' ? view : t(readViews.find(([id]) => id === view)[1]);
const smallButton = (label, action, opts = {}) => btn(label, action, { className: 'bf-compact', ...opts });
const labelPill = key => 'bf-pill' + (key === 'reject' ? ' bf-pill-red' : key === 'qualify' ? ' bf-pill-blue' : '');
const segmentLabel = (t, uid, types) => types.map(type => h('span', {
  key: uid + type, className: labelPill(labelKeys.get(type)),
}, labelText(t, type)));
const evidenceAnchor = id => '#bidflow-evidence-' + encodeURIComponent(id);

function SourceDetails({ t, data, unit, item, mutate, openReadModal, busy }) {
  const [labelEdit, setLabelEdit] = useState(null);
  const pop = useRef(null);
  const trigger = useRef(null);
  const uid = unit.id;
  const chapter = useMemo(() => sourceChapterPath(unit, sourceIndex(data).chapters).slice(-2).join(' · '), [data, unit])
    || t('titleSource');
  const types = data.labels[uid]?.types ?? [];
  useEffect(() => {
    if (!labelEdit) return;
    function dismiss(event) {
      if (event.key === 'Escape' || (event.type === 'pointerdown'
          && !pop.current?.contains(event.target) && !trigger.current?.contains(event.target))) {
        setLabelEdit(null);
        if (event.key === 'Escape') trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', dismiss);
    };
  }, [Boolean(labelEdit)]);
  function assign() {
    const entries = new Set(data.ledger.filter(row => row.refs.includes(uid)).map(row => row.no));
    const chapters = data.output_chapters;
    const assigned = chapters.find(ch => ch.entries.some(no => entries.has(no)));
    openReadModal({
      kind: 'read', method: 'assignSource', item, title: 'assignDialog',
      description: chapter + ' · ' + (unit.text.length > 64 ? unit.text.slice(0, 64) + '…' : unit.text),
      chapters, unit: uid,
      chapter: data.assignments[uid] === 'audit' ? 'audit' : assigned?.id ?? chapters[0]?.id ?? 'audit',
    });
  }
  function chooseType(type) {
    setLabelEdit(old => ({ ...old, types: old.types.includes(type) ? old.types.filter(value => value !== type)
      : type === '无' ? [type] : [...old.types.filter(value => value !== '无'), type] }));
  }
  const noteId = 'bf-source-label-note';
  const labelAction = block('div', 'bf-label-action',
    h('button', { type: 'button', ref: trigger, disabled: busy, 'aria-expanded': Boolean(labelEdit), onClick: () => {
      setLabelEdit(labelEdit ? null : { types: types.filter(type => type !== '未答'), note: data.labels[uid]?.note ?? '' });
    } }, t('correctLabel')),
    labelEdit && h('div', { className: 'bf-read-pop', ref: pop, role: 'dialog',
      'aria-label': t('labelDialog', { chapter }) },
    block('div', 'bf-read-pop-title', t('labelDialog', { chapter })),
    block('div', 'bf-label-row',
      ...[...editTypes, ...(labelEdit.types.includes('其他') ? [['其他', 'otherLabel']] : [])].map(([type, label]) =>
        button(t(label), () => chooseType(type), { key: type, disabled: busy, 'aria-pressed': labelEdit.types.includes(type),
          className: labelPill(label) }))),
    h('label', { htmlFor: noteId }, t('resultNotes')),
    h('input', { id: noteId, className: 'bf-input bf-read-input', placeholder: t('labelNote'),
      value: labelEdit.note, disabled: busy, maxLength: 2000,
      onChange: event => setLabelEdit(old => ({ ...old, note: event.target.value })) }),
    block('div', 'bf-dialog-actions', smallButton(t('cancel'), () => setLabelEdit(null), { disabled: busy }),
      smallButton(t('save'), () => mutate('correctLabel', { unit: uid, ...labelEdit }, () => setLabelEdit(null)),
        { primary: true, disabled: busy || !labelEdit.types.length }))));
  const assignAction = h('span', data.assignable ? null : { title: t('assignLocked'), tabIndex: 0, className: 'bf-assign-locked' },
    smallButton(t('assignUnit'), assign, { disabled: busy || !data.assignable }));
  return block('div', 'bf-interpret-actions bf-label-row',
    text('bf-small bf-muted', chapter), ...segmentLabel(t, uid, types), labelAction, assignAction,
    !data.assignable && text('bf-small bf-muted', t('assignLocked')));
}

function readTable(t, variant, headers, rows) {
  return block('div', 'bf-read-table-wrap', block('table', 'bf-table bf-read-table ' + variant,
    h('thead', null, h('tr', null, headers.map(title =>
      h('th', { key: title, scope: 'col' }, t(title))))),
    h('tbody', null, rows)));
}

function viewCount(data, view) {
  if (view === factView) return Object.keys(data.facts).length;
  return data.views[view].length;
}

function InterpretPage({ t, data, source, item, route, advance, preview, mutate, openReadModal, busy, rpc, active, navigate }) {
  const index = useMemo(() => sourceIndex(source), [source]);
  const [view, setView] = useState(route.view ?? '总览');
  const [query, setQuery] = useState('');
  const overview = view === '总览';
  const score = view === scoreView && data.score;
  const [editing, setEditing] = useState(null);
  const [undo, setUndo] = useState(null);
  const targeted = useRef(null);
  const focus = route.view === view ? route.entry : undefined;
  const checked = data.checked[view];
  const total = readViews.length;
  const verified = readViews.filter(([id]) => data.checked[id]).length;

  const redo = data.redo;
  const isRedoRunning = redo && item.run?.state === 'running';
  const fields = [...new Set([...factKeys.keys(), ...Object.keys(data.facts)])].filter(key => Object.hasOwn(data.facts, key));
  useEffect(() => {
    if (focus && targeted.current) targeted.current.scrollIntoView({ block: 'nearest' });
  }, [focus]);
  function select(id) {
    setView(id);
    setEditing(null);
    setUndo(null);
  }
  const empty = h('tr', { key: 'empty' }, h('td', { colSpan: 3, className: 'bf-empty' }, t('noEntries')));
  const targetProps = id => id === focus ? { ref: targeted, className: 'bf-evidence-target' } : {};
  const noMutation = busy || Boolean(redo);
  const mark = !checked
    ? smallButton(t('markReviewed'), () => mutate('checkInterpret', { view, checked: true }),
      { primary: true, disabled: busy || redo === view })
    : h(Fragment, null, text('bf-small bf-green', t('reviewed')),
      link(t('undoReviewed'), () => { if (!busy && redo !== view) mutate('checkInterpret', { view, checked: false }); },
        { className: 'bf-small', 'aria-disabled': busy || redo === view || undefined }));
  const markdown = smallButton(t('markdownPreview'), () => preview({ file: view + '.md' }),
    { disabled: busy || !data.files.includes(view) });
  const optionalEdit = view === factView && smallButton(t('fieldsEdit'), () =>
    setEditing(Object.fromEntries(fields.map(key => [key, data.facts[key].value]))), { disabled: noMutation || !fields.length });
  const fieldRows = view === factView && fields.map(field => {
    const fact = data.facts[field];
    return h('tr', { key: field, id: evidenceAnchor(field).slice(1), ...targetProps(field) },
      h('th', { scope: 'row' }, factText(t, field)),
      h('td', { className: fact.value === '未找到' && !editing ? 'bf-warn' : undefined },
        editing ? h('input', { className: 'bf-input bf-read-input', 'aria-label': factText(t, field),
          value: editing[field] ?? fact.value, maxLength: 10000,
          onChange: event => setEditing(old => ({ ...old, [field]: event.target.value })) }) : fact.value),
      h('td', null, h(SourceLocations, { t, index, refs: fact.refs, preview })));
  });
  const ledger = data.views[view];
  const ledgerRows = !score && ledger?.map((row, rowIndex) =>
    h('tr', { key: row.no + ':' + rowIndex, id: evidenceAnchor(row.no).slice(1), ...targetProps(row.no) },
      h('td', null, row.no), h('td', null, row.summary), h('td', null, h(SourceLocations, { t, index, refs: row.refs, preview }))));
  function manualRow({ no, refs, types, summary, rerun }) {
    const running = item.run?.state === 'running';
    const disabled = noMutation || running;
    const step = item.steps.find(s => s.name === rerun);
    const cancel = () => setUndo(null);
    return h(Fragment, { key: no }, h('tr', null,
      h('td', null, block('div', 'bf-weight', no, ' · ', types.map(type => labelText(t, type)).join('、')), summary),
      h('td', null, h(SourceLocations, { t, index, refs, preview })),
      h('td', null, smallButton(t('manualUndo'), () => setUndo({ no, rerun }),
        { disabled, title: running ? t('manualPause') : undefined }))),
    undo?.no === no && undo.rerun === rerun && h('tr', null, h('td', { colSpan: 3 },
      block('div', 'bf-read-bar', t('manualImpact', { no }), rerun
        ? text('bf-warn', t('manualRerun', { step: step.title })) : t('manualNoRerun'),
      text('bf-grow', null), smallButton(t('cancel'), cancel, { disabled: busy }),
      smallButton(t('manualConfirm'), () => mutate('undoManual', { entry: no, rerun }, cancel),
        { primary: true, disabled })))));
  }
  function renderView() {
    if (overview) return h(InterpretOverview, { t, data, index, select, preview, navigate, search: key => {
      setQuery(key);
      document.getElementById('q-para')?.focus();
    } });
    const summary = score ? h(ScoreSummary, { score }) :
      t(view === factView ? 'fieldsWithSources' : 'entriesWithSources', { count: viewCount(data, view) });

    return block('div', 'bf-stack',
      block('div', 'bf-row', block('h2', '', viewText(t, view)), text('bf-muted', editing ? t('editingFields') : summary),
        text('bf-grow', null), editing ? h(Fragment, null,
          smallButton(t('cancel'), () => setEditing(null), { disabled: busy }),
          smallButton(t('save'), () => mutate('editFacts', { fields: Object.fromEntries(Object.entries(editing)
            .filter(([key, value]) => value !== data.facts[key]?.value)) }, () => setEditing(null)),
          { primary: true, disabled: noMutation })) : h(Fragment, null, optionalEdit,
          score && score.tables.length === 1 && smallButton('在右侧看原表', () => preview({ unit: score.tables[0].header }), { disabled: busy }),
          markdown, mark)),
      score ? h(ScoreDetails, { score, t, index, preview, focus, targeted, refs: ledger.find(row => row.no === focus)?.refs })
        : view === factView ? readTable(t, 'bf-facts', ['fieldColumn', 'contentColumn', 'basisColumn'],
          fieldRows.length ? fieldRows : [empty])
        : readTable(t, 'bf-entries', ['entryNumber', 'entrySummary', 'basisColumn'], ledgerRows.length ? ledgerRows : [empty]));
  }
  const summary = t('interpretationDone', { ledger: data.ledger_total, total, checked: verified });
  return data.ready ? block('div', 'bf-interpret bf-stack',
    h(GateBar, { item, number: 1, summary },
      btn(t(redo && !isRedoRunning ? 'redoResume' : 'redoOne'),
        () => redo ? mutate('redoInterpret', {}) : openReadModal({ kind: 'read', method: 'redoInterpret',
          item, title: 'redoDialog', description: t('redoScope'), view: overview ? factView : view,
          options: [['重点提示', '重点提示'], ...readViews.map(([id]) =>
            [id, viewText(t, id) + ' · ' + t('entriesCount', { count: viewCount(data, id) })])] }),
        { quiet: true, disabled: busy || item.run?.state === 'running' }),
      item.gate === 1 && btn(t('confirmInterpret'), () => advance(item, 1), { primary: true, disabled: noMutation })),
    redo && block('div', 'bf-small bf-muted', t('redoRunning', { name: viewText(t, redo) })),
    data.redo_error && block('div', 'bf-small bf-red', t('redoIncomplete', { name: viewText(t, data.redo_error) })),
    data.manual.length > 0 && block('section', 'bf-card',
      block('div', 'bf-read-bar', block('h2', 'bf-h3', t('manualLedger')),
        text('bf-small bf-muted', t('entriesCount', { count: data.manual.length }))),
      readTable(t, 'bf-manual', ['entrySummary', 'basisColumn', 'handleColumn'], data.manual.map(manualRow))),
    h(UnitSearch, { rpc, project: item.name, labels: source.labels, query, setQuery, preview, active }),
    block('div', 'bf-interpret-columns',
      h('nav', { className: 'bf-interpret-nav', 'aria-label': t('interpretationOutputs') },
        link('总览', () => select('总览'), { 'aria-current': overview ? 'true' : undefined }),
        block('div', 'bf-read-divider'),
        readViews.map(([id, label, type]) => link(h(Fragment, null,
          text('', t(label)), ['废标', '资格', '评分'].includes(type) && text('bf-small bf-warn', '重点'),
          text('bf-grow', null), data.checked[id] && text('bf-green bf-small', t('reviewed')),
          text('bf-small bf-muted', viewCount(data, id))),
        () => select(id), { key: id, 'aria-current': view === id ? 'true' : undefined, href: evidenceAnchor(id) }))),
      block('main', 'bf-interpret-panel', renderView())))
    : block('div', 'bf-empty', t('noInterpretation'));
}

function ReadDialog({ t, model, close, submit, busy, error }) {
  const redo = model.method === 'redoInterpret';
  const [choice, setChoice] = useState(redo ? model.view : model.chapter);
  const [opinion, setOpinion] = useState('');
  const selection = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    selection.current?.focus();
    return () => previous?.focus();
  }, []);
  const choices = redo ? model.options : [...model.chapters.map(c => [c.id, c.id + ' ' + c.title]), ['audit', t('alreadyAudit')]];
  return h('div', { className: 'bf-overlay', onClick: event => {
    if (!busy && event.target === event.currentTarget) close();
  } }, h('form', { className: 'bf-dialog bf-read-dialog', role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'bf-read-dialog-title',
    onSubmit: event => { event.preventDefault(); if (!busy && (!redo || opinion.trim())) submit(redo
      ? { view: choice, opinion } : { unit: model.unit, chapter: choice }); },
    onKeyDown: event => { if (event.key === 'Escape' && !busy) { event.preventDefault(); close(); } },
  },
  h('h3', { id: 'bf-read-dialog-title' }, t(model.title)),
  block('div', 'bf-read-sub', model.description),
  h('label', { htmlFor: 'bf-read-select' }, t(redo ? 'redoWhich' : 'chapter')),
  h('select', { id: 'bf-read-select', className: 'bf-input bf-read-input', ref: selection, value: choice, disabled: busy,
    onChange: event => setChoice(event.target.value) }, choices.map(([value, label]) => h('option', { key: value, value }, label))),
  redo ? h(Fragment, null,
    h('label', { htmlFor: 'bf-redo-opinion' }, t('redoOpinion')),
    h('textarea', { id: 'bf-redo-opinion', className: 'bf-input bf-read-input bf-read-textarea', required: true,
      maxLength: 4000, disabled: busy, value: opinion, onChange: event => setOpinion(event.target.value) }))
    : h('div', { className: 'bf-read-sub bf-assign-help' }, t('assignHelp')),
  error && h('p', { className: 'bf-alert', role: 'alert' }, error),
  block('div', 'bf-dialog-actions', btn(t('cancel'), close, { quiet: true, disabled: busy }),
    h('button', { className: 'bf-button bf-primary', type: 'submit', disabled: busy || (redo && !opinion.trim()) }, t(redo ? 'redoTitle' : 'confirm')))));
}

function PanelIcon({ size }) {
  return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true,
    stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' },
  h('path', { d: 'M6 3h8l4 4v7M14 3v5h4M6 3v18h6M9 11h6m-6 4h3m1 4 2 2 5-5' }));
}

async function projectSession(ctx, rpc, t, project, signal, lifetimeSignal) {
  const method = project === null ? 'librarySession' : 'session';
  const binding = project === null ? {} : { project };
  const saved = await rpc(method, binding, signal);
  const ws = ctx.workspaces.list.getSnapshot();
  const root = saved.cwd;
  const workspace = ws.items.find(item => item.path === root) ?? await ctx.workspaces.create({ path: root });
  let list = ctx.sessions.list.getSnapshot();
  if (saved.sessionId && !Object.hasOwn(list.byId, saved.sessionId)) {
    await ctx.sessions.refresh();
    signal.throwIfAborted();
    list = ctx.sessions.list.getSnapshot();
    if (list.phase !== 'ready' || list.error) throw new Error(t('sessionUnavailable'));
  }
  const known = saved.sessionId && Object.hasOwn(list.byId, saved.sessionId);
  if (known && (workspace.sessionIds.includes(saved.sessionId) || ws.archivedSessionIds.includes(saved.sessionId))) return saved.sessionId;
  signal.throwIfAborted();
  const id = await ctx.sessions.create({ workspaceId: workspace.workspaceId, agentPreset: 'bidflow',
    ...(known ? { sessionId: saved.sessionId } : {}) });
  // 面板切换后仍保存已创建的会话，避免留下无法复用的空白会话。
  const saving = AbortSignal.any([lifetimeSignal, AbortSignal.timeout(20_000)]);
  return ctx.sessions.using(id, { source: 'bidflow', signal: saving }, async ref => {
    const { session } = await ref.ready;
    const renamed = await session.rename(t('sessionTitle', { project: project === null ? t('资料库') : project }));
    if (!renamed.ok) throw new Error(renamed.error.message);
    const stored = await rpc(method, { ...binding, sessionId: id, expectedSessionId: saved.sessionId }, saving);
    if (!stored.sessionId) throw new Error(t('sessionConflict'));
    return stored.sessionId;
  });
}

async function runProject(rpc, getSession, project, method = 'start') {
  let id;
  if (method === 'start' || method === 'resume') {
    // 首条通知需要已有绑定。会话服务不可用时仍可在项目页运行。
    try { id = await getSession(project); } catch {}
  }
  await rpc(method, { project });
  return id;
}

async function openProjectSession(ctx, getSession, project, signal) {
  return showSession(ctx, await getSession(project), signal);
}

async function showSession(ctx, id, signal) {
  signal.throwIfAborted();
  if (ctx.workspaces.list.getSnapshot().archivedSessionIds.includes(id)) {
    await ctx.uiWorkspace.unarchiveSession(id);
  }
  signal.throwIfAborted();
  ctx.uiWorkspace.openSession(id);
}

function apply(ctx) {
  const lifetime = new AbortController();
  const t = ctx.locale.bind(panel);
  let storage;
  try { storage = window.sessionStorage; } catch {}
  let previewStorage;
  try { previewStorage = window.localStorage; } catch {}
  const previewApi = connectPreview(ctx, t);
  ctx.effect(() => () => lifetime.abort());
  ctx.effect(() => ctx.locale.register(panel, { zh, en: zh }));

  async function request(path, options) {
    let response;
    try {
      response = await fetch(path, options);
    } catch {
      options.signal?.throwIfAborted();
      throw new Error(t('connectionError'));
    }
    const data = await response.json().catch(() => null);
    options.signal?.throwIfAborted();
    if (data?.ok) return data.value;
    throw new Error(data?.error?.message ?? t('requestError', { status: response.status }));
  }

  function rpc(method, payload = {}, signal = lifetime.signal, keepalive = false) {
    return request('api/bidflow/rpc', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ method, payload }), signal, keepalive });
  }

  const pendingSessions = new Map();
  function getSession(project) {
    if (!pendingSessions.has(project)) {
      const signal = lifetime.signal;
      const bind = () => projectSession(ctx, rpc, t, project, signal, signal);
      const locks = window.navigator?.locks;
      const lock = project === null ? 'bidflow-library-session' : 'bidflow-session:' + project;
      const opening = (locks ? locks.request(lock, { signal }, bind) : bind())
        .finally(() => pendingSessions.delete(project));
      pendingSessions.set(project, opening);
    }
    return pendingSessions.get(project);
  }

  async function archiveProject(project, settings) {
    const { sessionId } = await rpc('session', { project });
    const { archivedSessionIds } = ctx.workspaces.list.getSnapshot();
    const archiveSession = sessionId && !archivedSessionIds.includes(sessionId)
      && Object.hasOwn(ctx.sessions.list.getSnapshot().byId, sessionId);
    if (archiveSession) await ctx.uiWorkspace.archiveSession(sessionId, { stopActivity: settings.stopRun });
    try {
      await rpc('archive', { project, ...settings });
    } catch (error) {
      if (archiveSession) await ctx.uiWorkspace.unarchiveSession(sessionId);
      throw error;
    }
  }

  async function restoreProject(project) {
    const { sessionId } = await rpc('session', { project });
    const restoreSession = sessionId && ctx.workspaces.list.getSnapshot().archivedSessionIds.includes(sessionId);
    if (restoreSession) await ctx.uiWorkspace.unarchiveSession(sessionId);
    try {
      return await rpc('restore', { project });
    } catch (error) {
      if (restoreSession) await ctx.uiWorkspace.archiveSession(sessionId, { stopActivity: false });
      throw error;
    }
  }

  function upload(file, signal) {
    return request('api/bidflow/upload', {
      method: 'POST', body: file, signal,
      headers: { 'x-bidflow-filename': encodeURIComponent(file.name), 'content-type': 'application/octet-stream',
        'x-bidflow-upload-mode': 'stage' },
    });
  }

  function libraryRequest(operation, form, signal) {
    return rpc('library', { operation, form }, signal ? AbortSignal.any([lifetime.signal, signal]) : lifetime.signal);
  }

  function sampleRows(steps, signal) {
    return rpc('growthPage', { operation: 'rows', form: { steps } }, AbortSignal.any([lifetime.signal, signal]));
  }

  function libraryUpload(file) {
    return request('api/bidflow/upload', {
      method: 'POST', body: file, signal: lifetime.signal,
      headers: { 'x-bidflow-filename': encodeURIComponent(file.name), 'content-type': 'application/octet-stream',
        'x-bidflow-upload-mode': 'library' },
    });
  }

  function usePolling(interval, identity, refresh, callback) {
    const latest = useRef(callback);
    latest.current = callback;
    useEffect(() => {
      if (!identity) return;
      let requestController;
      let timer;
      let ended = false;
      const visible = () => !ended && !lifetime.signal.aborted && !document.hidden
        && ctx.layout.panelInfo.getSnapshot().activePanelId === panel;
      async function tick() {
        timer = undefined;
        if (!visible() || requestController) return;
        const controller = new AbortController();
        requestController = controller;
        const signal = AbortSignal.any([controller.signal, lifetime.signal, AbortSignal.timeout(20_000)]);
        try {
          await latest.current(signal, controller.signal);
        } finally {
          if (requestController === controller) requestController = undefined;
          if (visible() && !controller.signal.aborted) timer = setTimeout(tick, interval);
        }
      }
      function onVisibility() {
        clearTimeout(timer);
        if (!visible()) {
          requestController?.abort();
          requestController = undefined;
        } else if (!requestController) void tick();
      }
      const unwatch = ctx.layout.panelInfo.subscribe(onVisibility);
      document.addEventListener('visibilitychange', onVisibility);
      onVisibility();
      return () => {
        ended = true;
        clearTimeout(timer);
        requestController?.abort();
        unwatch();
        document.removeEventListener('visibilitychange', onVisibility);
      };
    }, [interval, identity, refresh]);
  }

  const initialNew = () => ({ name: '', bidDate: '', file: null, files: [], owners: {}, added: [], inspected: null, checking: false, subjects: [], representatives: [], subject: '', representative: '',
    gates: [1, 2, 3, 4, 5, 6], open: true });
  const errorText = error => error?.name === 'TimeoutError' ? t('timeout') : error.message;
  function same(old, update) { return JSON.stringify(old) === JSON.stringify(update); }

  function Page() {
    const [route, setRoute] = useState({ page: 'main' });
    const [previews, setPreviews] = useState(emptyTabs);
    const [width, setWidth] = useState(() => previewWidth(previewStorage));
    const [filters, setFilters] = useState(() => filtersFrom(storage));
    const [data, setData] = useState(null);
    const [workspaceData, setWorkspaceData] = useState({});
    const [evaluation, setEvaluation] = useState(null);
    const [status, setStatus] = useState(null);
    const [taskInfo, setTaskInfo] = useState(null);
    const [readInfo, setReadInfo] = useState(null);
    const [readPageError, setReadPageError] = useState('');
    const [model, setModel] = useState(initialNew);
    const [modal, setModal] = useState(null);
    const [libraryModal, setLibraryModal] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [readError, setReadError] = useState('');
    const [refresh, setRefresh] = useState(0);
    const actionActive = useRef(false);
    const scroll = useRef(null);
    const layout = useRef(null);
    const checking = useRef(null);
    const downloadLink = useRef(null);
    const routeRef = useRef(route);
    const beforeLeaveFill = useRef(null);
    const returnToPick = useRef(null);
    const item = status?.name === route.project ? status : null;
    const workspacePage = ['wiki', 'growth'].includes(route.page) ? route.page : '';
    const workspace = workspaceData[workspacePage];
    const writtenPage = ['fill', 'document'].includes(route.page);
    const deliveryPage = ['review', 'assemble', 'volumes'].includes(route.page);
    const readPage = writtenPage || deliveryPage || ['interpret', 'outline', 'bidder', 'pick'].includes(route.page);
    const readKey = readPage ? route.project + ':' + route.page : '';
    const readMark = useRef(null);
    const organizationModal = modal?.kind === 'specifyPick';
    const modalPreview = modal?.kind === 'specifyPick' || modal?.kind === 'outline' && ['move', 'specify'].includes(modal.operation);
    useEffect(() => {
      if (layout.current) layout.current.inert = Boolean(modal) && !modalPreview;
      if (scroll.current) scroll.current.inert = modalPreview;
    }, [modal, modalPreview]);

    function change(changes) {
      setFilters(prev => {
        const next = { ...prev, ...changes };
        rememberFilters(storage, next);
        return next;
      });
    }

    async function navigate(page, project, detail = {}) {
      const previousRoute = routeRef.current;
      const previous = previousRoute.page;
      if (previous === 'fill' && beforeLeaveFill.current) {
        if (!await beforeLeaveFill.current() || routeRef.current !== previousRoute) return;
      }
      const newPages = ['new', 'newFiles', 'flow'];
      if (page === 'new' && !newPages.includes(previous)) setModel(initialNew());
      if (!newPages.includes(page) && checking.current) {
        checking.current.abort();
        checking.current = null;
      }
      const next = { page, project, ...detail };
      if (page !== 'library') returnToPick.current = null;
      const previewScope = value => ['library', 'growth', 'new'].includes(value) ? value : null;
      if (routeRef.current.project !== project || previewScope(previous) !== previewScope(page)) setPreviews(emptyTabs());
      routeRef.current = next;
      setRoute(next);
      setError('');
      setReadError('');
      setReadPageError('');
      setModal(null);
      if (scroll.current) scroll.current.scrollTop = 0;
    }

    usePolling(5000, route.page === 'main' ? 'main' : '', refresh, async (signal, cancelled) => {
      try {
        const received = await rpc('statistics', {}, signal);
        setData(old => same(old, received) ? old : received);
        setReadError('');
      } catch (err) {
        if (!cancelled.aborted && !lifetime.signal.aborted) setReadError(errorText(err));
      }
    });

    usePolling(3000, workspacePage, refresh, async (signal, cancelled) => {
      const page = workspacePage;
      try {
        const empty = Promise.resolve(null);
        const [snapshot, list, run] = await Promise.all([
          rpc(page === 'wiki' ? 'wiki' : 'growthPage', { operation: 'snapshot' }, signal),
          page === 'growth' ? empty : rpc('listProjects', {}, signal),
          rpc('evaluationStatus', {}, signal),
        ]);
        if (cancelled.aborted || routeRef.current.page !== page) return;
        const value = { snapshot, projects: list?.projects ?? [] };
        setWorkspaceData(old => same(old[page], value) ? old : { ...old, [page]: value });
        if (run) setEvaluation(run);
        setReadError('');
      } catch (err) {
        if (!cancelled.aborted && !lifetime.signal.aborted) setReadError(errorText(err));
      }
    });

    usePolling(2000, route.project && [route.project, route.page, route.chapter].join(':'), refresh, async (signal, cancelled) => {
      try {
        const project = route.project;
        const info = { ...await rpc('status', { project }, signal), name: project };
        if (cancelled.aborted || signal.aborted) return;
        setStatus(old => same(old, info) ? old : info);
        const mark = readKey && [readKey, route.chapter, info.version, refresh].join(':');
        if (mark && readMark.current !== mark) {
          try {
            const [value, source] = await Promise.all([
              rpc(route.page, { project, chapter: route.chapter }, signal),
              route.page === 'bidder' ? null : rpc('source', { project }, signal),
            ]);
            if (cancelled.aborted || signal.aborted) return;
            readMark.current = mark;
            setReadInfo(prev => readKey === prev?.key && prev.value.revision > value.revision
              ? prev : { key: readKey, value, source });
            setReadPageError('');
          } catch (err) {
            if (!cancelled.aborted && !lifetime.signal.aborted) setReadPageError(errorText(err));
          }
        } else if (!mark) readMark.current = null;
        const step = route.page === 'progress' && (failedStep(info) ?? currentStep(info));
        if (step) {
          const result = await rpc('tasks', { project, step: step.name }, signal);
          const next = { project, group: result.steps[0] };
          setTaskInfo(old => same(old, next) ? old : next);
        }
        setReadError('');
      } catch (err) {
        if (!cancelled.aborted && !lifetime.signal.aborted) setReadError(errorText(err));
      }
    });

    useEffect(() => {
      if (route.page !== 'new') return;
      const controller = new AbortController();
      const signal = AbortSignal.any([controller.signal, lifetime.signal]);
      rpc('bidders', {}, signal).then(choices => setModel(old => ({ ...old, ...choices, subject: old.subject || choices.subjects[0] || '' })))
        .catch(err => { if (!signal.aborted) setReadError(errorText(err)); });
      return () => controller.abort();
    }, [route.page]);

    async function action(work) {
      if (actionActive.current) return;
      actionActive.current = true;
      setBusy(true);
      setError('');
      try {
        await work();
      } catch (err) {
        if (!lifetime.signal.aborted) setError(errorText(err));
      } finally {
        actionActive.current = false;
        if (!lifetime.signal.aborted) {
          setBusy(false);
          setRefresh(n => n + 1);
        }
      }
    }

    async function chooseFile(files) {
      const [file] = files;
      setPreviews(emptyTabs());
      setModel(old => ({ ...old, bidDate: '' }));
      checking.current?.abort();
      checking.current = null;
      setError('');
      if (files.length === 1 && pdfFileName.test(file.name)) {
        setModel(old => ({ ...old, file, files, inspected: null, checking: false }));
        return;
      }
      if (files.some(f => !/\.(docx?|xlsx?)$/iu.test(f.name) || f.name.startsWith('~$') || !f.size || f.size > 50 * 1024 * 1024)) {
        setModel(old => ({ ...old, file: null, files: [], inspected: null, checking: false }));
        setError(t('fileLimit'));
        return;
      }
      const controller = new AbortController();
      checking.current = controller;
      const signal = AbortSignal.any([controller.signal, lifetime.signal]);
      setModel(old => ({ ...old, file, files, owners: {}, added: [], inspected: null, checking: true }));
      try {
        const tokens = [];
        for (const entry of files) tokens.push((await upload(entry, signal)).token);
        const inspected = await rpc('lots', { tokens }, signal);
        signal.throwIfAborted();
        setModel(old => ({ ...old, inspected, tokens, checking: false,
          bidDate: inspected.recognition.deadline?.time.slice(0, 10) ?? '' }));
      } catch (err) {
        if (!controller.signal.aborted && !lifetime.signal.aborted) {
          setModel(old => ({ ...old, checking: false }));
          setError(errorText(err));
        }
      } finally {
        if (checking.current === controller) checking.current = null;
      }
    }

    const start = (item, method = 'resume') => action(async () => {
      await runProject(rpc, getSession, item.name, method);
    });

    function downloadFile(params, name) {
      const anchor = downloadLink.current;
      if (!anchor) return;
      anchor.href = 'api/bidflow/download?' + new URLSearchParams(params);
      anchor.download = name;
      anchor.click();
    }

    async function downloadFrom(item, file) {
      const value = file ?? (await rpc('exportDraft', { project: item.name })).file;
      downloadFile({ project: item.name, file: value }, value);
    }

    const deliveryRequest = (method, form) => rpc(method, { project: item.name, ...form });
    const exportFile = (kind, file, plan, existing) => action(async () => {
      if (existing) return downloadFile({ project: item.name, file, edition: kind }, file);
      const result = await deliveryRequest('exportDelivery', { kind, plan });
      if (file && !result.files.some(entry => entry.file === file)) throw new Error(t('deliveryChanged'));
      const name = file ?? result.file;
      downloadFile({ project: item.name, file: name, ...(file ? { edition: kind } : {}) }, name);
    });

    const exportDataset = done => action(async () => {
      const result = await rpc('growthExport');
      downloadFile({ dataset: result.ticket }, result.file);
      if (routeRef.current.page === 'growth') done(result);
    });

    const download = (item, file) => action(() => downloadFrom(item, file));
    const openSession = item => action(() => openProjectSession(ctx, getSession, item.name, lifetime.signal));
    async function showPreview(project, options) {
      const signal = lifetime.signal;
      const file = await resolvePreview(rpc, project, options, signal);
      if (!file) throw new Error(t('noWord'));
      if (routeRef.current.project !== project) return;
      const sessionId = await getSession(project);
      signal.throwIfAborted();
      if (routeRef.current.project === project) setPreviews(current => openTab(current, { ...file, sessionId }));
    }
    const preview = (options = {}) => action(() => showPreview(route.project, options));
    const openProjectOriginal = project => action(async () => {
      const info = await rpc('status', { project });
      if (routeRef.current !== route) return;
      if (info.source.length !== 1) return navigate('files', project);
      await navigate('progress', project);
      await showPreview(project, {});
    });

    const previewShared = (page, method, asset, name) => action(async () => {
      const signal = lifetime.signal;
      const path = await rpc(method, asset, signal);
      if (routeRef.current.page !== page) return;
      const sessionId = await getSession(null);
      signal.throwIfAborted();
      if (routeRef.current.page === page) setPreviews(current => openTab(current, {
        path: path.join('/'), name: name ?? path.at(-1), sessionId, protected: page === 'library' && asset.kind !== '模块',
      }));
    });
    async function readLibrary(asset, signal) {
      const path = await rpc('libraryPreview', asset, signal);
      return { path: path.join('/'), sessionId: await getSession(null) };
    }
    const previewLibrary = (asset, name) => previewShared('library', 'libraryPreview', asset, name);
    const previewSample = (row, part) => previewShared('growth', 'growthPreview', { project: row.project, id: row.id, part },
      row.title + ' · ' + t(part === 'question' ? '题目' : '答案'));

    const knowledgeMutation = (operation, form, done) => action(async () => {
      const page = route.page;
      const result = await rpc(operation === 'saveDatasets' ? 'growthPage' : 'wiki', { operation, form });
      if (routeRef.current.page === page) done(result);
    });
    const doEval = id => action(async () => setEvaluation(await rpc('evaluationStart', { id })));
    const restore = project => action(async () => {
      const restored = await restoreProject(project.name);
      change({ tab: restored.done ? 'done' : 'open', page: 1, query: '', chart: '', [filters.mode]: 'all' });
    });
    function saveReadResult(result) {
      setReadInfo(prev => prev?.key === readKey && prev.value.revision <= result.revision ? { ...prev, value: result } : prev);
    }

    const mutate = (method, form, after) => action(async () => {
      const result = await rpc(method, { project: item.name, ...form });
      if (result.volumes || method === 'chooseBidder' || method === 'setPick') saveReadResult(result);
      after?.(result);
    });
    async function passGate(item, number, settings) {
      await rpc('gate', { project: item.name, number, ...settings });
      navigate('progress', item.name);
    }
    const advance = (item, number, settings = {}, after) => action(async () => {
      await passGate(item, number, settings);
      if (after) await after();
    });

    const writtenAction = (method, form, after) => action(async () => {
      const result = await rpc(method, { project: item.name, ...form });
      after?.(result);
    });
    const resumeDraft = (form, after) => action(async () => {
      const result = await rpc('library', { operation: 'resumeDraft', form });
      after(result);
    });
    const saveFill = (form, exiting) => rpc('saveFill', { project: item.name, ...form },
      exiting ? null : lifetime.signal, exiting);
    const leaveBlank = () => action(async () => {
      // 同④的留空保存，带上已有草稿及原值，保存失败时不能放行。
      const { proposed, fields } = await rpc('fill', { project: item.name });
      const expected = Object.fromEntries(fields.filter(row => Object.hasOwn(proposed, row.field)).map(row => [row.field, row.value]));
      await saveFill({ allBlank: true, values: proposed, expected });
      await passGate(item, 4, { review: false });
    });
    const readFill = async () => {
      const data = await rpc('fill', { project: item.name });
      saveReadResult(data);
      return data;
    };
    function reloadFill() {
      setReadInfo(null);
      readMark.current = null;
      setRefresh(n => n + 1);
    }

    function reviseLots(owners, added) {
      void action(async () => {
        const inspected = await rpc('lots', { tokens: model.tokens, owners, added });
        setModel(old => ({ ...old, owners, added, inspected, editLot: false, editVersion: (old.editVersion || 0) + 1 }));
        scroll.current?.scrollTo({ top: 0 });
      });
    }

    function previewUpload({ file, position }) {
      const parts = model.inspected.preview.filter(part => part.file === file);
      setPreviews(current => openTab(current, { path: file, name: file, parts, location: { position } }));
    }

    function createProject(selected, confirmed) {
      const project = model.name.trimStart();
      if (!project || project.startsWith('.') || /[\\/\u0000-\u001f\u007f]/u.test(project) || project === '-h' || project === '--help') {
        setModel(old => ({ ...old, lotPage: false }));
        setError(t('nameInvalid'));
        return;
      }
      if (!model.inspected || !model.subject || !model.representative) return;
      if (!selected && needsLotChoice(model.inspected)) {
        setModel(old => ({ ...old, lotPage: true, editLot: false }));
        scroll.current?.scrollTo({ top: 0 });
        return;
      }
      void action(async () => {
        const created = await rpc('confirmLots', { project, tokens: model.tokens, owners: model.owners, added: model.added,
          selected, confirmed, bidDate: model.bidDate, settings: { bidder: model.subject, gates: model.gates,
            representative: model.representative, version: model.representatives.find(a => a.id === model.representative)?.version } });
        const projects = created.children ?? [created.project];
        navigate('progress', projects[0]);
        const ids = await Promise.all(projects.map(name => runProject(rpc, getSession, name)));
        if (model.open && ids[0]) await showSession(ctx, ids[0], lifetime.signal);
      });
    }

    function archive(names) {
      setError('');
      setModal({ kind: 'archive', names, labels: names.map(name => shortName(
        item?.name === name ? item : data?.projects.find(p => p.name === name) ?? { name })) });
    }
    function rerun(item, step, reselect = false) {
      setError('');
      setModal({ kind: 'rerun', item, step, reselect });
    }
    function register(item) {
      setError('');
      setModal({ kind: 'result', item });
    }
    function saveModal(value) {
      return action(async () => {
        if (modal.kind === 'archive') {
          const results = await Promise.allSettled(modal.names.map(project => archiveProject(project, value)));
          const failed = results.find(result => result.status === 'rejected');
          if (failed) throw failed.reason;
          if (route.page !== 'main') navigate('main');
        } else {
          const settings = modal.kind === 'result' ? { result: value } : value;
          const result = await rpc(modal.method ?? modal.kind, { project: modal.item.name, ...settings,
            ...(modal.revision === undefined ? {} : { revision: modal.revision }) });
          if ((modal.kind === 'outline' && result.volumes) || organizationModal) saveReadResult(result);
        }
        setModal(null);
      });
    }

    const isProject = Boolean(route.project);
    const props = { t, route, navigate, archive, rerun, register, openSession, run: start, download, advance, busy, preview };
    const readProps = { ...props, libraryRequest, item, data: readInfo?.key === readKey ? readInfo.value : null,
      source: readInfo?.source, preview, mutate, openReadModal: next => { setError(''); setModal(next); },
      openOutlineModal: next => { setError(''); setModal({ ...next, kind: 'outline' }); },
      openOrganizationModal: next => { setError(''); setModal(next); } };
    const appBar = h(AppBar, { ...props, globalSearch: query => {
      change({ query, chart: '', [filters.mode]: 'all', page: 1 });
      navigate('main');
    } });
    const inLibrary = route.page === 'library';
    const showingPreview = (isProject || inLibrary || route.page === 'growth' || route.page === 'new') && Boolean(previews.active);
    const activeUnit = showingPreview
      ? previews.tabs.find(tab => tab.id === previews.active)?.location?.unit : null;
    const activeSource = activeUnit && readProps.data && readProps.source;
    const previewUnit = activeSource && activeSource.units.find(unit => unit.id === activeUnit);
    const problem = error || readError || readPageError;
    const messages = !modal && problem && h('p', { className: 'bf-alert', role: 'alert' }, problem);
    let body;
    if (isProject) {
      body = item ? h(Fragment, null,
        block('div', 'bf-project-header', !showingPreview && appBar, h(ProjectHeader, { ...props, item, page: route.page })), messages,
        route.page === 'progress' ? h(Progress, { ...props, item, leaveBlank, key: item.name + '/' + (failedStep(item)?.name ?? ''),
          tasks: taskInfo?.project === item.name ? taskInfo.group : null,
          retry: (item, step) => action(() => rpc('requeue', { project: item.name, step })) })
          : readPage ? (readProps.data
            ? h({ interpret: InterpretPage, outline: OutlinePage, bidder: ProjectSettings, pick: PickPage, fill: FillPage, document: DocumentPage,
              review: ReviewPage, assemble: AssemblePage, volumes: VolumesPage }[route.page],
              { ...readProps, ...(route.page === 'interpret' ? { rpc, active: activeUnit } : {}), ...(deliveryPage ? { runAction: action, request: deliveryRequest, libraryUpload,
                downloadFile, exportFile, error: problem } : {}), ...(route.page === 'fill'
                ? { saveFill, readFill, reloadFill, beforeLeave: beforeLeaveFill, resumeDraft } : {}),
                ...(writtenPage ? { writtenAction, error: problem, download } : {}), key: [route.project, route.page, route.view, route.entry].join(':') })
            : !problem && h('p', { role: 'status', className: 'bf-muted' }, t('loading')))
          : route.page === 'files' ? h(ProjectFiles, { ...props, item })
            : h(Placeholder, { t, page: route.page })) : h(Fragment, null, messages,
        !readError && h('p', { role: 'status', className: 'bf-muted' }, t('loading')));
    } else if (route.page === 'main') {
      body = h(Fragment, null, messages,
        data ? h(Overview, { ...props, data, filters, change, restore })
          : !readError && h('p', { role: 'status', className: 'bf-muted' }, t('loading')));
    } else if (route.page === 'new') {
      body = h(Fragment, null, messages, model.lotPage
        ? h(Lots, { ...props, preview: previewUpload, key: model.editVersion, model, apply: reviseLots, confirm: createProject,
          back: () => setModel(old => ({ ...old, lotPage: false })) })
        : h(NewProject, { ...props, preview: previewUpload, model, setModel, chooseFile, createProject }));
    } else if (inLibrary) {
      body = h(Fragment, null, messages, returnToPick.current && block('div', 'bf-row',
        btn('返回③ 选用材料', returnToPick.current, { disabled: libraryModal })),
      h(LibraryPage, { t, route, navigate, request: libraryRequest,
        upload: libraryUpload, preview: previewLibrary, reader: { readLibrary, api: previewApi, lifetime: lifetime.signal }, registerModal: setLibraryModal }));
    } else if (workspacePage) {
      const shared = { t, busy, error: problem, run: evaluation, doEval, mutate: knowledgeMutation, registerModal: setLibraryModal };
      if (workspace) {
        body = workspacePage === 'wiki' ? h(WikiPage, { ...shared, initialPath: route.path, data: workspace.snapshot,
          projects: workspace.projects, navigate, openProjectOriginal })
          : h(GrowthPage, { ...shared, data: workspace.snapshot, requestRows: sampleRows, preview: previewSample,
            download: exportDataset, initialSize: filters.size });
      } else {
        body = h(Fragment, null, messages, !problem && h('p', { role: 'status', className: 'bf-muted' }, t('loading')));
      }
    } else {
      body = h(Fragment, null, messages, h(Placeholder, { ...props, page: route.page === 'newFiles' ? 'files' : route.page }));
    }

    return h('section', { className: 'bf', lang: 'zh-CN',
      style: modalPreview && showingPreview ? { '--bf-outline-overlay-right': width + '%' } : undefined },
      h('style', null, css + previewCss),
      h('a', { ref: downloadLink, hidden: true }),
      showingPreview && h('div', { className: 'bf-preview-top', inert: libraryModal || undefined }, appBar),
      h('div', { className: 'bf-pv-layout' + (showingPreview ? ' bf-preview-open' : ''), ref: layout },
        h('div', { className: 'bf-scroll-root', ref: scroll },
        block('div', 'bf-shell' + (isProject ? ' bf-shell-project' + (readPage ? ' bf-shell-' + route.page : '') : route.page === 'new' ? (model.lotPage ? ' bf-shell-lots' : ' bf-shell-new')
          : inLibrary ? ' bf-shell-library bf-shell-library-' + (route.tab ?? 'modules')
          : workspacePage ? ' bf-shell-' + workspacePage
          : route.page === 'main' ? ' bf-shell-home' : ' bf-shell-placeholder'),
        block('div', 'bf-frame', !showingPreview && (!isProject || !item)
          && (libraryModal ? h('div', { inert: true }, appBar) : appBar), body))),
        showingPreview && h(PreviewPanel, { t, state: previews, width, setWidth, storage: previewStorage,
          close: () => setPreviews(emptyTabs()), select: id => setPreviews(current => selectTab(current, id)),
          api: previewApi, lifetime: lifetime.signal,
          actions: previewUnit && h(SourceDetails, { ...readProps, key: previewUnit.id, data: activeSource, unit: previewUnit }) })),
      modal?.kind === 'pickUpload' ? h(PickUpload, { t, model: modal, busy, error,
        close: () => { setModal(null); setError(''); }, upload: libraryUpload, request: libraryRequest, run: action,
        visit: (tab, category) => {
          const receipt = { id: modal.entry.id, category, existing: modal.existing };
          readMark.current = null;
          setReadInfo(null);
          returnToPick.current = () => navigate('pick', item.name, { receipt });
          navigate('library', undefined, { tab, subject: modal.bidder.name, record: '' });
        } }) :
      modal && h(organizationModal ? OrganizationDialog : modal.kind === 'outline' ? OutlineDialog : modal.kind === 'read' ? ReadDialog : Modal,
        { t, libraryRequest, model: { ...modal, showingPreview: modalPreview && showingPreview }, preview,
          close: () => { setModal(null); setError(''); }, submit: saveModal, busy, error }));
  }

  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: panel, locale: panel }, Page)));
  ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist', id: panel, order: 10, label: () => t('entry'),
  }, PanelIcon)));
}

export default { inject: ['slots', 'locale', 'sessions', 'workspaces', 'uiWorkspace', 'layout'], apply,
  pageLogic: { NewProject, Lots, ProjectFiles, moveSection, projectGroups, Overview, originLabel, formatTime, filtersFrom, rememberFilters, statistics, paginate, colors, css, projectSession, runProject, openProjectSession,
    previewFormat, resolvePreview, emptyTabs, openTab, selectTab, previewWidth, rememberWidth, locateParagraph, connectPreview,
    viewCount, SourceDetails, InterpretPage, ReadDialog, OutlinePage, OutlineDialog,
    SourceLocations, sourceLocations, sourceIndex, locatePassage, ProjectSettings, PickPage, OrganizationDialog, pickCounts,
    LibraryPage, uploadEach, libraryLocale, WikiPage, GrowthPage, growthGroups, knowledgeLocale,
    ReviewPage, AssemblePage, VolumesPage, moveChapter,
    ProjectHeader, Progress, FillPage, DocumentPage, PersonDialog, personValues, fillSummary, paragraphLabel, tableRecordValues, tableRoleValues, statedRole, writtenLocale, zh } };
