import { MoreMenu } from './MoreMenu.jsx';
import { createElement as h, Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useFillSave } from './useFillSave.js';
import { FinanceCell, FinanceEvidence } from './FinanceFill.jsx';
import { GateBar, gateAt } from './GateBar.jsx';
import { OriginalPositions, originalRows } from './OriginalPositions.jsx';
import { useOtherChoices, OtherChoices } from './SubjectControls.jsx';
import { SourceLocations, sourceIndex, sourceLocations } from './SourceLocations.js';
// clean 只用于标题、批注等说明文字。正文和填写值按原样显示，否则保存时会写回残缺的内容。
import { clean } from './LibraryUI.js';

export const writtenLocale = {
  操作: '操作', 全部: '全部', 章节: '章节', 岗位: '岗位', 姓名: '姓名', 学历: '学历', 职称: '职称',
  从业年限: '从业年限', 履历和业绩概述: '履历和业绩概述',
  投标日期: '投标日期', 项目负责人: '项目负责人', 实施团队: '实施团队', 单位信息: '单位信息',
  手机号: '手机号', 邮箱: '邮箱', 保存: '保存', 取消: '取消', 收起: '收起', 清空: '清空',
  顺延编号: '顺延编号', 按原样: '按原样', 就这样: '就这样', 改写: '改写',
  fillLeft: '只剩 {count} 处要你补', fillOther: '其他待补',
  fillFinish: '完成补填', fillNext: '补填完成，下一步',
  fillDirect: '直接去 {gate} 确认终稿', fillCheck: '先做 {gate} 审查（可选，逐条核对 {total} 条要求）',
  fillRemaining: '未填的 {count} 处会留空并在 Word 里加批注。',
  fillByChapter: '按章节', fillEvidence: '本章原文依据', fillSearch: '搜索字段或原件', fillEmpty: '没有待补信息。',
  fillNoMatch: '没有符合条件的字段。',
  fillReady: '分章写作完成后，这里会显示待补信息。',
  fillProposed: '会话草稿，需确认',
  fillUse: '用在 {number} 章', fillProjectOnly: '每次投标不同，不入资料库',
  fillMoreRoles: '展开其余 {count} 个岗位',
  fillSchoolDepartment: '缺院系，请补充',
  fillCaseCount: '本项目已选业绩中有 {count} 个与此人关联', fillCaseCountUse: '填入',
  fillRoleCount: '{count} 个岗位', fillRoleNumber: '岗位 {number}', fillMoreFields: '其余 {count} 项',
  fillMissingCell: '模板无此项',
  fillStore: '完成补填时存入资料库，下次自动填', fillStorePerson: '同时存入资料库人员',
  fillFromLibrary: '已从企业资料库自动填入', fillSave: '保存修改',
  fillAllBlank: '未填的留空并批注', fillReview: '先做审查（可选）',
  fillUndo: '撤销留空', fillWordOnly: '另有 {count} 处报价和页码在 Word 里处理',
  fillWordBlanks: '在 Word 里处理的已留空表格',
  fillWordPrice: '报价、税率、金额', fillWordOriginal: '插入原件与证明材料', fillWordPage: '页码',
  fillWordJump: '去成品看 ›', fillWordCell: '在 Word 里处理', fillCellInWord: 'Word 中填',
  fillTableSize: '共 {count} 行 · {columns} 列', fillMoreRows: '展开其余 {count} 行',
  fillCellAt: '第 {row} 行 · 第 {column} 列 · {field}',
  fillInvalidated: '“{title}”的正文已变化，{count} 项表格记录已失效，请重新核对行列。',
  fillInvalidatedChapter: '正文已变化，{count} 项表格记录已失效，请重新核对行列。',
  fillPerson: '从人员库选择', fillPeopleEmpty: '本主体暂无可用人员，去资料库添加 ›', fillPersonSearch: '搜索姓名',
  fillPersonApply: '带入本岗位', fillDraftResume: '让 AI 起草履历', fillRedraftResume: '重新起草',
  fillCase: '从业绩库选择', fillCasesEmpty: '本主体暂无可用业绩，去资料库添加 ›', fillCaseSearch: '搜索项目名称',
  fillCaseApply: '带入本项目',
  fillResumeInput: '直接填写，或让 AI 根据资料库起草后再修改', fillAiDraft: 'AI 草稿，需核对',
  writtenReady: '分章写作完成后，这里会显示响应文件草稿。',
  writtenVolumes: '{volumes} 卷 {chapters} 章', writtenToc: '成品章节', writtenOriginal: '原件',
  writtenDownload: '合册下载', writtenPreview: '侧栏预览 Word',
  writtenSaved: '已填', writtenBlank: '待补', writtenOccurrences: '{count} 处',
  writtenEdit: '编辑本章', writtenEditSentence: '修改这句', writtenMarkBad: '标为差样本',
  writtenRewrite: '让 AI 按意见重写…', writtenRewriteChapter: '让 AI 按意见重写本章',
  writtenRewritePart: '让 AI 按意见重写本段', writtenRewriteHelp: '只重写“{title}”这一章，重写前的版本保留，可撤销。意见进入方法论待审。',
  writtenRewritePartHelp: '只改写{range}，重写前的版本保留，可撤销。意见进入方法论待审。',
  writtenRewriteStart: '开始重写', writtenRewriteRunning: '正在重写…', writtenRewriteFailed: '重写未通过校验，可重新提交意见。',
  writtenRewriteResume: '继续重写', writtenUndo: '撤销重写',
  writtenOpinion: '你的意见', writtenBadHelp: '这句作为反例进训练样本，保留当前正文。',
  writtenBadReason: '哪里不好（选填）', writtenBadExample: '如：照抄模板编号，没有顺延',
  writtenBadSubmit: '标记', writtenVerify: '标为已核对', writtenUnverify: '撤销已核对',
  writtenCompare: '原文对照', writtenLedger: '台账条目', writtenSource: '招标原文',
  writtenSourceJump: '在招标原文中定位 ›', writtenSentenceHelp: '点任意一句，才出现修改、重写、原文对照。',
  writtenGoFill: '去补填 ›',
  writtenNoBody: '本章还没有正文。', writtenOriginalBody: '本章为原件，可在侧栏查看 Word。',
  writtenPara: '第 {number} 段', writtenRange: '第 {first}–{last} 段',
  writtenIssues: '只看有问题的段落', writtenWhole: '本章全文', writtenRangeLabel: '显示范围',
  writtenEmpty: '本章没有问题段落。', writtenCurrent: '本章第 {index} / {total} 条',
  writtenPrevious: '上一条问题', writtenNext: '下一条问题',
  writtenFold: '展开', writtenUnfold: '收起',
  writtenSources: '⚑ 批注：{source} · {text}',
  writtenProgram: '检查（程序）', writtenAi: '检查（AI）', writtenReview: '审查',
  writtenWholeFill: '全文 {count} 处一起更新',
  writtenFillNext: '填入，下一条 ›', writtenLeave: '先留空',
  writtenCheckStart: '还没做逐段检查 · 开始检查', writtenCheckProgress: '检查进行中 {done}/{total} 章',
  writtenCheckContinue: '继续逐段检查', writtenCheckRetry: '{count} 章检查未通过校验 · 重试',
  writtenNoPosition: '审查未标出具体段落', writtenWordOnly: '请在 Word 里填写。',
};

const el = (tag, className, ...children) => h(tag, { className }, ...children);
const grow = () => el('span', 'bf-grow');
const title = (t, key, params) => clean(t(key, params));
const teams = '实施团队';
const lead = '项目负责人';
const leadFields = { 项目负责人姓名: '姓名', 学历: '学历', 职称: '职称', 从业年限: '从业年限',
  履历和业绩概述: '履历和业绩概述' };
const isResume = field => /履历|主要经历|工作经历/u.test(field);
const wordLabels = { price: 'fillWordPrice', original: 'fillWordOriginal', page: 'fillWordPage' };
const btn = (label, onClick, { compact = true, primary = false, quiet = false, ...rest } = {}) =>
  h('button', { type: 'button', onClick, className: 'bf-button' + (compact ? ' bf-compact' : '') +
    (primary ? ' bf-primary' : '') + (quiet ? ' bf-quiet' : ''), ...rest }, label);
const link = (label, onClick, extra = {}) => h('button', { type: 'button', className: 'bf-link', onClick, ...extra }, label);
const heading = (tag, value) => el(tag, '', value);
const part = (label, value) => el('span', 'bf-small bf-muted', label, value);
const card = (className, ...children) => el('section', 'bf-card bf-written-card ' + className, ...children);

export function paragraphLabel(t, paras) {
  if (!paras?.length) return t('writtenNoPosition');
  const [first, last] = paras;
  return first === last ? t('writtenPara', { number: first }) : t('writtenRange', { first, last });
}

function Field({ t, row, value, onChange, disabled, label, placeholder, children, multiline = isResume(row.field), ...props }) {
  const field = label ?? clean(row.field);
  if (row.bound) return el('div', 'bf-written-field', el('span', '', field),
    el('span', value ? 'bf-green' : 'bf-warn', value || '保留占位，请在档案或项目设置补齐'));
  return h('label', { className: 'bf-written-field ' + (multiline ? 'bf-written-multiline' : '') },
    h('span', null, field, children),
    h(multiline ? 'textarea' : 'input', { ...props, disabled, value, className: 'bf-written-input'
      + (row.from_library && row.value === value ? ' bf-written-prefilled' : ''), placeholder,
      onChange: event => onChange(event.target.value) }));
}

export function PersonDialog({ t, model, rows, choose, close, navigate, error, others, libraryRequest, bidder, project }) {
  const [query, setQuery] = useState('');
  const cases = model.kind === 'case';
  const choices = useOtherChoices(cases ? 'case' : 'person', libraryRequest, project);
  const other = choices.owner !== null;
  if (other) rows = choices.rows ?? [];
  return h(WrittenDialog, { t, label: t(cases ? 'fillCase' : 'fillPerson'), close, error },
    bidder && el('p','bf-muted','投标人　' + bidder.name),
    others?.length > 0 && link(other ? '返回本主体候选' : '添加其他主体的资料',()=>{
      choices.change(other ? null : '');setQuery('');
    }),
    other && h(OtherChoices,{others,choices,change:id=>{choices.change(id);setQuery('');}}),
    rows.length === 0 ? !other && link(t(cases ? 'fillCasesEmpty' : 'fillPeopleEmpty'),
      () => navigate('library', undefined, { tab: cases ? 'cases' : 'people', subject:bidder?.name }))
      : h(Fragment, null,
        h('input', { className: 'bf-written-input', value: query, type: 'search', placeholder: t(cases ? 'fillCaseSearch' : 'fillPersonSearch'),
          'aria-label': t(cases ? 'fillCaseSearch' : 'fillPersonSearch'), onChange: event => setQuery(event.target.value) }),
        el('div', 'bf-written-people', rows.filter(person => (cases ? person.fields.项目名称 : person.name).includes(query.trim())).map(person =>
          h('div', { key: person.name, className: 'bf-row' },
            el('span', 'bf-weight', clean(cases ? person.fields.项目名称 : person.name)), part('', (cases
              ? [person.fields.甲方全称, person.fields.签订日期, person.fields.合同内容, person.warning]
              : [person.fields.学历, person.fields.职称, person.fields.从业年限]).filter(Boolean).map(clean).join(' · ')), grow(),
            btn(other ? '加入本项目' : t(cases ? 'fillCaseApply' : 'fillPersonApply'), () => choose(model.role, person)))))));
}

