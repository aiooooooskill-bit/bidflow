import { currentRoute, streamOnce } from './model.js';
import { failure } from './projects.js';

function reason(error) {
  return error.message.replace(/^bid library（资料库）失败：/u, '');
}

function qwenRoute(ctx, config) {
  const route = currentRoute(ctx, config);
  if (route.provider !== 'qwen' || !route.model) throw failure('bad-model', '请先选择 qwen 通道的本地模型。');
  return route;
}

function checkBody(text, finish, reasoningChars) {
  if (!text.trim()) throw failure('engine-failed',
    '模型未返回正文（结束原因 ' + finish.kind + '，推理 ' + reasoningChars + ' 字符），请直接输出答案。');
  if (finish.kind !== 'stop') throw failure('engine-failed', '答案被截断，请精简。');
}

// 上传批次还没有项目。直接交给同一个 qwen 通道，核对失败才重问。
export async function recognizeCreation(ctx, config, prompt, check, signal) {
  const attempts = [];
  let question = prompt;
  try {
    const route = qwenRoute(ctx, config);
    for (let i = 0; i < 2; i++) {
      const start = performance.now();
      const { text, finish, reasoningChars } = await streamOnce(ctx, route, [question],
        AbortSignal.any([signal, AbortSignal.timeout(config.timeoutMs)]));
      signal.throwIfAborted();
      const attempt = { answer: text, finish: finish.kind, reasoningChars, ms: Math.round(performance.now() - start) };
      attempts.push(attempt);
      try {
        checkBody(text, finish, reasoningChars);
        return await check({ attempts });
      } catch (error) {
        if (signal.aborted || error.code !== 'bidflow/engine-failed') throw error;
        attempt.error = error.message.replace(/^bid lots（上传预览）失败：/u, '');
        if (i) throw error;
        question = prompt + '\n上一轮校验失败。' + attempt.error + '请按要求重新作答。';
      }
    }
  } catch (error) {
    signal.throwIfAborted();
    return check({ attempts, error: error.message || '模型不可用' });
  }
}

// 一条任务只占一个并发名额，逐页转写后统一抽取字段。
export function recognitionQueue(ctx, config, engine, lifetime, onStopFailed) {
  const jobs = new Map();
  let active = 0;

  async function recognize({ ref, controller, answers }) {
    const signal = AbortSignal.any([controller.signal, lifetime]);
    const route = qwenRoute(ctx, config);
    const pages = [];
    const retries = [];
    for (;;) {
      signal.throwIfAborted();
      answers.length = 0;
      const task = await engine.library('recognizeTask', { ...ref, pages }, {}, signal);
      if (task.page) { pages.push(task.page); continue; }
      const stage = task.stage ?? (task.image ? '第 ' + (pages.length + 1) + ' 页转写' : '字段抽取');
      const image = task.image && { data: Buffer.from(task.image, 'base64'), mediaType: task.mediaType ?? 'image/jpeg' };
      let question = task.prompt;
      for (let attempt = 0; attempt < 2; attempt++) {
        signal.throwIfAborted();
        const timeout = AbortSignal.timeout(config.timeoutMs);
        const { text, finish, reasoningChars } = await streamOnce(ctx, route, [question],
          AbortSignal.any([signal, timeout]), image);
        signal.throwIfAborted();
        answers.push({ stage, attempt: attempt + 1, finish: finish.kind, reasoningChars, answer: text });
        try {
          checkBody(text, finish, reasoningChars);
          const result = await engine.library('recognizeCheck', { ...ref, answer: text, retry: attempt > 0,
            ...(task.image ? { context: task.context } : { pages, retries }) }, {}, signal);
          if (!result.page) return;
          pages.push(result.page);
          break;
        } catch (error) {
          if (signal.aborted || error.code !== 'bidflow/engine-failed') throw error;
          const message = reason(error);
          if (attempt) throw failure('engine-failed', stage + '重问后仍失败。' + message);
          retries.push({ stage, finish: finish.kind, reasoningChars, answerChars: text.trim().length });
          question = task.image ? task.prompt + (task.stage ? '\n上一轮读表失败。' : '\n上一轮转写失败。') + message :
            (await engine.library('recognizeTask', { ...ref, pages }, {}, signal)).prompt +
              '\n上一轮校验失败。' + message + '请依照上面的要求重新作答，核对格式和原文依据。';
        }
      }
    }
  }

  async function stop(job, error) {
    const message = job.controller.signal.aborted || lifetime.aborted ? '' : reason(error);
    const form = { ...job.ref, error: message };
    if (message && job.answers.length) form.failed_answers = job.answers;
    try {
      await engine.library('recognizeStop', form, {});
    } catch (e) {
      // 原件已被替换或删除时，旧任务不能再落盘。
      if (e.code !== 'bidflow/engine-failed') throw e;
    }
  }

  function drain() {
    for (const [key, job] of jobs) {
      if (lifetime.aborted || active >= config.concurrency) return;
      if (job.work) continue;
      active++;
      // 收尾失败只影响这一条。未处理的拒绝会让整个 DSH 退出。
      job.work = recognize(job).catch(error => stop(job, error)).catch(error => {
        console.warn('bidflow 识别收尾失败', error.message);
        onStopFailed();
      }).finally(() => {
        jobs.delete(key);
        active--;
        drain();
      });
    }
  }

  async function cancel(version) {
    const job = jobs.get(version);
    if (!job) return;
    job.controller.abort();
    if (job.work) await job.work;
    else {
      jobs.delete(version);
      await stop(job);
    }
  }

  return {
    versions: () => [...jobs.keys()],
    enqueue(ref) {
      if (lifetime.aborted || jobs.has(ref.version)) return;
      for (const job of jobs.values()) {
        const old = job.ref;
        if (old.kind === ref.kind && old.name === ref.name && (old.file === ref.file || ref.kind === '业绩')) {
          job.controller.abort();
        }
      }
      jobs.set(ref.version, { ref, controller: new AbortController(), answers: [] });
      drain();
    },
    async cancel(ref) {
      if (jobs.has(ref.version)) await cancel(ref.version);
      else await engine.library('recognizeStop', ref, {});
      return {};
    },
    dispose: () => Promise.all([...jobs.keys()].map(cancel)),
  };
}
