import { failure } from './projects.js';

function knownFact(facts, key) {
  const value = facts?.[key]?.value;
  return typeof value === 'string' && value !== '未找到' && value.trim() ? value.trim() : null;
}

const deadlinePattern = /(?<!\d)(\d{4})\s*(?:年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*|-(\d{1,2})-(\d{1,2})(?:\s+|T))(\d{1,2})\s*(?:时\s*(\d{1,2})\s*分|:\s*(\d{1,2})(?!\d))/gu;
const deadlineSource = /(?:磋商|招标)文件(?:正文)?|正文|邀请[函书]|(?:采购|磋商|招标)公告/gu;
const sourceAfterTime = new RegExp(String.raw`^\s*\(\s*(?:详?见\s*|来源\s*:\s*)?(${deadlineSource.source})\s*\)`, 'u');

export function parseDeadline(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.normalize('NFKC').replace(/[【】]/gu, '');
  const times = new Set();
  let bodyTime;

  for (const clause of normalized.split(/[。;,\r\n]/u)) {
    let previousEnd = 0;
    for (const match of clause.matchAll(deadlinePattern)) {
      const [literal, year, month, day, isoMonth, isoDay, hour, minute, isoMinute] = match;
      const pad = part => part.padStart(2, '0');
      const time = `${year}-${pad(month ?? isoMonth)}-${pad(day ?? isoDay)} ${pad(hour)}:${pad(minute ?? isoMinute)}`;
      const iso = time.replace(' ', 'T');
      const date = new Date(iso + ':00Z');

      // 来源可能写在时间前，也可能紧跟在括号内。已归属的括号不参与下一个时间的判断。
      const end = match.index + literal.length;
      const suffix = clause.slice(end).match(sourceAfterTime);
      const source = suffix?.[1] ?? clause.slice(previousEnd, match.index).match(deadlineSource)?.at(-1);
      previousEnd = end + (suffix?.[0].length ?? 0);

      // 用标准日期往返校验，拒绝越界和自动进位，但保留原文的时分。
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 16) !== iso) continue;
      times.add(time);
      if (source && /文件|正文/u.test(source)) bodyTime ??= time;
    }
  }

  if (times.size === 0) return null;
  return { time: bodyTime ?? times.values().next().value, conflict: times.size > 1 || normalized.includes('不一致') };
}

export function factsForPage(facts) {
  const quantity = Number.parseInt(knownFact(facts, '招标文件份数'), 10);
  const originalDeadline = knownFact(facts, '递交截止时间');
  const deadline = parseDeadline(originalDeadline);
  return {
    title: knownFact(facts, '项目名称'), code: knownFact(facts, '项目编号'),
    buyer: knownFact(facts, '采购人'), deadline: deadline?.time ?? null,
    deadlineConflict: deadline?.conflict ? originalDeadline : null,
    sourceCount: quantity > 0 ? quantity : null,
  };
}