function WrittenDialog({ t, label, close, error, children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const node = ref.current;
    if (!node.open) node.showModal();
  }, []);
  return h('dialog', { ref, className: 'bf-dialog bf-written-dialog', 'aria-labelledby': id,
    onCancel: event => { event.preventDefault(); close(); },
    onClick: event => { if (event.target === event.currentTarget) close(); } },
  h('section', null, h('h3', { id }, label), children, error && el('p', 'bf-alert', error)));
}

export function personValues(person, fields, available) {
  const values = {};
  for (const [field, label] of Object.entries(fields)) {
    if (!available.has(field)) continue;
    const value = label === '履历和业绩概述' ? person.bio : person.fields[label];
    if (value) values[field] = value;
  }
  return values;
}

const draftValue = (row, values) => values[row.field] ?? row.value;
function isOutstanding(row, values, undo) {
  return !(row.blank && !undo.includes(row.field)) && (row.word_only || !draftValue(row, values).trim());
}

const tableSlots = rows => rows.flatMap(row => row.cells.flatMap(cell => cell.slots));
const cellState = (slot, edits) => ({
  value: edits[slot.id]?.value ?? slot.value,
  blank: edits[slot.id]?.blank ?? slot.blank,
});

export function fillSummary(data, values = {}, undo = [], tableEdits = {}, originalEdits = {}) {
  const chapters = new Map(data.chapters.map(chapter => [chapter.id, 0]));
  let count = 0;
  let word = 0;
  const byWord = new Map();
  function add(cid, amount, category) {
    if (!category) {
      chapters.set(cid, (chapters.get(cid) ?? 0) + amount);
      count += amount;
      return;
    }
    if (category !== 'original') word += amount;
    if (!byWord.has(category)) byWord.set(category, new Map());
    const list = byWord.get(category);
    list.set(cid, (list.get(cid) ?? 0) + amount);
  }
  for (const row of data.fields) {
    if (!isOutstanding(row, values, undo)) continue;
    for (const [cid, amount] of Object.entries(row.chapters)) add(cid, amount, row.word);
  }
  for (const table of data.tables ?? []) {
    for (const slot of tableSlots(table.rows)) {
      const state = cellState(slot, tableEdits);
      if (state.blank || state.value.trim()) continue;
      add(table.chapter, 1, slot.word);
    }
  }
  const originals = originalRows(data, originalEdits, tableEdits);
  for (const row of originals) if (row.pending) add(row.p.chapter, 1);
  return { chapters, count, word, byWord, originals };
}

const personnelAliases = {
  专业职称: '职称', 工作年限: '从业年限', 工作经验: '从业年限', 从业经验: '从业年限',
  专业名称: '专业', 所学专业: '专业', 毕业时间: '毕业年份', 学校: '毕业学校', 毕业院校: '毕业学校',
};
const caseAliases = {
  名称: '项目名称', 委托人名称: '甲方全称', 委托单位名称: '甲方全称', 委托单位: '甲方全称', 客户名称: '甲方全称',
  合同签订日期: '签订日期', 签订时间: '签订日期', 项目编号: '合同编号',
  项目类型: '合同内容', 项目概况说明: '合同内容', 项目概况: '合同内容',
};

const separator = '[、,，/／]';
const schoolAndYear = new RegExp('^毕业[学院]校' + separator + '院系' + separator + '(?:毕业)?时间$', 'u');
const caseCount = /^(?:类似|同类)(?:项目)?业绩(?:数量|个数)$/u;
const positionLabel = /^(?:岗位|岗位名称|项目岗位|拟任本项目职务|拟在本项目任职|拟在本项目担任中?职务)$/u;
const dutyLabel = /^(?:在)?本项目(?:拟)?承担的?任务[和及与、]角色$/u;
const plainLabel = label => label.replace(/[\s*]/gu, '');

function recordValue(kind, label, record) {
  const key = plainLabel(label);
  const { fields } = record;
  if (fields[key]) return fields[key];
  if (kind === 'person') {
    if (record.details?.[key]) return record.details[key];
    if (key.endsWith('姓名')) return fields.姓名;
    if (schoolAndYear.test(key)) return fields.毕业学校 && fields.毕业年份 && fields.毕业学校 + ' · ' + fields.毕业年份;
    if (/^学历(?:和|及|[\/／])专业$/u.test(key)) return [fields.学历, fields.专业].filter(Boolean).join(' / ');
    if (isResume(key) || key === '履历和业绩') return record.bio?.trim();
    if (/^职务[\/／]?职称$/u.test(key)) return [fields.职务, fields.职称].filter(Boolean).join(' / ');
    if (/^(?:拥有的)?执业资格$|所获荣誉\/证书/u.test(key)) {
      return (record.certificates ?? []).map(cert => cert.名称).filter(Boolean).join('、');
    }
    if (key === '执业资格证书编号') return (record.certificates ?? []).map(cert => cert.编号).filter(Boolean).join('、');
    return fields[personnelAliases[key]];
  }
  const field = key.replace(/^(?:类似|同类)项目[一二三四五六七八九十\d]+/u, '');
  if (/^服务(?:期|日期)$/u.test(field)) return [fields.服务期开始, fields.服务期结束].filter(Boolean).join(' 至 ');
  if (/项目名称$/u.test(field)) return fields.项目名称;
  if (/^(?:委托单位及联系电话|委托人及联系电话)$/u.test(field)) {
    return [fields.甲方全称, fields.甲方联系人, fields.甲方电话].filter(Boolean).join(' · ');
  }
  return fields[caseAliases[field]] || fields[field];
}

export function tableRecordValues(kind, rows, record) {
  const values = {};
  for (const row of rows) {
    for (const cell of row.cells) {
      const editable = cell.slots.filter(slot => !slot.word && !slot.bound);
      for (const slot of editable) {
        const header = cell.label.replace(/[\s*]/gu, '');
        if (kind === 'case' && /^合同(?:金额|价款|价格|价)(?:[（(](?:人民币)?万?元[）)])?$/u.test(header)) {
          const yuan = record.fields.合同金额;
          if (yuan) {
            const [whole, fraction = ''] = yuan.split('.');
            const digits = (whole + fraction.padEnd(2, '0')).padStart(7, '0');
            values[slot.id] = header.includes('万元') ? (digits.slice(0, -6).replace(/^0+(?=\d)/u, '') + '.' +
              digits.slice(-6)).replace(/0+$/u, '').replace(/\.$/u, '') : yuan;
          }
          continue;
        }
        const value = recordValue(kind, slot.field, record)
          || (editable.length === 1 && recordValue(kind, cell.label, record));
        if (value) values[slot.id] = value;
      }
    }
  }
  return values;
}

// 只认表里写明的岗位。用户自己填过的单元格不改。
export function tableRoleValues(rows, role, edits, placed) {
  const values = {};
  if (!role) return values;
  for (const cell of rows.flatMap(row => row.cells)) {
    const editable = cell.slots.filter(slot => !slot.word && !slot.bound);
    for (const slot of editable) {
      const labels = [slot.field, ...(editable.length === 1 ? [cell.label] : [])].map(plainLabel);
      if (labels.some(label => positionLabel.test(label) || dutyLabel.test(label))
        && (placed(slot) || !cellState(slot, edits).value)) values[slot.id] = role;
    }
  }
  return values;
}

const fillableTable = table => tableSlots(table.rows).some(slot => !slot.word);
const longTableText = /履历|业绩概述|项目描述|项目概况|承担.*(?:工作|任务)|主要工作|主要经历|工作经历|合同内容|服务内容|条件说明|响应内容说明/u;
const profileFields = ['姓名', '学历', '职称', '从业年限', '履历和业绩概述'];
const teamFields = ['姓名', '职称'];
const nameKey = '姓名';
const resumeKey = '履历和业绩概述';

function personnelField(label) {
  const key = plainLabel(label);
  if (key.endsWith('姓名')) return nameKey;
  if (/^学历(?:和|及|[\/／])专业$/u.test(key)) return '学历';
  if (/^职务[\/／]?职称$/u.test(key)) return '职称';
  if (isResume(key) || key === '履历和业绩') return resumeKey;
  if (positionLabel.test(key)) return '岗位';
  return personnelAliases[key] ?? key;
}

function personnelRecord(table, rows) {
  const entries = rows.flatMap(row => row.cells.flatMap((cell, column) => (cell.slots.length ? cell.slots : [null]).map(slot => ({
    table, row, cell, column, slot,
    label: cell.label || slot?.field || '',
    field: slot && (cell.slots.length > 1 || profileFields.includes(personnelField(slot.field)) || personnelField(slot.field) === '岗位')
      ? personnelField(slot.field) : personnelField(cell.label || slot?.field || ''),
  }))));
  return { sources: [{ table, rows }], entries, number: rows[0].number };
}

function personnelTables(tables) {
  const result = tables.map(table => {
    const leaders = [], members = [];
    if (table.vertical) members.push(personnelRecord(table, table.rows.filter(row => row.number)));
    else {
      let isLead = false;
      for (const row of table.rows) {
        if (row.number === null) isLead = /(?:^|[、.．）)])\s*项目负责人(?:简历|情况)?(?:$|[\s（(:：])/u.test(row.cells[0].text);
        else (isLead ? leaders : members).push({ ...personnelRecord(table, [row]), lead: isLead });
      }
    }
    return { table, leaders, members };
  });
  // 同章的负责人简历可以补齐组成表缺少的字段，每个输入仍按自己的表格位置保存。
  for (const group of result) {
    if (!group.table.vertical || !/项目负责人.*简历/u.test(group.table.label)) continue;
    const record = group.members[0];
    if (!record.entries.some(entry => entry.slot?.field === '项目负责人姓名')) continue;
    const candidates = result.filter(other => other.table.chapter === group.table.chapter).flatMap(other => other.leaders);
    if (candidates.length !== 1) continue;
    const person = candidates[0];
    person.sources.push(...record.sources);
    person.entries.push(...record.entries);
    group.members = [];
  }
  return result;
}

function primaryEntry(person, field) {
  return person.entries.find(entry => entry.field === field && (entry.slot ? !entry.slot.word : entry.cell.text));
}

function roleName(t, person) {
  const position = primaryEntry(person, '岗位');
  const name = primaryEntry(person, nameKey)?.slot?.field;
  return clean(position && !position.slot ? position.cell.text : name?.replace(/姓名$/u, ''))
    || t('fillRoleNumber', { number: person.number });
}

// 写进标书的岗位只取表内明确内容，不用界面上的“岗位 N”。
export function statedRole(person, edits) {
  const positions = person.entries.filter(entry => entry.field === '岗位');
  const fixed = positions.find(entry => !entry.slot && entry.cell.text);
  if (fixed) return clean(fixed.cell.text);
  const filled = positions.find(entry => entry.slot && cellState(entry.slot, edits).value);
  if (filled) return cellState(filled.slot, edits).value;
  const named = positions.find(entry => entry.slot && !/岗位|职务|任职|角色|名称|填/u.test(entry.slot.field));
  if (named) return clean(named.slot.field);
  if (person.lead) return lead;
  const role = plainLabel(primaryEntry(person, nameKey)?.slot?.field ?? '').replace(/姓名$/u, '');
  return /^(?:拟?投入|项目|团队|拟派)*(?:人员|成员)?$/u.test(role) ? '' : clean(role);
}

