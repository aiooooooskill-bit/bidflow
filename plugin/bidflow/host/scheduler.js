import { ask, currentRoute } from './model.js';
import { failure } from './projects.js';

const POLL_MS = 2000;
const scoped = ['interpret', 'outline', 'check', 'chapter-rewrite'];

function snapshot(project, run) {
  return {
    project,
    state: run?.state ?? 'idle',
    until: run?.until ?? null,
    startedAt: run?.startedAt ?? null,
    elapsedSeconds: run?.elapsedSeconds ?? null,
    inFlight: run?.jobs.size ?? 0,
    draining: Boolean(run && run.state !== 'running' && (run.leasing || run.jobs.size)),
    recentError: run?.recentError ?? null,
    failedStep: run?.failedStep ?? null,
    autoRetries: run?.autoRetries ?? 0,
    recent: run?.recent.slice() ?? [],
  };
}

export function createScheduler(ctx, config, engine, onTransition) {
  const records = new Map();
  const active = new Set();
  let occupied = 0;
  let pumping = false;
  let closed = false;
  let timer;

  function settle(run) {
    if (run.state !== 'running' && !run.leasing && !run.jobs.size) run.drained.resolve();
  }

  function end(run, state, error, { task, gate, silent } = {}) {
    if (run.state !== 'running') return;
    run.state = state;
    run.elapsedSeconds = (Date.now() - Date.parse(run.startedAt)) / 1000;
    if (error) {
      run.recentError = task ? `${task.key}：${error.message}` : error.message;
      run.failedStep = task?.step;
      run.autoRetries = error.autoRetries;
    }
    active.delete(run);
    run.controller.abort();
    settle(run);
    if (!silent) onTransition?.({ project: run.project, until: run.until, state, gate,
      step: task?.step, error: error?.message });
  }

  async function warm(run, hash) {
    const signal = run.controller.signal;
    const prefix = await engine.prefix(run.project, signal);
    if (prefix.hash !== hash) throw new Error('全文前缀已变化，请重新启动运行。');
    await ask(ctx, run.route, 1, [prefix.text], signal, config.timeoutMs);
    return prefix.text;
  }

  async function execute(run, task) {
    const signal = run.controller.signal;
    let submitted = false;
    try {
      signal.throwIfAborted();
      const parts = [task.prompt];
      if (task.prefix_hash) {
        // 同一运行中的共享题等待同一个预热请求。
        if (run.prefix?.hash !== task.prefix_hash) {
          run.prefix = { hash: task.prefix_hash, ready: warm(run, task.prefix_hash) };
        }
        parts.unshift(await run.prefix.ready);
      }
      const { text, seconds } = await ask(ctx, run.route, task.max_tokens, parts, signal, config.timeoutMs);
      await engine.submit(run.project, task.key, text, seconds, signal);
      submitted = true;
      run.recent.unshift({ key: task.key, seconds, isRetry: task.attempt > 1 });
      if (run.recent.length > 20) run.recent.pop();
    } catch (error) {
      if (!signal.aborted) end(run, 'error', error, { task });
    } finally {
      if (!submitted) {
        try {
          await engine.release(run.project, task.key);
        } catch (error) {
          run.recentError = [run.recentError, `释放 ${task.key} 失败：${error.message}`].filter(Boolean).join('；');
        }
      }
      run.jobs.delete(task.key);
      occupied--;
      run.settled++;
      run.nextCheck = 0;
      settle(run);
      wake();
    }
  }

  async function fill(run) {
    run.leasing = true;
    const settled = run.settled;
    try {
      // 领题命令即使遇到停止也要读回结果，才能释放刚租出的题。
      const batch = await engine.lease(run.project, run.until);
      const task = batch.tasks[0];
      if (task) {
        occupied++;
        run.jobs.add(task.key);
        void execute(run, task);
      } else if (run.state === 'running' && run.settled === settled) {
        if (run.jobs.size) run.nextCheck = Infinity;
        else if (run.until === 'interpret' && batch.interpret_done) end(run, 'idle');
        else if (run.until === 'outline' && batch.outline_done) end(run, 'idle');
        else if (['check', 'chapter-rewrite'].includes(run.until) && batch.isolated_done) end(run, 'idle');
        else if (batch.done || (run.until === 'views' && !batch.waiting_steps.includes('views'))) end(run, 'done');
        else if (batch.paused) end(run, 'stopped');
        else if (batch.gate) {
          const info = await engine.status(run.project);
          if (info.gate === batch.gate) end(run, 'gate', undefined, { gate: info.gate });
          else run.nextCheck = 0;
        }
        else if (batch.leased) run.nextCheck = performance.now() + POLL_MS;
        else end(run, 'error', new Error('所需步骤尚未完成，当前没有可领的题。'));
      }
    } catch (error) {
      end(run, 'error', error);
    } finally {
      run.leasing = false;
      settle(run);
    }
  }

  async function pump() {
    pumping = true;
    try {
      while (!closed && occupied < config.concurrency) {
        const now = performance.now();
        const run = [...active].find(candidate => candidate.nextCheck <= now);
        if (!run) break;
        await fill(run);
        // 领题期间新启动的项目也参与下一轮分配。
        if (active.delete(run)) active.add(run);
      }
    } finally {
      pumping = false;
      if (closed || occupied >= config.concurrency) return;
      const next = Math.min(...[...active].map(run => run.nextCheck));
      if (Number.isFinite(next)) timer = setTimeout(wake, Math.max(0, next - performance.now()));
    }
  }

  function wake() {
    if (closed || pumping) return;
    clearTimeout(timer);
    void pump();
  }

  return {
    run: project => snapshot(project, records.get(project)),
    async start(project, until = null, prepare) {
      if (until === 'all') until = null;
      if (until !== null && until !== 'views' && !(prepare && scoped.includes(until))) {
        throw failure('bad-until', '运行范围可选 views 或 all。');
      }
      await engine.projectDir(project);
      if (closed) throw failure('unloaded', 'bidflow 已卸载。');
      const previous = records.get(project);
      if (previous?.state === 'running') {
        if (prepare) throw failure('running', '请等待当前运行停止后再提交调整。');
        return snapshot(project, previous);
      }
      if (previous?.leasing || previous?.jobs.size) throw failure('draining', '正在释放该项目的租题。');
      const route = currentRoute(ctx, config);
      if (route.provider !== 'qwen' || !route.model) {
        throw failure('bad-model', '请在 DSH 或插件配置中选择 qwen 通道的本地模型。');
      }
      if (prepare) await prepare();
      else await engine.meta(project, { run_intent: 'running' });
      if (closed) throw failure('unloaded', 'bidflow 已卸载。');
      const run = {
        project, until, route, state: 'running', startedAt: new Date().toISOString(),
        controller: new AbortController(), drained: Promise.withResolvers(),
        jobs: new Set(), recent: previous?.recent.slice() ?? [], recentError: null,
        leasing: false, settled: 0, nextCheck: 0,
      };
      records.set(project, run);
      active.add(run);
      onTransition?.({ project, until, state: run.state });
      wake();
      return snapshot(project, run);
    },
    async stop(project) {
      await engine.projectDir(project);
      const run = records.get(project);
      if (run) {
        end(run, 'stopped');
        if (run.state === 'gate') run.state = 'stopped';
        wake();
        await run.drained.promise;
      }
      return snapshot(project, run);
    },
    complete(project) {
      const run = records.get(project);
      if (!run) return;
      end(run, 'done', undefined, { silent: true });
      run.state = 'done';
    },
    dispose() {
      closed = true;
      clearTimeout(timer);
      for (const run of active) end(run, 'stopped');
      return Promise.all([...records.values()].map(run => run.drained.promise));
    },
  };
}