export function createWorkflow(engine, scheduler) {
  const updates = new Map();

  async function update(project, action) {
    await engine.projectDir(project);
    const pending = (updates.get(project) ?? Promise.resolve()).catch(() => {}).then(action);
    updates.set(project, pending);
    try {
      return await pending;
    } finally {
      if (updates.get(project) === pending) updates.delete(project);
    }
  }

  async function stop(project) {
    const run = await scheduler.stop(project);
    await engine.meta(project, { run_intent: 'paused' });
    return run;
  }

  return {
    start: (project, until) => update(project, () => scheduler.start(project, until)),
    stop: project => update(project, () => stop(project)),
    async gate(project, number, { skip = false, review = false } = {}) {
      if (!Number.isInteger(number) || number < 1 || number > 6
        || typeof skip !== 'boolean' || typeof review !== 'boolean') {
        throw failure('bad-gate', '关口参数无效。');
      }
      return update(project, async () => {
        const before = scheduler.run(project);
        if (number >= 4 && before.state === 'running' && ['check', 'chapter-rewrite'].includes(before.until)) {
          throw failure('running', '请等待逐段检查或单章重写完成。');
        }
        const info = await engine.gate(project, number, skip, review);
        if (info.done) {
          scheduler.complete(project);
          return info;
        }
        if (info.meta.run_intent !== 'running' || scheduler.run(project).state === 'running') return info;
        if (before.until === 'views') return info;
        await scheduler.start(project, ['interpret', 'outline', 'check', 'chapter-rewrite'].includes(before.until) ? null : before.until);
        return info;
      });
    },
    rerun: (project, step, reselect = false) => update(project, async () => {
      if (typeof step !== 'string' || !/^[a-z]+$/u.test(step)) throw failure('bad-step', '步骤名无效。');
      const run = scheduler.run(project);
      const info = await engine.status(project);
      if (!info.steps.some(item => item.name === step)) throw failure('bad-step', '步骤名无效。');
      if (typeof reselect !== 'boolean' || (reselect && (step !== 'rewrite' || info.gate !== 6))) {
        throw failure('bad-step', '只能从⑥返回⑤重新选择补件。');
      }
      const resume = run.state === 'running' || (run.state === 'gate' && info.meta.run_intent === 'running');
      await scheduler.stop(project);
      const result = await engine.rerun(project, step, reselect);
      if (resume) await scheduler.start(project, run.until === 'views' ? 'views' : null);
      return result;
    }),
    requeue: (project, step) => update(project, async () => {
      const run = scheduler.run(project);
      const result = await engine.requeue(project, step);
      if (result.count && run.state !== 'running' && run.until !== 'views') {
        const info = await engine.status(project);
        const checkActive = info.steps.some(item => item.name === 'check' && item.status === 'active');
        if (checkActive && (info.check_backfill || info.gate)) {
          await scheduler.start(project, 'check', () => engine.written('start-check', project));
        } else if (info.meta.run_intent === 'running' && run.state === 'gate') {
          await scheduler.start(project);
        }
      }
      return result;
    }),
    reviewInterpret: (project, command, form) => update(project, () => engine.reviewInterpret(project, command, form)),
    redoInterpret: (project, form) => update(project, async () => {
      const info = await engine.status(project);
      let result;
      const run = await scheduler.start(project, 'interpret', async () => {
        // 暂停或模型调用失败后，沿用已经出好的题和待审记录。
        result = info.interpret_redo ? { step: info.interpret_redo }
          : await engine.reviewInterpret(project, 'redo-interpret', form);
      });
      return { ...result, run };
    }),
    editOutline: (project, command, form) => update(project, () => engine.editOutline(project, command, form)),
    adjustOutline: (project, form) => update(project, async () => {
      const info = await engine.status(project);
      let result;
      const run = await scheduler.start(project, 'outline', async () => {
        result = info.outline_redo ? { step: 'outline' } : await engine.editOutline(project, 'adjust-outline', form);
      });
      return { ...result, run };
    }),
    editWritten: (project, command, form) => update(project, () => engine.written(command, project, form)),
    runWritten: (project, command, form) => update(project, async () => {
      const until = command === 'start-check' ? 'check' : 'chapter-rewrite';
      const previous = scheduler.run(project);
      if (previous.state === 'running' && previous.until === until) return { run: previous };
      const run = await scheduler.start(project, until, () => engine.written(command, project, form));
      return { run };
    }),
    archive: (project, stopRun = false) => update(project, async () => {
      if (typeof stopRun !== 'boolean') throw failure('bad-archive', '停止运行选项无效。');
      if (stopRun) await stop(project);
      return engine.meta(project, { archived: true });
    }),
    restore: project => update(project, async () => {
      const { done } = await engine.status(project);
      return { ...await engine.meta(project, { archived: false }), done };
    }),
    result: (project, result) => update(project, () => engine.meta(project, { result })),
  };
}