function visibleRows(table, showAll) {
  if (showAll || table.row_count <= 3) return table.rows;
  return table.rows.slice(0, table.rows.findIndex(row => row.number === 3) + 1);
}

function TableCellField({ ui, entry, label = '', ariaLabel, multiline, placeholder }) {
  const { t, edits, update, disabled, drafted } = ui;
  const { table, row, cell, column, slot } = entry;
  if (!slot) return el('span', 'bf-muted', cell.text);
  const state = cellState(slot, edits);
  const undo = state.blank && link(t('fillUndo'), event => {
    event.preventDefault();
    update(table, slot, { blank: false });
  }, { disabled, className: 'bf-written-undo' });
  if (slot.word) return el('div', 'bf-small bf-muted', label && label + ' · ', t('fillCellInWord'), ' ', undo);
  return h(Field, { t, row: slot, label, value: state.value, disabled, multiline, placeholder, name: slot.id,
    'aria-label': ariaLabel ?? t('fillCellAt', { row: row.number, column: column + 1, field: clean(slot.field) }),
    onChange: value => update(table, slot, { value, blank: false }) },
  drafted[slot.id] && el('span', 'bf-warn', label && ' · ', t('fillAiDraft')), undo);
}

function FillTable({ table, ui, empty, navigate, searching }) {
  const { t, disabled, choose } = ui;
  const financial = 'financeOff' in table;
  const [expanded, setExpanded] = useState(financial);
  const [selected, select] = useState('');
  const cases = table.kind === 'case';
  const rowPicker = rows => h(Fragment,null,link(t('fillCase'), () => choose([{ table, rows }]), { disabled }),
    ui.placement([{ table, rows }]));
  const columns = table.columns + Number(cases && !table.vertical);
  const longColumns = table.headers.map(header => longTableText.test(header));
  const show = visibleRows(table, expanded || searching);
  const active = selected && tableSlots(show).find(slot => slot.finance && slot.id === selected);
  const renderedRows = show.map((row, i) => {
    if (row.number === null) return h('tr', { key: i, className: 'bf-fill-group-row' },
      h('th', { colSpan: columns }, clean(row.cells[0].text)));
    const cells = row.cells.map((cell, column) => {
      const multiline = longColumns[column] || longTableText.test(cell.label);
      return h('td', { key: column, className: multiline ? 'bf-fill-long-column' : undefined },
        cell.slots.length ? h(Fragment, null,
          cell.slots.some(slot => !slot.word) && cell.text !== '【' + cell.slots[0].field + '】' && part('', cell.text),
          cell.slots.map(slot => slot.finance ? h(FinanceCell, { key: slot.id, ui, table, slot,
            label: t('fillCellAt', { row: row.number, column: column + 1, field: clean(slot.field) }),
            selected: selected === slot.id, select: () => select(slot.id) })
            : h(TableCellField, { key: slot.id, ui, entry: { table, row, cell, column, slot },
            label: cell.slots.length > 1 ? clean(slot.field) : '', multiline: multiline || longTableText.test(slot.field) }))
        ) : cell.text);
    });
    return h('tr', { key: i }, cells, cases && !table.vertical && h('td', { className: 'bf-fill-table-tools' },
      tableSlots([row]).some(slot => !slot.word) && rowPicker([row])));
  });
  return card('bf-fill-table-card',
    el('div', 'bf-written-heading', heading('h2', clean(table.title + ' · ' + table.label)),
      part('', t('fillTableSize', { count: table.row_count, columns: table.columns })),
      financial && !table.financeOff && part('', '点选单元格查看取数详情'),
      financial && grow(),
      financial && h('label', { className: 'bf-written-checkbox' },
        h('input', { type: 'checkbox', role: 'switch', checked: ui.financeOff[table.id]?.off ?? table.financeOff,
          disabled: ui.locked, onChange: event => { select(''); ui.toggleFinance(table, event.target.checked); } }),
        '这张表不自动填', ui.financeOff[table.id] && !ui.locked && '（保存后生效）'),
      cases && table.vertical && rowPicker(table.rows),
      cases && empty && link(t('fillCasesEmpty'), () => navigate('library', undefined, { tab: 'cases', subject:ui.subject }))),
    el('div', 'bf-written-table-scroll', h('table', { className: 'bf-table bf-written-table bf-fill-table' },
      table.headers.length > 0 && h('thead', null, h('tr', null,
        table.headers.map((name, i) => h('th', { key: i, scope: 'col',
          className: longColumns[i] ? 'bf-fill-long-column' : undefined }, clean(name))),
        cases && !table.vertical && h('th', { scope: 'col', 'aria-label': t('fillCase') }))),
      h('tbody', null, renderedRows))),
    active && h(FinanceEvidence, { ui, table, slot: active }),
    !searching && table.row_count > 3 && link(expanded ? t('收起') + ' ▴' : t('fillMoreRows', { count: table.row_count - 3 }) + ' ▾',
      () => setExpanded(value => !value), { 'aria-expanded': expanded }));
}

function PersonTableField({ ui, entry, label, ariaLabel, multiline, placeholder }) {
  return entry ? h(TableCellField, { ui, entry, label, ariaLabel, multiline, placeholder })
    : h('div', { className: 'bf-written-field' }, label && el('span', '', label),
      el('span', 'bf-fill-missing-cell bf-small bf-muted', ui.t('fillMissingCell')));
}

function remainingPersonEntries(person, shown) {
  return person.entries.filter(entry => entry.slot && !shown.includes(entry));
}

function fieldHint(entry, person, ui) {
  const { t, edits, disabled, update, selectedCases } = ui;
  const labels = [entry.slot.field, entry.label].map(plainLabel);
  const { value } = cellState(entry.slot, edits);
  if (labels.some(label => schoolAndYear.test(label))) {
    return /^[^·]+ · \d{4}$/u.test(value) && el('div', 'bf-small bf-warn', t('fillSchoolDepartment'));
  }
  if (!labels.some(label => caseCount.test(label))) return null;
  const { count, source } = selectedCases(person);
  return count > 0 && value !== String(count) && el('div', 'bf-small bf-muted', t('fillCaseCount', { count }), ' ',
    link(t('fillCaseCountUse'), () => update(entry.table, entry.slot, { value: String(count), blank: false, source }), { disabled }));
}

function PersonExtraFields({ entries, person, ui }) {
  return el('div', 'bf-written-fields bf-fields-two bf-fill-extra-fields', entries.map(entry => {
    const source = entry.table !== person.sources[0].table ? entry.table.label + ' · ' : '';
    const label = clean(source + (entry.cell.slots.length > 1 ? entry.slot.field : entry.label));
    const field = h(TableCellField, { key: entry.slot.id, ui, entry, label,
      multiline: longTableText.test(entry.label) || longTableText.test(entry.slot.field) });
    const hint = entry.slot.word ? null : fieldHint(entry, person, ui);
    return hint ? el('div', '', field, hint) : field;
  }));
}

function tablePersonName(person, edits) {
  const name = primaryEntry(person, nameKey);
  return (name?.slot ? cellState(name.slot, edits).value : name?.cell.text)?.trim();
}

function ResumeButtons({ person, ui }) {
  const { t, edits, disabled, drafted, aiResume, update, clearDraft } = ui;
  const resume = primaryEntry(person, resumeKey);
  if (!resume?.slot) return null;
  return h(Fragment, null,
    btn(t(drafted[resume.slot.id] ? 'fillRedraftResume' : 'fillDraftResume'), () => aiResume(person, resume),
      { disabled: disabled || !tablePersonName(person, edits) }),
    drafted[resume.slot.id] && btn(t('清空'), () => {
      update(resume.table, resume.slot, { value: '', blank: false });
      clearDraft(resume.slot.id);
    }, { disabled }));
}

function PersonPickerEmpty({ ui }) {
  return ui.emptyPeople && link(ui.t('fillPeopleEmpty'), () => ui.navigate('library', undefined, { tab: 'people', subject:ui.subject }));
}

function LeadTablePerson({ person, ui, searching }) {
  const { t, edits, disabled, choose, storePerson } = ui;
  const [expanded, setExpanded] = useState(false);
  const fields = profileFields.map(field => primaryEntry(person, field));
  const resume = fields.at(-1);
  const remaining = remainingPersonEntries(person, fields);
  const showExtra = expanded || searching;
  return card('bf-fill-lead bf-fill-table-card',
    el('div', 'bf-written-heading', heading('h2', t(lead)),
      part('', t('fillUse', { number: new Set(person.sources.map(({ table }) => table.chapter)).size })),
      grow(), btn(tablePersonName(person, edits) ? '更换' : t('fillPerson'), () => choose(person.sources, statedRole(person, edits)), { disabled })),
    ui.placement(person.sources),
    h(PersonPickerEmpty, { ui }),
    el('div', 'bf-written-fields bf-fields-four', fields.slice(0, -1).map((entry, i) => h(PersonTableField, {
      key: profileFields[i], ui, entry, label: t(profileFields[i]), ariaLabel: t(profileFields[i]),
    }))),
    h(PersonTableField, { ui, entry: resume, label: t(resumeKey), ariaLabel: t(resumeKey),
      multiline: true, placeholder: t('fillResumeInput') }),
    el('div', 'bf-row', h(ResumeButtons, { person, ui }), storePerson(person)),
    remaining.length > 0 && link(showExtra ? t('收起') + ' ▴' : t('fillMoreFields', { count: remaining.length }) + ' ▾',
      () => setExpanded(value => !value), { 'aria-expanded': showExtra }),
    showExtra && remaining.length > 0 && h(PersonExtraFields, { entries: remaining, person, ui }));
}

function TeamTableRow({ person, ui, searching }) {
  const { t, edits, disabled, choose, storePerson } = ui;
  const [expanded, setExpanded] = useState(false);
  const role = roleName(t, person);
  const fields = teamFields.map(field => primaryEntry(person, field));
  const position = primaryEntry(person, '岗位');
  const remaining = remainingPersonEntries(person, [...fields, position]);
  const showExtra = expanded || searching;
  return h(Fragment, null,
    h('tr', { className: 'bf-fill-team-role' },
      h('th', { scope: 'row' },
        position?.slot ? h(TableCellField, { ui, entry: position, ariaLabel: t('岗位') }) : role,
        ui.placement(person.sources)),
      fields.map((entry, i) => h('td', { key: teamFields[i] },
        h(PersonTableField, { ui, entry, ariaLabel: role + t(teamFields[i]) }), i === 0 && storePerson(person))),
      h('td', null, link(tablePersonName(person, edits) ? '更换' : t('fillPerson'), () => choose(person.sources, statedRole(person, edits)), { disabled }),
        remaining.length > 0 && link(
        showExtra ? t('收起') + ' ▴' : t('fillMoreFields', { count: remaining.length }) + ' ▾',
        () => setExpanded(value => !value), { 'aria-expanded': showExtra }))),
    showExtra && remaining.length > 0 && h('tr', null, h('td', { colSpan: 4 },
      h(PersonExtraFields, { entries: remaining, person, ui }), h(ResumeButtons, { person, ui }))));
}

