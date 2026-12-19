import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { readText } from './files.js';

// 引擎的 gate 是编号，gates 只记录各编号的状态。名称与项目页的六个关口对应。
const gates = ['① 解读', '② 目录编排', '③ 资料选用', '④ 待补信息核对', '⑤ 审查（可选）', '⑥ 终稿'];
const localSteps = { interpret: '解读重做', outline: '目录调整', check: '逐段检查', 'chapter-rewrite': '单章重写' };
const states = {
  active: '进行中', running: '运行中', waiting: '等待中', pending: '排队中', leased: '已领取', gave_up: '已放弃',
  gate: '等待确认', idle: '空闲', paused: '已暂停', stopped: '已停止', done: '已完成', error: '出错',
};

async function startText(engine, project, meta, until) {
  let name = project;
  if (meta.parent) {
    const parent = await engine.projectDir(meta.parent);
    const { lots = [] } = JSON.parse(await readText(join(parent, 'lots.json')) || '{}');
    const lot = lots.find(row => row.id === meta.lot);
    if (lot) {
      const budget = lot.budget ? '，预算 ' + lot.budget : '';
      name += `（共 ${lots.length} 包，本包：${lot.name || '包' + meta.lot}${budget}）`;
    }
  }
  return until === 'views' ? `开始解读：${name}。运行到 ① 解读确认。` : `继续全流程：${name}。运行全流程。`;
}

async function errorText(engine, { project, until, step, error }, signal) {
  // 出错时状态查询本身也可能失败，仍要保留原始报错。
  const { steps = [] } = await engine.status(project, signal).catch(() => ({}));
  const title = steps.find(row => row.name === step)?.title ?? localSteps[until]
    ?? steps.find(row => row.status === 'active')?.title
    ?? steps.find(row => row.status === 'waiting')?.title ?? '流程调度';
  const reason = (error || '未收到错误详情。')
    .replace(/^bid [\w-]+（.*?）失败：/u, '')
    .replace(/\b([a-z-]+)\/[\w.-]+/gu, (key, name) =>
      name === step || name === until || steps.some(row => row.name === name) ? '该子任务' : key)
    .replace(/\b[a-z_]+\b/gu, word => Object.hasOwn(states, word) ? states[word] : word);
  return `${project}的“${title}”出错，运行已停止。报错原文：${reason}`;
}

export function createNotices(ctx, engine, files, signal) {
  const pending = new Map();

  async function send(event) {
    const { project, state, until, gate } = event;
    signal.throwIfAborted();
    const { sessionId } = await files.session(project);
    if (!sessionId) return;
    const dir = await engine.projectDir(project);
    const meta = JSON.parse(await readText(join(dir, 'meta.json')) || '{}');
    if (meta.children) return;

    let body;
    if (state === 'running') body = await startText(engine, project, meta, until);
    if (state === 'gate') body = gates[gate - 1] + '完成，等你确认。';
    if (state === 'error') body = await errorText(engine, event, signal);
    if (state === 'done') body = until === 'views' ? '解读已全部完成。' : '全流程完成。';
    const text = '【bidflow 通知】' + body.replace(/\bU(\d+)\b/gu, (_, n) => '位置' + Number(n));
    signal.throwIfAborted();
    await ctx.sessionController.prompt({
      requestId: randomUUID(), sessionId, mode: 'queue', content: [{ type: 'text', text }],
    }, signal);
  }

  // 只串行等待同一项目的入队回执，调度器和其他项目不等待会话。
  return event => {
    const { project, state, until } = event;
    if (signal.aborted || !['running', 'gate', 'error', 'done'].includes(state)) return;
    if (state !== 'error' && until !== null && until !== 'views') return;
    const next = (pending.get(project) ?? Promise.resolve()).then(() => send(event)).catch(error => {
      if (!signal.aborted && error?.code !== 'session/not-found') {
        (ctx.logger ?? console).warn(`bidflow 项目“${project}”的会话通知发送失败：${error?.message ?? error}`);
      }
    }).finally(() => {
      if (pending.get(project) === next) pending.delete(project);
    });
    pending.set(project, next);
  };
}
