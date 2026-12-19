export const name = 'bidflow-tools';
export const inject = ['tools', 'bidflowProjects'];

function localTime(value) {
  return value == null ? null : new Date(value).toLocaleString('sv-SE', { hour12: false });
}

function localRun(run) {
  return { ...run, startedAt: localTime(run.startedAt) };
}

const gatePages = ['确认解读', '确认目录', '确认资料选用', '补填待补信息', '处理审查结论', '确认终稿'];

async function gateSummary(service, project) {
  const { gate, gates, holes } = await service.status(project);
  if (!gate) return { gate, gates };
  // 沿用解读页统计，包含标注为待澄清、但尚未进入台账的原文。
  const { views, ledger_total } = await service.interpret(project);
  const summary = { gate, gates, page: gatePages[gate - 1], clarificationCount: views['09-待澄清清单'].length };
  switch (gate) {
    case 1:
      return { ...summary, ledgerTotal: ledger_total,
        qualifications: views['02-资格要求'].slice(0, 3).map(row => row.summary) };
    case 2: {
      const { volumes, buckets } = await service.outline(project);
      return { ...summary, volumes: volumes.map(v => ({ name: v.name, chapters: v.chapters.length })),
        unassigned: buckets.unassigned.length };
    }
    case 3: {
      const { rows } = await service.picks(project);
      return { ...summary, total: rows.length, withGaps: rows.filter(row => row.gap).length };
    }
    case 4:
      return { ...summary, chapters: holes.length, blanks: holes.reduce((sum, row) => sum + row.count, 0) };
    case 5: {
      const { counts, groups, failed } = await service.review(project);
      return { ...summary, counts, groups: groups.length, groupingFailed: failed };
    }
    case 6: {
      const { unchecked, blanks, volumes } = await service.assemble(project);
      return { ...summary, unchecked, blanks, volumes };
    }
  }
}

export function apply(ctx) {
  const service = ctx.bidflowProjects;
  const project = { type: 'string', description: '项目目录名' };
  const until = { type: 'string', enum: ['views', 'all'], description: 'views 仅解读，all 运行全流程' };
  const definitions = [
    ['bidflow_projects', '列出项目、活跃步骤和完成度。', {}, () => service.listProjects()],
    ['bidflow_status', '查看步骤、子任务、最近一次运行的耗时（秒）、产出文件和已完成的审查统计。', { project }, async args => {
      const status = await service.status(args.project);
      if (status.review && status.steps.some(step => step.name === 'review' && step.status === 'done')) {
        status.reviewCounts = (await service.review(args.project)).counts;
      }
      return { ...status, updatedAt: localTime(status.updatedAt), run: localRun(status.run) };
    }],
    ['bidflow_start', '启动项目解读或全流程。', { project, until }, async args =>
      localRun(await service.start(args.project, args.until))],
    ['bidflow_stop', '停止项目并释放尚未交卷的租题。', { project }, async args =>
      localRun(await service.stop(args.project))],
    ['bidflow_pause', '暂停项目并释放尚未交卷的租题。', { project }, async args =>
      localRun(await service.pause(args.project))],
    ['bidflow_resume', '继续项目全流程。', { project }, async args =>
      localRun(await service.resume(args.project))],
    ['bidflow_gate', '查看人工关口、当前要点、待澄清条数和确认页面。', { project },
      args => gateSummary(service, args.project)],
    ['bidflow_rerun', '从指定步骤重跑，并归档该步及下游产出。', { project, step: { type: 'string' } },
      args => service.rerun(args.project, args.step)],
    ['bidflow_fill_fields', '读取当前可补填的字段名和出现次数。', { project }, async args => {
      const { fields } = await service.fill(args.project);
      return { fields: fields.filter(row => row.count && !row.word_only && !row.bound).map(({ field, count }) => ({ field, count })) };
    }],
    ['bidflow_propose_fill', '把投标人本次在会话中明确给出的值写为补填草稿。请先查询准确字段名。草稿由用户在补填页确认。',
      { project, values: { type: 'object', additionalProperties: { type: 'string' } } },
      args => service.proposeFill(args.project, args.values)],
    ['bidflow_export_draft', '导出带待补信息批注的 Word 草稿。', { project }, args => service.exportDraft(args.project)],
  ];
  for (const [name, description, properties, execute] of definitions) {
    ctx.effect(() => ctx.tools.register({
      name,
      description,
      parameters: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false },
      output: {
        schema: { type: 'object' },
        render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
      },
      execute,
    }));
  }
}