function TeamTablePeople({ table, members, ui, searching }) {
  const { t } = ui;
  const [expanded, setExpanded] = useState(false);
  const show = expanded || searching ? members : members.slice(0, 3);
  const more = !searching && members.length > 3 && h('tr', null, h('td', { colSpan: 4 },
    link(expanded ? t('收起') + ' ▴' : t('fillMoreRoles', { count: members.length - 3 }) + ' ▾',
      () => setExpanded(value => !value), { 'aria-expanded': expanded })));
  return card('bf-fill-team',
    el('div', 'bf-written-heading', heading('h2', table.vertical && clean(table.label) ? clean(table.label) : t(teams)),
      part('', [t('fillRoleCount', { count: members.length }), t('fillUse', { number: 1 })].join(' · '))),
    h(PersonPickerEmpty, { ui }),
    el('div', 'bf-written-table-scroll', h('table', { className: 'bf-table bf-written-table bf-fill-team-table' },
      h('thead', null, h('tr', null, ['岗位', ...teamFields, '操作'].map(label => h('th', { key: label, scope: 'col' }, t(label))))),
      h('tbody', null, show.map(person => h(TeamTableRow, { key: person.number, person, ui, searching })), more))));
}

function WordTreatment({ t, count, byWord, data, jump }) {
  if (!count) return null;
  return h('details', { className: 'bf-fill-word' },
    h('summary', { className: 'bf-link' }, t('fillWordOnly', { count })),
    ['price', 'page'].filter(key => byWord.has(key)).map(key => {
      const chapters = byWord.get(key);
      const amount = [...chapters.values()].reduce((sum, value) => sum + value, 0);
      return h('section', { key }, el('strong', '', t(wordLabels[key]), ' · ', t('writtenOccurrences', { count: amount })),
        data.chapters.filter(ch => chapters.has(ch.id)).map(ch => h('div', { key: ch.id, className: 'bf-fill-word-chapter' },
          part('', clean(ch.title)), part('', t('writtenOccurrences', { count: chapters.get(ch.id) })),
          link(t('fillWordJump'), () => jump(ch.id, key)))));
    }));
}

function HiddenTableBlanks({ t, tables, edits, disabled, restore }) {
  const rows = tables.filter(table => !fillableTable(table)).map(table => ({
    table, blanks: tableSlots(table.rows).filter(slot => cellState(slot, edits).blank),
  })).filter(row => row.blanks.length);
  return rows.length > 0 && h('details', { className: 'bf-fill-word' },
    h('summary', { className: 'bf-link' }, t('fillWordBlanks')),
    rows.map(({ table, blanks }) => h('div', { key: table.id, className: 'bf-fill-word-chapter' },
      part('', clean(table.title + ' · ' + table.label)), part('', t('writtenOccurrences', { count: blanks.length })),
      link(t('fillUndo'), () => restore(table, blanks.map(slot => [slot, { blank: false }])), { disabled }))));
}

function ChapterEvidence({ t, source, chapter, preview }) {
  const refs = useMemo(() => {
    const entries = source.output_chapters.find(row => row.id === chapter)?.entries;
    if (!entries?.length) return [];
    const ledger = new Map(source.ledger.map(row => [row.no, row.refs]));
    return entries.flatMap(no => ledger.get(no) ?? []);
  }, [source, chapter]);
  const index = useMemo(() => sourceIndex(source), [source]);
  return refs.length ? el('div', 'bf-row bf-med', t('fillEvidence'),
    h(SourceLocations, { t, index, refs, preview, displayText: clean })) : null;
}

export function FillPage({ t, data, source, item, route, navigate, preview, libraryRequest, writtenAction, saveFill, readFill, reloadFill, beforeLeave, advance, resumeDraft, busy, error }) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(route.chapter ?? '');
  if (route.personnel) {
    const fields = data.fields.filter(row => [lead, teams].includes(row.group));
    const tables = data.tables.filter(table => table.kind === 'person');
    const ids = new Set([...tables.map(table => table.chapter), ...fields.flatMap(row => Object.keys(row.chapters))]);
    data = { ...data, fields, tables, originals: [], chapters: data.chapters.filter(row => ids.has(row.id)),
      proposed: Object.fromEntries(fields.filter(row => data.proposed[row.field]).map(row => [row.field, data.proposed[row.field]])) };
  }
  useEffect(()=>{
    if (route.focusSource) document.getElementById('bf-fill-source')?.scrollIntoView({block:'center'});
  },[route.focusSource]);
  const [saveUnit, setSaveUnit] = useState(true);
  const [savePerson, setSavePerson] = useState({});
  const [chosen, setChosen] = useState({});
  const [roleDetails, setRoleDetails] = useState('');
  const [peopleModal, setPeopleModal] = useState(null);
  const [draft, setDraft] = useState(false);
  const [finish, setFinish] = useState(null);
  const [moreRoles, expandRoles] = useState(Boolean(route.focusSource));
  const [tableDrafts, setTableDrafts] = useState({});
  const [tablePeople, setTablePeople] = useState({});
  const confirmed = item.gates?.[4] === 'confirmed';
  const active = item.gate === 4 && !confirmed;
  const completing = active && !route.personnel;
  const draftSave = useFillSave({ enabled: active && data.ready && data.editable, busy, beforeLeave,
    saveFill, readFill, payload, afterSave });
  const { values, undo, roleEdits, originalEdits, tableEdits } = draftSave.edits;
  const fieldMap = new Map(data.fields.map(row => [row.field, row]));
  const entries = { ...(data.proposed ?? {}), ...values };
  const { chapters, count, originals, word, byWord } = fillSummary(data, entries, undo, tableEdits, originalEdits);
  const pending = draftSave.saving || draftSave.reread;
  const disabled = !data.editable || busy || Boolean(pending && pending !== 'auto');
  const canRevert = !pending && draftSave.failure !== 'conflict';
  const locked = disabled || !canRevert;
  const needle = query.trim().toLocaleLowerCase();
  const matchesQuery = value => clean(value ?? '').toLocaleLowerCase().includes(needle);
  const positions = originals.filter(({ p }) => (!limit || p.chapter === limit)
    && [p.raw, p.title, p.verdict, ...p.labels].some(matchesQuery));
  const filtered = data.fields.filter(row => !row.word_only && (!limit || row.chapters[limit])
    && matchesQuery(row.field));
  const tables = (data.tables ?? []).filter(table => (!limit || table.chapter === limit) && fillableTable(table));
  const searching = Boolean(needle || route.focusSource);
  const tableMatches = table => [table.title, table.label, ...table.headers, ...tableSlots(table.rows).map(slot => slot.field)].some(matchesQuery);
  const personMatches = (person, group) => !searching || matchesQuery(group) || matchesQuery(roleName(t, person))
    || person.sources.some(({ table }) => [table.title, table.label].some(matchesQuery))
    || person.entries.some(entry => [entry.label, entry.field, entry.slot?.field].some(matchesQuery));
  const allPersonnel = personnelTables(data.tables.filter(table => table.kind === 'person' && fillableTable(table)));
  const personnel = allPersonnel.filter(({ table }) => !limit || table.chapter === limit);
  const leaders = personnel.flatMap(group => group.leaders).filter(person => personMatches(person, lead));
  const implementation = personnel.filter(group => group.members.some(person => personMatches(person, teams)));
  const otherTables = tables.filter(table => table.kind !== 'person' && tableMatches(table));
  // 同名字段共用输入。查看单章时，把该章用到的跨章字段一并列出。
  const other = filtered.filter(row => ![lead, teams].includes(row.group));
  const chapterFields = data.chapters.map(chapter => ({
    ...chapter,
    rows: other.filter(row => (limit || row.home || Object.keys(row.chapters)[0]) === chapter.id),
    tables: otherTables.filter(table => table.chapter === chapter.id),
  })).filter(chapter => chapter.rows.length || chapter.tables.length);
  const visibleKeys = new Set(filtered.map(row => row.field));
  const matches = group => filtered.filter(row => row.group === group);
  const usedIn = rows => new Set(rows.flatMap(row => Object.keys(row.chapters))).size;
  const roles = data.roles.filter(role => role !== lead && filtered.some(row => row.field === role + '姓名'
    || ['学历', '职称', '从业年限', '履历和业绩概述'].some(key => row.field === role + key)));
  const control = (row, options = {}, labelExtra) => row && h(Field, { key: row.field, name: row.field, t, row, value: draftValue(row, entries),
    onChange: value => update({ [row.field]: value }), disabled, ...options },
  labelExtra, Object.hasOwn(data.proposed ?? {}, row.field) && el('span', 'bf-small bf-warn', ' · ', t('fillProposed')),
  row.blank && !undo.includes(row.field) && link(t('fillUndo'), event => {
    event.preventDefault();
    draftSave.edit(old => ({ ...old, undo: [...old.undo, row.field] }));
  }, { disabled, className: 'bf-written-undo' }));
  const jump = (chapter, word) => navigate('document', item.name, { chapter, jump: 'word', word });
  const references = data.chapters.filter(ch => byWord.get('original')?.has(ch.id)
    && (!limit || ch.id === limit) && matchesQuery(ch.title));

  function update(entries) {
    draftSave.edit(old => {
      const expected = { ...old.expected };
      const values = { ...old.values, ...entries };
      for (const field of Object.keys(entries)) {
        const value = fieldMap.get(field).value;
        expected[field] ??= value;
        if (canRevert && values[field] === value && !Object.hasOwn(data.proposed, field)) {
          delete values[field];
          delete expected[field];
        }
      }
      return { ...old, values, expected };
    });
  }

  function updateCells(table, updates) {
    if (!updates.length) return;
    draftSave.edit(old => {
      const next = { ...old.tableEdits };
      for (const [slot, edit] of updates) {
        const cell = { revision: table.revision, expected: { value: slot.value, blank: slot.blank },
          source: slot.placement?.paused ? null : slot.placement?.source, ...next[slot.id], ...edit };
        if (!cell.value) cell.source = null;
        if (canRevert && !(slot.finance && !slot.finance.manual && edit.value)
            && cell.value === slot.value && cell.blank === slot.blank
            && (cell.source ?? null) === (slot.placement?.source ?? null)) delete next[slot.id];
        else next[slot.id] = cell;
      }
      return { ...old, tableEdits: next };
    });
  }

  function editRole(role, value) {
    draftSave.edit(old => ({ ...old, roleEdits: { ...old.roleEdits, [role]: value } }));
  }

  function sourceOf(record, kind) {
    return { kind, id:record.name, owner:record.owner, binding:record.binding, other:record.owner !== data.bidder?.id };
  }

  function placementOf(slot) {
    const edit = tableEdits[slot.id];
    return edit ? edit.source && {source:edit.source} : slot.placement;
  }

  function sourceLabel(placement, remove, focus) {
    if (!placement) return null;
    const {source, paused} = placement;
    const profile = data.others?.find(row=>row.id===source.owner);
    return h('div',{className:profile || paused ? 'bf-source-warning' : 'bf-muted bf-small',
      'data-source':source.id, id:focus ? 'bf-fill-source' : undefined},
      placement.title && placement.title + ' · ', placement.label || (profile ? '其他主体：' + profile.name : '本主体'),
      ' ', link('移除',remove,{disabled}));
  }

  // 统计业绩表里已选、又与此人关联的业绩。是否算“类似”由用户点“填入”决定。
  function selectedCases(person) {
    const source = personPlacement(person)?.source;
    const record = source && data.people.find(row => row.name === source.id && row.binding === source.binding);
    const chosen = new Set(data.tables.filter(table => table.kind === 'case').flatMap(table => tableSlots(table.rows))
      .map(slot => placementOf(slot)?.source?.id));
    return { source, count: record ? record.cases.filter(id => chosen.has(id)).length : 0 };
  }

  function placeRecord(sources, record, position) {
    for (const { table, rows } of sources) {
      const mapped = record ? { ...tableRecordValues(table.kind, rows, record),
        ...(table.kind === 'person' && tableRoleValues(rows, position, tableEdits, placementOf)) } : {};
      const source = record && sourceOf(record, table.kind === 'case' ? '业绩' : '人员');
      updateCells(table, tableSlots(rows).filter(slot => Object.hasOwn(mapped, slot.id) || placementOf(slot))
        .map(slot => [slot, { value: mapped[slot.id] ?? '', blank: false, source: mapped[slot.id] ? source : null }]));
    }
    setPeopleModal(null);
  }

  function tablePlacement(sources) {
    const slots = sources.flatMap(({rows})=>tableSlots(rows));
    const placement = slots.map(placementOf).find(Boolean);
    return sourceLabel(placement,()=>placeRecord(sources,null),slots.some(slot=>slot.id===route.focusSource));
  }

  function rolePlacement(role) {
    const placement = roleEdits[role] ? roleEdits[role].placement : data.role_people?.[role]?.placement;
    return sourceLabel(placement,()=>{
      update(Object.fromEntries(Object.keys(keysFor(role)).filter(k=>fieldMap.has(k)).map(k=>[k,''])));
      editRole(role, { remove: true });
      setChosen(old=>({...old,[role]:null}));
    },role === route.focusSource);
  }

  function rowPerson(person) {
    const valueFor = field => {
      const entry = primaryEntry(person, field);
      return entry?.slot ? cellState(entry.slot, tableEdits).value : entry?.cell.text ?? '';
    };
    const keys = [nameKey, '学历', '性别', '出生年月', '专业', '毕业学校', '毕业年份', '职称', '职务', '从业年限'];
    const fields = Object.fromEntries(keys.map(key => [key, valueFor(key)]).filter(([, value]) => value));
    return { name: fields.姓名, fields, roles: [],
      bio: valueFor(resumeKey),
      certificates: data.people.find(row => row.name === fields.姓名)?.certificates ?? [] };
  }

  function personPlacement(person) {
    return person.sources.flatMap(({rows})=>tableSlots(rows)).map(placementOf).find(Boolean);
  }

  function aiTableResume(person, resume) {
    const placement = personPlacement(person);
    resumeDraft({ ...rowPerson(person), owner:data.bidder?.id, requirements: data.resume_requirements }, result => {
      updateCells(resume.table, [[resume.slot, { value: result.draft, blank: false, source:placement?.paused ? null : placement?.source }]]);
      setTableDrafts(old => ({ ...old, [resume.slot.id]: true }));
    });
  }

  function storeTablePerson(person) {
    const name = primaryEntry(person, nameKey)?.slot;
    const value = name && tablePersonName(person, tableEdits);
    if (!completing || !value || personPlacement(person) || data.people.some(row => row.name === value)) return null;
    return h('label', { className: 'bf-written-checkbox' },
      h('input', { type: 'checkbox', checked: Boolean(tablePeople[name.id]), disabled,
        onChange: event => {
          const checked = event.target.checked;
          setTablePeople(old => ({ ...old, [name.id]: checked }));
        } }), t('fillStorePerson'));
  }

  function keysFor(role) {
    return role === lead ? leadFields : Object.fromEntries(
      ['姓名', '学历', '职称', '从业年限', '履历和业绩概述'].map(key => [role + key, key]));
  }

  function personDraft(role) {
    const person = roleEdits[role] ?? data.role_people?.[role] ?? chosen[role];
    const fields = { ...(person?.fields ?? {}) };
    let bio = person?.bio ?? '';
    for (const [field, key] of Object.entries(keysFor(role))) {
      const row = fieldMap.get(field);
      if (!row) continue;
      if (key === '履历和业绩概述') bio = draftValue(row, entries);
      else fields[key] = draftValue(row, entries);
    }
    return { name: fields.姓名, fields, roles: [role], bio };
  }

  function choose(role, person) {
    const mapped = personValues(person, keysFor(role), fieldMap);
    const keys = Object.keys(keysFor(role)).filter(k=>fieldMap.has(k));
    update(Object.fromEntries(keys.map(k=>[k,mapped[k] ?? ''])));
    setChosen(old => ({ ...old, [role]: person }));
    editRole(role, { fields: person.fields, bio: person.bio, placement: { source: sourceOf(person, '人员') } });
    if (role !== lead) setRoleDetails(role);
    setPeopleModal(null);
    if (role === lead) setDraft(false);
  }

  function updateRole(role, field, value) {
    const person = personDraft(role);
    editRole(role, {
      placement: (roleEdits[role] ?? data.role_people?.[role])?.placement,
      fields: { ...person.fields, ...(field === '履历和业绩概述' ? {} : { [field]: value }) },
      bio: field === '履历和业绩概述' ? value : person.bio,
    });
  }

  function aiResume() {
    const person = personDraft(lead);
    resumeDraft({ ...person, owner:data.bidder?.id, certificates: chosen[lead]?.certificates ?? [], requirements: data.resume_requirements }, result => {
      update({ 履历和业绩概述: result.draft });
      setDraft(true);
    });
  }

  function payload(mode, units, edits) {
    const complete = mode === 'blank' || mode === 'review' || mode === 'assemble';
    const store = complete && saveUnit;
    // 自动保存过的单位字段已从本地编辑中移除。入库时仍须把这些值和版本预期一起交给 saveFill。
    const fields = { ...(store && units), ...(mode !== 'auto' && data.proposed), ...edits.values };
    const expected = { ...edits.expected };
    for (const key of Object.keys(fields)) expected[key] ??= units[key] ?? fieldMap.get(key).value;
    const people = complete ? [
      ...Object.keys(savePerson).filter(role => savePerson[role] && canStorePerson(role)).map(personDraft),
      ...allPersonnel.flatMap(group => [...group.leaders, ...group.members])
        .filter(person => tablePeople[primaryEntry(person, nameKey)?.slot?.id] && !personPlacement(person))
        .map(rowPerson).filter(row => row.name?.trim() && !data.people.some(person => person.name === row.name.trim())),
    ] : [];
    return { values: fields, expected, undo: edits.undo, allBlank: mode === 'blank', store, people,
      tableEdits: edits.tableEdits, financeOff: edits.financeOff, originalEdits: edits.originalEdits,
      rolePeople: Object.fromEntries(Object.entries(edits.roleEdits).map(([role, edit]) => [role,
        edit.remove ? { remove: true } : { ...personDraft(role), source: edit.placement?.source }])) };
  }

  function afterSave(mode) {
    setSavePerson({});
    setChosen({});
    setTableDrafts({});
    setTablePeople({});
    setDraft(false);
    if (mode === 'review' || mode === 'assemble') advance(item, 4, { review: mode === 'review' });
  }

  function submit(mode) {
    setFinish(null);
    return draftSave.save(mode);
  }

  function saveStatus() {
    const { failure, dirty, saved } = draftSave;
    if (draftSave.saving) return '保存中…';
    if (failure === 'conflict') return h(Fragment, null, '内容已在别处更改，未保存的改动保留在本页 ',
      link('刷新', reloadFill, { disabled: busy }));
    if (failure) return h(Fragment, null, failure === 'read' ? '已保存，重新读取失败 ' :
      failure === 'auto' ? '自动保存失败 ' : '保存失败 ', link('重试', () => submit(failure), { disabled: busy }));
    if (dirty) return '未保存的改动';
    return saved || (active && '草稿自动保存在本项目');
  }

  function groupHead(group, rows, ...extra) {
    return el('div', 'bf-written-heading',
      heading('h2', t(group)),
      part('', t('fillUse', { number: usedIn(rows) })),
      ...extra);
  }

  function canStorePerson(role) {
    const name = personDraft(role).name;
    return !(roleEdits[role] ?? data.role_people?.[role])?.placement && name?.trim()
      && !data.people.some(person => person.name === name.trim());
  }

  function savePersonControl(role) {
    return completing && canStorePerson(role) && h('label', { className: 'bf-written-checkbox' },
      h('input', { type: 'checkbox', checked: Boolean(savePerson[role]), disabled,
        onChange: event => setSavePerson(old => ({ ...old, [role]: event.target.checked })) }), t('fillStorePerson'));
  }

  const showRoles = moreRoles || searching ? roles : roles.slice(0, 3);
  const tableUI = { t, subject:data.bidder?.name, placement:tablePlacement, edits: tableEdits, disabled, navigate, emptyPeople: !data.people.length,
    locked, financeOff: draftSave.edits.financeOff,
    toggleFinance(table, off) {
      draftSave.edit(old => {
        const financeOff = { ...old.financeOff };
        if (off === table.financeOff) delete financeOff[table.id];
        else financeOff[table.id] = { revision: table.revision, off };
        return { ...old, financeOff };
      });
      if (active) void draftSave.save('auto');
    },
    choose: (sources, position) => setPeopleModal({ kind: sources[0].table.kind, sources, position }),
    selectedCases,
    update: (table, slot, edit) => updateCells(table, [[slot, edit]]),
    aiResume: aiTableResume, drafted: tableDrafts, storePerson: storeTablePerson,
    clearDraft: id => setTableDrafts(old => ({ ...old, [id]: false })) };
  return el('div', 'bf-written-root bf-fill',
    data.ready && h(GateBar, { item, number: 4, summary: h(Fragment, null, t('fillLeft', { count }),
      h('span', { className: 'bf-fill-status ' + (draftSave.failure || draftSave.dirty ? 'bf-warn' : 'bf-green'),
        role: 'status' }, saveStatus())),
      detail: h(Fragment, null, data.bidder ? '投标人是' + data.bidder.name + '。可在' : '请在',
        link(t('bidder'), () => navigate('bidder', item.name), { disabled: busy }),
        data.bidder ? '中核对授权代表和投标日期。' : '中确认投标主体。') },
    completing && link(t('fillReview'), () => submit('review'), { disabled: locked }),
    confirmed && btn(t('fillSave'), () => submit('manual'), { compact: false, primary: true, disabled: locked || !draftSave.dirty }),
    completing && btn(t('fillAllBlank'), () => submit('blank'), { compact: false, disabled: locked || !(count || word || byWord.has('original')) }),
    completing && btn(t('fillFinish'), () => writtenAction('partial', {}, ({ ledger }) => setFinish({ total: ledger.total, review: false })),
      { compact: false, primary: true, disabled: locked })),
    data.invalidated?.map(chapter => h('p', { key: chapter.id, className: 'bf-alert' }, title(t, 'fillInvalidated', chapter))),
    !data.ready ? card('', el('p', 'bf-empty', t('fillReady')))
      : el('div', 'bf-written-columns bf-fill-columns',
        h('nav', { className: 'bf-card bf-fill-aside', 'aria-label': t('fillByChapter') },
          heading('h2', t('fillByChapter')),
          h('input', { type: 'search', className: 'bf-written-input bf-fill-search', value: query, placeholder: t('fillSearch'),
            'aria-label': t('fillSearch'), onChange: event => setQuery(event.target.value) }),
          [{ id: '', title: t('全部') }, ...data.chapters].map(ch => {
            const left = ch.id ? chapters.get(ch.id) : count;
            return h('button', { key: ch.id, type: 'button', className: 'bf-written-chapter-filter',
              'aria-pressed': limit === ch.id, onClick: () => { if (limit !== ch.id) { void draftSave.flush(); setLimit(ch.id); } } },
            el('span', '', clean(ch.title)), el('span', left ? 'bf-warn' : 'bf-muted', left));
          })),
        el('main', 'bf-written-stack bf-fill-main',
          limit && h(ChapterEvidence, { t, source, chapter: limit, preview }),
          h(OriginalPositions, { t, positions, options: data.originalOptions, disabled, focus: route.focusSource, searching: !!needle,
            onEdit: (key, edit) => draftSave.edit(old => ({ ...old, originalEdits: { ...old.originalEdits,
              [key]: { ...edit, expected: old.originalEdits[key] ? old.originalEdits[key].expected : edit.expected } } })) }),
          references.length > 0 && el('details', 'bf-fill-references',
            el('summary', 'bf-link', '正文中的证明材料提示'),
            references.map(ch => h('div', { key: ch.id, className: 'bf-fill-word-chapter' },
              part('', clean(ch.title)), part('', t('writtenOccurrences', { count: byWord.get('original').get(ch.id) })),
              link(t('fillWordJump'), () => jump(ch.id, 'original'))))),
          !positions.length && !references.length && !filtered.length && !otherTables.length && !leaders.length && !implementation.length
            && card('', el('p', 'bf-empty', t(limit || query ? 'fillNoMatch' : 'fillEmpty'))),
          [lead, teams].flatMap(group => {
            if (group === lead && leaders.length) return leaders.map(person => {
              const { table } = person.sources[0];
              return h(LeadTablePerson, { key: table.id + table.revision + ':' + person.number, person, ui: tableUI, searching });
            });
            if (group === teams && implementation.length) return implementation.map(({ table, members }) =>
              h(TeamTablePeople, { key: table.id + table.revision, table, members, ui: tableUI, searching }));
            const rows = matches(group);
            if (!rows.length) return null;
            if (group === lead) {
              const resume = rows.find(row => isResume(row.field));
              return h('section', { key: group, className: 'bf-card bf-written-card' },
                groupHead(group, rows, grow(), btn(personDraft(lead).name?.trim() ? '更换' : t('fillPerson'), () => setPeopleModal({ role: lead }), { disabled })),
                rolePlacement(lead),
                el('div', 'bf-written-fields bf-fields-four', Object.keys(leadFields)
                  .filter(key => visibleKeys.has(key) && !isResume(key)).map(key =>
                    control(fieldMap.get(key), { label: leadFields[key] }))),
                resume && control(resume, { placeholder: t('fillResumeInput') }, draft &&
                  el('span', 'bf-warn', ' · ', t('fillAiDraft'))),
                el('div', 'bf-row', resume && btn(t(draft ? 'fillRedraftResume' : 'fillDraftResume'), aiResume,
                  { disabled: disabled || !personDraft(lead).name?.trim() }),
                draft && btn(t('清空'), () => { update({ 履历和业绩概述: '' }); setDraft(false); }), savePersonControl(lead)));
            }
            const teamRows = showRoles.map(role => {
              const cells = teamFields.map(key => h('td', { key },
                visibleKeys.has(role + key) ? control(fieldMap.get(role + key), { label: '', 'aria-label': clean(role + key) })
                  : !query.trim() ? h(Field, { t, row: { field: key }, label: '', value: personDraft(role).fields[key] ?? '',
                    onChange: value => updateRole(role, key, value), disabled, 'aria-label': clean(role + key) })
                    : el('span', 'bf-muted', '—'),
                key === '姓名' && savePersonControl(role)));
              return h('tr', { key: role }, h('th', { scope: 'row' },
                link(clean(role), () => setRoleDetails(roleDetails === role ? '' : role), { 'aria-expanded': roleDetails === role }),
                rolePlacement(role)), cells,
              h('td', null, link(personDraft(role).name?.trim() ? '更换' : t('fillPerson'), () => setPeopleModal({ role }), { disabled })));
            });
            const more = !searching && roles.length > 3 && h('tr', null, h('td', { colSpan: 4 }, link(
              moreRoles ? t('收起') + ' ▴' : t('fillMoreRoles', { count: roles.length - 3 }) + ' ▾',
              () => expandRoles(value => !value), { 'aria-expanded': moreRoles })));
            return h('section', { key: group, className: 'bf-card bf-written-card' },
              groupHead(group, rows), el('div', 'bf-written-table-scroll', h('table', { className: 'bf-table bf-written-table bf-fill-team-table' },
                h('thead', null, h('tr', null, ['岗位', ...teamFields, '操作'].map(label => h('th', { key: label, scope: 'col' }, t(label))))),
                h('tbody', null, teamRows, more))),
              showRoles.includes(roleDetails) && el('div', 'bf-written-fields bf-fields-two',
                ['学历', '从业年限', '履历和业绩概述'].map(key => fieldMap.has(roleDetails + key)
                  ? control(fieldMap.get(roleDetails + key), { label: key })
                  : h(Field, { key, t, row: { field: key }, value: (
                    key === '履历和业绩概述' ? personDraft(roleDetails).bio : personDraft(roleDetails).fields[key]) ?? '',
                  onChange: value => updateRole(roleDetails, key, value), disabled }))));
          }),
          chapterFields.length > 0 && el('div', 'bf-written-heading bf-fill-other',
            heading('h2', t('fillOther')), grow(),
            completing && data.fields.some(row => row.can_store) && h('label', { className: 'bf-written-checkbox' },
              h('input', { type: 'checkbox', checked: saveUnit, disabled,
                onChange: event => setSaveUnit(event.target.checked) }), t('fillStore'))),
          chapterFields.map(chapter => h(Fragment, { key: chapter.id },
            chapter.rows.length > 0 && h('details', { key: needle, className: 'bf-card bf-written-card bf-fill-chapter', open: true },
              h('summary', { className: 'bf-written-heading' }, heading('h2', clean(chapter.title)),
                part('', chapter.rows.length + ' 个字段')),
              el('div', 'bf-written-fields bf-fields-two', chapter.rows.map(row => control(row, {},
                row.finance ? part(' · ', Object.hasOwn(values, row.field) ? '手填' : row.finance.reason ||
                  (row.finance.manual ? '手填' : '财务报表')) : row.group === '投标日期' ? part(' · ', t('fillProjectOnly')) :
                  row.from_library && el('span', 'bf-small bf-green', ' · ', t('fillFromLibrary')))))),
            chapter.tables.map(table => h(FillTable, { key: table.id + table.revision, table, ui: tableUI,
              empty: !data.cases?.length, navigate, searching })))),
          h(HiddenTableBlanks, { t, tables: data.tables, edits: tableEdits, disabled, restore: updateCells }),
          h(WordTreatment, { t, count: word, byWord, data, jump }))),
    finish && completing && !draftSave.failure && h(WrittenDialog, { t, label: t('fillNext'), close: () => setFinish(null), error },
      [false, true].map(review => h('label', { key: String(review), className: 'bf-row bf-fill-next' },
        h('input', { type: 'radio', name: 'next', checked: finish.review === review, disabled,
          onChange: () => setFinish({ ...finish, review }) }),
        review ? t('fillCheck', { gate: gateAt(5)[0], total: finish.total }) : t('fillDirect', { gate: gateAt(6)[0] }))),
      el('p', 'bf-muted', t('fillRemaining', { count })),
      el('div', 'bf-dialog-actions', btn(t('取消'), () => setFinish(null), { compact: false, quiet: true, disabled: busy }),
        btn('继续', () => submit(finish.review ? 'review' : 'assemble'), { compact: false, primary: true, disabled: locked }))),
    peopleModal && h(PersonDialog, { t, project:item.name, libraryRequest, others:data.others, bidder:data.bidder, model: peopleModal, rows: peopleModal.kind === 'case' ? data.cases : data.people,
      choose: peopleModal.sources ? (_, record) => placeRecord(peopleModal.sources, record, peopleModal.position) : choose, navigate,
      close: () => setPeopleModal(null), error }));
}

function entryBadge(chapter, no, select, selected = false) {
  const entry = chapter.entries[no];
  return h('button', { type: 'button', className: 'bf-written-reference' + (selected ? ' bf-written-ref-active' : ''),
    key: no, onClick: select, title: clean(entry?.summary), 'aria-label': clean([no, entry?.summary].filter(Boolean).join(' · ')) }, no);
}

function inline(raw, chapter) {
  const values = chapter.values;
  const known = chapter.known_values;
  return raw.split(/(【[^】\n]+】|\*\*[^*]+\*\*)/gu).flatMap((chunk, index) => {
    if (chunk.startsWith('【') && chunk.endsWith('】')) {
      const key = chunk.slice(1, -1);
      if (Object.hasOwn(values, key)) return h('mark', { key: index, className: 'bf-written-filled' }, values[key]);
      return h('mark', { key: index, className: chapter.known.includes(key) ? 'bf-written-filled' : 'bf-written-hole' }, chunk);
    }
    if (chunk.startsWith('**') && chunk.endsWith('**')) return h('b', { key: index }, chunk.slice(2, -2));
    if (!known.length) return chunk;
    const tokens = new RegExp('(' + known.map(value => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')).join('|') + ')', 'gu');
    return chunk.split(tokens).map((part, i) =>
      known.includes(part) ? h('mark', { key: index + '-' + i, className: 'bf-written-filled' }, part) : part);
  });
}

function EditLine({ value, submit, change, disabled, label, paragraph }) {
  const props = { className: 'bf-written-input bf-written-edit-input', autoFocus: !paragraph, disabled,
    'aria-label': label, value, onChange: event => change(event.target.value),
    onKeyDown: event => {
      if (event.key === 'Enter' && !paragraph && !event.nativeEvent.isComposing) {
        event.preventDefault();
        submit();
      }
    } };
  return h(paragraph ? 'textarea' : 'input', { ...props, rows: paragraph ? 2 : undefined });
}

function WrittenEditorDialog({ t, model, chapter, writtenAction, close, error, busy }) {
  const [text, setText] = useState('');
  const rewrite = model.type === 'rewrite';
  const issue = model.issue;
  const range = issue?.paras ?? (model.para && [model.para, model.para]);
  const label = t(rewrite ? range ? 'writtenRewritePart' : 'writtenRewriteChapter' : 'writtenMarkBad');
  function confirm(event) {
    event.preventDefault();
    if (busy || rewrite && !text.trim()) return;
    const basics = { chapter: chapter.id, revision: chapter.revision };
    if (rewrite) {
      writtenAction('chapterRewrite', { ...basics, opinion: text, ...(issue ? issueTarget(issue) : { paras: range }) }, close);
    } else {
      writtenAction('editDocument', { ...basics, action: 'bad', reason: text, para: model.para, sentence: model.sentence }, close);
    }
  }
  const id = useId();
  return h(WrittenDialog, { t, label, close, error },
    el('p', 'bf-small bf-muted', rewrite
      ? title(t, range ? 'writtenRewritePartHelp' : 'writtenRewriteHelp',
        { title: chapter.title, range: range && paragraphLabel(t, range) })
      : t('writtenBadHelp')),
    h('form', { onSubmit: confirm },
      h('label', { className: 'bf-written-field', htmlFor: id },
        t(rewrite ? 'writtenOpinion' : 'writtenBadReason'),
        h(rewrite ? 'textarea' : 'input', { id, value: text, className: 'bf-written-input', autoFocus: true,
          placeholder: rewrite ? undefined : t('writtenBadExample'), onChange: event => setText(event.target.value) })),
      el('div', 'bf-dialog-actions',
        btn(t('取消'), close, { compact: false, quiet: true }),
        h('button', { type: 'submit', className: 'bf-button bf-primary', disabled: busy || (rewrite && !text.trim()) },
          t(rewrite ? 'writtenRewriteStart' : 'writtenBadSubmit')))));
}

function issueTarget(issue) {
  const { paras, kind, note, index, source } = issue;
  return { paras, problem: { paras, kind, note, source }, index };
}

function Compare({ t, chapter, no, onRef, preview, busy }) {
  const current = chapter.entries[no];
  const index = sourceIndex(chapter.source);
  const range = !current?.refs?.length && chapter.template.length ? chapter.template : undefined;
  const locations = sourceLocations(index, current?.refs, range);
  const first = locations[0];
  const goSource = () => {
    if (first) preview({ unit: first.units[0].id, following: first.units.slice(1).map(unit => unit.text),
      label: t('sourceLocation', { number: 1 }) });
  };
  return el('aside', 'bf-card bf-written-card bf-written-compare',
    el('div', 'bf-written-heading', heading('h2', t('writtenCompare')), Object.keys(chapter.entries).map(ref => entryBadge(chapter, ref, () => onRef(ref), no === ref))),
    current && el('div', 'bf-written-stack', part(t('writtenLedger')),
      el('p', '', clean(current.summary))),
    part(t('writtenSource'), first?.path?.length ? ' · ' + clean(first.path.join(' · ')) : ''),
    el('div', 'bf-written-excerpt', h(SourceLocations, { t, index, refs: current?.refs, range, preview, displayText: clean }),
      ...locations.slice(0, 3).map(place => h('div', { key: place.units[0].id }, clean(place.excerpt)))),
    first && link(t('writtenSourceJump'), goSource, { disabled: busy }));
}

function IssueCard({ t, row, chapter, busy, writable, next, change, rewrite }) {
  const [values, setValues] = useState({});
  const fill = row.source === 'fill';
  const check = ['program', 'ai'].includes(row.source);
  const saveFill = leave => {
    const keys = Object.keys(row.fields);
    const input = Object.entries(values).filter(([, value]) => value.trim());
    const payload = row.table ? { tableEdits: Object.fromEntries((leave ? keys.map(key => [key, '']) : input).map(([key, value]) =>
      [key, { revision: chapter.revision, expected: { value: '', blank: false }, ...(leave ? { blank: true } : { value }) }])) }
      : leave ? { blanks: keys } : { values: Object.fromEntries(input), expected: Object.fromEntries(keys.map(key => [key, ''])) };
    change('saveFill', payload, () => next(row));
  };
  const leave = () => btn(t('writtenLeave'), () => saveFill(true), { quiet: true, disabled: !writable });
  const content = fill ? row.bound ? el('p', 'bf-secondary', '主体资料保留占位，请在档案或项目设置补齐。') : row.word_only ? h(Fragment, null,
    el('p', 'bf-secondary', t(row.word === 'price' ? 'writtenWordOnly' : wordLabels[row.word]), ' · ', t('fillWordCell')), leave())
    : h(Fragment, null, el('div', 'bf-written-issue-inputs', Object.entries(row.fields).map(([key, count]) => {
      const cell = row.cells?.[key];
      const field = cell?.field ?? key;
      return h(Field, { t, key, row: { field }, value: values[key] ?? '', disabled: !writable,
        label: cell ? t('fillCellAt', { ...cell, field: clean(field) }) : undefined,
        placeholder: cell ? undefined : t('writtenWholeFill', { count }),
        onChange: value => setValues(old => ({ ...old, [key]: value })) });
    })),
    el('div', 'bf-row', btn(t('writtenFillNext'), () => saveFill(false),
      { primary: true, disabled: !writable || !Object.values(values).some(value => value.trim()) }), leave()))
    : h(Fragment, null,
    el('p', 'bf-secondary', row.ref && el('b', '', row.ref + ' '), clean(row.note)),
    check && el('div', 'bf-row', row.actions.map(action => h(Fragment, { key: action },
      btn(t(action), () => action === '改写' ? rewrite() : change('checkAction', { ...issueTarget(row), action }),
        { disabled: busy || !chapter.editable, quiet: action !== '顺延编号' })))));
  return card('bf-written-issue', content);
}

function DocumentMenu({ label, actions }) {
  return h(MoreMenu, { label }, actions.map(([name, onClick, disabled]) =>
    h('button', { type: 'button', role: 'menuitem', key: name, disabled, onClick }, name)));
}

function Contents({ t, volumes, chapter, total, pick }) {
  return h('nav', { className: 'bf-written-toc', 'aria-label': t('writtenToc') },
    el('div', 'bf-written-volume', t('writtenVolumes', { volumes: volumes.length, chapters: total })),
    volumes.map((vol, i) => h(Fragment, { key: i },
      el('div', 'bf-written-volume bf-weight', clean(vol.name)),
      vol.chapters.map(row => h('button', { type: 'button', key: row.id, onClick: () => pick(row.id),
        className: 'bf-written-toc-row' + (row.id === chapter.id ? ' bf-tab-on' : ''),
        'aria-current': row.id === chapter.id ? 'page' : undefined },
      el('span', 'bf-muted', row.number), el('span', 'bf-grow', clean(row.title)),
      row.form === '原件' && el('span', 'bf-small bf-muted', t('writtenOriginal')),
      row.checked && el('span', 'bf-green', '✓'),
      el('span', 'bf-small ' + (row.issues ? 'bf-warn' : 'bf-muted'), t('writtenOccurrences', { count: row.issues })))))));
}

function CheckStatus({ t, data, item, busy, writtenAction }) {
  const progress = data.check;
  if (progress.active && item.run?.state === 'running' && !['outline', 'interpret', 'chapter-rewrite'].includes(item.run.until)) {
    return el('span', 'bf-muted', t('writtenCheckProgress', progress));
  }
  if (!progress.active && progress.ready && !progress.failed) return el('span', 'bf-muted', '逐段检查已完成');
  const label = progress.active ? t('writtenCheckContinue') : !progress.ready ? t('writtenCheckStart')
    : t('writtenCheckRetry', { count: progress.failed });
  return btn(label, () => writtenAction('startCheck', {}), { disabled: busy || !data.written || item.meta?.archived });
}

function Line({ t, row, chapter, showNumber, selected, select, edit, setEdit, change, patches, setPatches,
  open, busy, archived, preview, children }) {
  const para = row.number;
  const editable = chapter.editable && !(chapter.form === '报价' && row.cells);
  const line = row.sentences.join('');
  const active = selected?.para === para ? selected : null;
  const compare = no => select({ para, sentence: active?.sentence, compare: true, no });
  const refs = row.refs.map(no => entryBadge(chapter, no, () => compare(no), active?.no === no));
  const heading = row.type === 'heading';
  const display = value => heading ? value.replace(/^\s*#{1,9}\s+/u, '') : value;
  const media = /^\s*!\[([^\]]*)\]\([^)]+\)/u.exec(line);
  const cells = row.cells && el('span', 'bf-written-cells', row.cells.map((cell, column) =>
    h('span', { key: column }, cell.map(([text, kind], i) => h(Fragment, { key: i },
      kind === 'text' ? inline(text, { ...chapter, values: {} }) : h('mark', { className: 'bf-written-' + kind }, text))))));
  function sentence(value, i) {
    const target = { para, sentence: i };
    const chosen = active?.sentence === i;
    if (edit?.para === para && edit.sentence === i) {
      const save = () => !busy && edit.text.trim() && change('editDocument', { action: 'edit', patches: [edit] }, () => setEdit(null));
      return h('span', { className: 'bf-written-sentence-edit', key: i },
        h(EditLine, { disabled: busy, value: edit.text, change: text => setEdit({ ...edit, text }),
          submit: save, label: t('writtenEditSentence') }),
        btn(t('保存'), save, { primary: true, disabled: busy || !edit.text.trim() }),
        btn(t('取消'), () => setEdit(null), { disabled: busy }));
    }
    return h(Fragment, { key: i },
      h('button', { type: 'button', className: 'bf-written-sentence', 'aria-pressed': chosen,
        disabled: Boolean(edit), onClick: () => select(chosen ? null : target) },
      cells || inline(i ? value : display(value), chapter)),
      chosen && el('div', 'bf-row bf-written-inline-tools',
        btn(t('writtenEditSentence'), () => setEdit({ ...target, text: value }), { disabled: busy || !editable }),
        btn(t('writtenRewrite'), () => open({ type: 'rewrite', para }), { disabled: busy || !editable }),
        btn(t('writtenCompare'), () => active.compare ? select(target) : compare(row.refs[0] ?? Object.keys(chapter.entries)[0]),
          { 'aria-expanded': Boolean(active.compare) }),
        h(DocumentMenu, { label: '更多：标为差样本', actions: [
          [t('writtenMarkBad'), () => open({ type: 'bad', ...target }), busy || archived],
        ] })));
  }
  return h('div', { className: 'bf-written-paragraph' + (showNumber ? ' bf-written-numbered' : ''), 'data-para': para },
    showNumber && el('span', 'bf-written-paranum', paragraphLabel(t, [para, para])),
    el('div', 'bf-written-body',
      el('div', 'bf-written-line' + (heading ? ' bf-written-subhead' : ''),
        patches ? h(Fragment, null, cells || inline(display(line), chapter), refs,
          editable && h(EditLine, { paragraph: true, value: patches[para] ?? line, disabled: busy,
            label: paragraphLabel(t, [para, para]), change: value => setPatches(old => ({ ...old, [para]: value })) }))
          : h(Fragment, null, media ? el('span', 'bf-muted', clean(media[1]) || t('writtenOriginal')) : row.sentences.map(sentence), refs)),
      active?.compare && h(Compare, { t, chapter, no: active.no, onRef: compare, preview, busy }),
      children));
}

function issueLabel(t, row, shown) {
  const source = { program: 'writtenProgram', ai: 'writtenAi', review: 'writtenReview', fill: 'writtenBlank' }[row.source];
  let text;
  if (row.source === 'fill') {
    const fields = row.word_only ? [t(wordLabels[row.word])] : Object.keys(row.fields).map(key => row.cells?.[key]?.field ?? key);
    text = [...new Set(fields)].join('、') + '（' + t('writtenOccurrences', { count: row.count }) + '）';
  } else {
    text = shown ? row.kind : [row.ref, row.kind, row.note].filter(Boolean).join(' · ');
  }
  return title(t, 'writtenSources', { source: t(source), text });
}

// 一条问题可能覆盖多段，同一段也可能同时命中检查、审查和待补。
function groupIssues(issues, paragraphs) {
  const groups = new Map();
  const add = (number, index) => {
    if (!groups.has(number)) groups.set(number, []);
    if (index !== undefined) groups.get(number).push(index);
  };
  issues.forEach(({ paras, kind }, index) => {
    const [start, end] = paras;
    if (!start || start > paragraphs.length) return add(0, index);
    if (kind === '编号重复' && start > 1) add(start - 1);
    for (let number = start; number <= Math.min(end, paragraphs.length); number++) add(number, index);
  });
  return groups;
}

function paperLines(t, paragraphs, groups, render, expanded, setExpanded) {
  const visible = [];
  for (let i = 0; i < paragraphs.length;) {
    if (groups.has(paragraphs[i].number)) {
      visible.push(render(paragraphs[i++]));
      continue;
    }
    let end = i + 1;
    while (end < paragraphs.length && !groups.has(paragraphs[end].number)) end++;
    const first = paragraphs[i].number, last = paragraphs[end - 1].number;
    const key = first + '-' + last;
    visible.push(h('button', { key, type: 'button', className: 'bf-written-fold', 'aria-expanded': Boolean(expanded[key]),
      onClick: () => setExpanded(old => ({ ...old, [key]: !old[key] })) },
    paragraphLabel(t, [first, last]), ' · ', t(expanded[key] ? 'writtenUnfold' : 'writtenFold')));
    if (expanded[key]) visible.push(...paragraphs.slice(i, end).map(render));
    i = end;
  }
  return visible;
}

function BodyEditor(props) {
  const { t, data, item, route, navigate, preview, download, writtenAction, busy, error, volumes, chapters, whole, setWhole } = props;
  const { chapter } = data;
  const { paragraphs, issues_list: issues } = chapter;
  const here = chapters.findIndex(row => row.id === chapter.id);
  const groups = groupIssues(issues, paragraphs);
  const warningPara = route.focusSource && paragraphs.find(row => row.sentences.join('').includes(route.focusSource))?.number;
  if (warningPara && !groups.has(warningPara)) groups.set(warningPara, []);
  const start = route.jump === 'last' ? issues.length - 1
    : route.jump === 'word' ? issues.findIndex(row => row.source === 'fill' && row.word === route.word)
      : route.jump === 'warning' ? groups.get(warningPara)?.[0] : 0;
  const [current, setCurrent] = useState({ index: start, para: warningPara, open: Boolean(route.jump) && start >= 0 });
  const [expanded, setExpanded] = useState({});
  const [selected, select] = useState(null);
  const [modal, open] = useState(null);
  const [edit, setEdit] = useState(null);
  const [patches, setPatches] = useState(null);
  const paper = useRef(null);
  const index = Math.max(0, Math.min(issues.length - 1, current.index ?? 0));
  const active = current.open && issues[index];
  const anchor = active && (groups.get(current.para)?.includes(index) ? current.para
    : groups.has(active.paras[0]) ? active.paras[0] : 0);
  useEffect(() => {
    if (!active && (!warningPara || current.para !== warningPara)) return;
    paper.current?.querySelector(active ? '[data-current]' : '.bf-written-warning')?.scrollIntoView({ block: 'nearest' });
  }, [current, anchor, index, warningPara]);

  const change = (method, form, after) => writtenAction(method, { chapter: chapter.id, revision: chapter.revision, ...form }, after);
  const saveChapter = () => change('editDocument', { action: 'edit',
    patches: Object.entries(patches).map(([para, text]) => ({ para: Number(para), text })) }, () => setPatches(null));
  const pick = (chapter, jump) => navigate('document', item.name, { chapter, jump });
  const previous = chapters.slice(0, here).reverse().find(row => row.issues);
  const next = chapters.slice(here + 1).find(row => row.issues);
  function step(direction) {
    if (direction < 0 && (!issues.length || index === 0)) return pick(previous.id, 'last');
    if (direction > 0 && index + 1 >= issues.length) return pick(next.id, 'first');
    setCurrent({ index: index + direction, open: true });
  }
  function resolved(row) {
    const old = issues.indexOf(row);
    if (old === issues.length - 1 && next) pick(next.id, 'first');
    else setCurrent({ index: old, open: old < issues.length - 1 });
  }
  const editing = Boolean(edit || patches);
  const writable = !busy && !item.meta?.archived && !editing;
  function notes(para) {
    return groups.get(para)?.map(i => {
      const row = issues[i];
      const shown = active === row && anchor === para;
      return h('div', { key: JSON.stringify([row.source, row.index, row.ref, row.fields, row.paras]),
        className: 'bf-written-note', 'data-source': row.source, 'data-current': shown || undefined },
        h('button', { type: 'button', className: 'bf-written-comment', 'aria-expanded': shown,
          onClick: () => setCurrent({ index: i, para, open: !shown }) },
        !para && t('writtenNoPosition') + ' · ', issueLabel(t, row, shown), shown ? ' ▴' : ' ▾'),
        shown && h(IssueCard, { t, row, chapter, busy: busy || editing, writable, next: resolved, change,
          rewrite: () => open({ type: 'rewrite', issue: row }) }));
    });
  }
  const render = row => h(Line, { key: row.number, t, row, chapter, showNumber: !whole, selected, select, edit, setEdit,
    change, patches, setPatches, open, busy, archived: item.meta?.archived, preview },
  row.number === warningPara && el('div', 'bf-written-warning bf-warn bf-small', route.warning), notes(row.number));

  const rewriteRunning = chapter.rewriting === 'running' && item.run?.state === 'running';
  const rewriteStatus = rewriteRunning ? el('span', 'bf-muted', t('writtenRewriteRunning'))
    : chapter.rewriting === 'failed' ? el('span', 'bf-warn', t('writtenRewriteFailed'))
      : chapter.rewriting === 'running' ? btn(t('writtenRewriteResume'), () => change('chapterRewrite', {}), { disabled: !writable }) : null;
  const toolbar = el('div', 'bf-written-toolbar',
    el('div', 'bf-row',
      h('div', { className: 'bf-chips', role: 'group', 'aria-label': t('writtenRangeLabel') },
        [false, true].map(value => h('button', { key: String(value), type: 'button', disabled: editing,
          'aria-pressed': whole === value, onClick: () => setWhole(value) }, t(value ? 'writtenWhole' : 'writtenIssues')))),
      grow(),
      chapter.count > 0 && link(t('writtenGoFill'), () => navigate('fill', item.name, { chapter: chapter.id })),
      btn(t('writtenPreview'), () => preview({ chapter: chapter.id }), { disabled: !data.written || busy }),
      patches ? h(Fragment, null, btn(t('取消'), () => setPatches(null), { disabled: busy }),
        btn(t('保存'), saveChapter, { primary: true, disabled: busy || !Object.keys(patches).length }))
        : h(DocumentMenu, { label: '本章更多操作', actions: [
          [t('writtenEdit'), () => { select(null); setWhole(true); setPatches({}); }, busy || !chapter.editable || editing],
          [t('writtenRewriteChapter'), () => open({ type: 'rewrite' }), busy || !chapter.editable || editing],
          [t(chapter.checked ? 'writtenUnverify' : 'writtenVerify'), () => change('editDocument', { action: 'reviewed' }),
            !chapter.written || !writable],
          [t('titleVolumes'), () => navigate('volumes', item.name)],
          [t('writtenDownload'), () => download(item), !data.written || busy],
        ] })),
    el('div', 'bf-row bf-small bf-secondary',
      h(CheckStatus, { t, data, item, busy: busy || editing, writtenAction }), rewriteStatus,
      chapter.can_undo && btn(t('writtenUndo'), () => change('undoChapterRewrite', {}), { disabled: !writable }),
      grow(), issues.length > 0 && t('writtenCurrent', { index: index + 1, total: issues.length }),
      btn('‹ 上一条', () => step(-1), { quiet: true, disabled: editing || !index && !previous, 'aria-label': t('writtenPrevious') }),
      btn('下一条 ›', () => step(1), { quiet: true, disabled: editing || index + 1 >= issues.length && !next, 'aria-label': t('writtenNext') })));
  return el('div', 'bf-written-root',
    el('div', 'bf-written-columns bf-written-doc-columns',
      h(Contents, { t, volumes, chapter, total: chapters.length, pick }),
      el('main', 'bf-written-stack bf-written-document', toolbar,
        h('article', { ref: paper, className: 'bf-card bf-written-paper' },
          heading('h2', '第 ' + chapters[here].number + ' 章　' + clean(chapter.title)),
          chapter.invalidated > 0 && el('p', 'bf-alert', t('fillInvalidatedChapter', { count: chapter.invalidated })),
          !issues.length && !warningPara && el('p', 'bf-empty bf-written-empty', t('writtenEmpty')),
          !chapter.written ? el('p', 'bf-empty', t(chapter.form === '原件' ? 'writtenOriginalBody' : 'writtenNoBody'))
            : whole ? paragraphs.map(render) : paperLines(t, paragraphs, groups, render, expanded, setExpanded),
          notes(0),
          chapter.written && el('div', 'bf-written-paper-footer bf-row',
            t('writtenSentenceHelp'), grow(),
            el('mark', 'bf-written-filled', t('writtenSaved') + ' ' + chapter.filled),
            el('mark', 'bf-written-hole', t('writtenBlank') + ' ' + chapter.count))))),
    modal && h(WrittenEditorDialog, { t, model: modal, chapter, writtenAction, close: () => open(null), error, busy }));
}

export function DocumentPage(props) {
  const { t, data, route, navigate, item } = props;
  const { chapter } = data;
  const volumes = data.volumes.map((volume, vi) => ({ name: volume.name,
    chapters: volume.chapters.map((row, ci) => ({ ...row, number: data.volumes.length > 1 ? (vi + 1) + '.' + (ci + 1) : ci + 1 })),
  }));
  const chapters = volumes.flatMap(volume => volume.chapters);
  const [whole, setWhole] = useState(null);
  const first = route.jump === 'first' && !route.chapter && chapters.find(row => row.issues);
  useEffect(() => {
    if (first && first.id !== chapter?.id) navigate('document', item.name, { chapter: first.id, jump: 'first' });
  }, [first?.id, chapter?.id]);
  if (!chapter) return card('', el('p', 'bf-muted', t('writtenReady')));
  if (route.chapter && route.chapter !== chapter.id) return el('p', 'bf-muted', t('loading'));
  return h(BodyEditor, { ...props, key: chapter.id, volumes, chapters, setWhole,
    whole: whole ?? (!chapter.issues_list.length && !route.focusSource) });
}
