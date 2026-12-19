import { setTimeout as delay } from 'node:timers/promises';

// 项目写作、资料识别和档案抽取共用同一批模型名额。
export function modelContext(ctx, concurrency) {
  const waiting = new Set();
  let free = concurrency;
  async function acquire(signal) {
    signal.throwIfAborted();
    if (free) {
      free--;
      return;
    }
    const slot = Promise.withResolvers();
    const abort = () => { waiting.delete(slot); slot.reject(signal.reason); };
    waiting.add(slot);
    signal.addEventListener('abort', abort, { once: true });
    try { await slot.promise; }
    finally { signal.removeEventListener('abort', abort); }
  }
  function release() {
    const next = waiting.values().next().value;
    if (next) {
      waiting.delete(next);
      next.resolve();
    } else free++;
  }
  return { agentDefaultModel: ctx.agentDefaultModel, attachments: ctx.attachments, llm: ctx.llm, acquire, release };
}

export function currentRoute(ctx, config) {
  const current = ctx.agentDefaultModel.currentSelection();
  return {
    provider: config.provider || current.provider,
    model: config.model || current.model,
    effort: config.reasoningEffort === 'follow' ? current.reasoningEffort : config.reasoningEffort,
  };
}

export async function streamOnce(ctx, route, maxTokens, parts, signal, image) {
  await ctx.acquire?.(signal);
  try {
    signal.throwIfAborted();
    return await readStream(ctx, route, maxTokens, parts, signal, image);
  } finally {
    ctx.release?.();
  }
}

async function readStream(ctx, { provider, model, effort }, maxTokens, parts, signal, image) {
  const call = await ctx.llm.prepareCall({
    provider, model, maxTokens, ...(effort ? { reasoningEffort: effort } : {}),
  }, signal);
  signal.throwIfAborted();
  const messages = parts.map(text => ({ role: 'user', content: [{ type: 'text', text }] }));
  if (image) {
    const attachment = await ctx.attachments.saveImage({ data: Buffer.from(image, 'base64'), mediaType: 'image/jpeg' });
    signal.throwIfAborted();
    messages[0].content.push({ type: 'image', attachment });
  }
  const result = { text: '', reasoningChars: 0, usage: null, finish: null };
  for await (const chunk of call.stream({ ...call.config, messages, signal })) {
    signal.throwIfAborted();
    switch (chunk.type) {
      case 'text-delta': result.text += chunk.text; break;
      case 'reasoning-delta': result.reasoningChars += chunk.text.length; break;
      case 'usage': result.usage = chunk.usage; break;
      case 'finish': result.finish = chunk.reason; break;
    }
  }
  signal.throwIfAborted();
  const kind = result.finish?.kind;
  if (kind !== 'stop' && kind !== 'max-tokens') {
    const reason = result.finish?.failure?.message ?? kind ?? '缺少结束标记';
    throw new Error(`模型流结束异常（${reason}）。`);
  }
  return result;
}

export async function ask(ctx, route, maxTokens, parts, signal, timeoutMs) {
  let elapsedMs = 0;
  for (const attempt of [1, 2]) {
    signal.throwIfAborted();
    const started = performance.now();
    const timeout = AbortSignal.timeout(timeoutMs);
    try {
      const value = await streamOnce(ctx, route, maxTokens, parts, AbortSignal.any([signal, timeout]));
      if (maxTokens !== 1 && !value.text.trim()) throw new Error('模型未返回答案文本。');
      elapsedMs += performance.now() - started;
      return { ...value, seconds: elapsedMs / 1000 };
    } catch (error) {
      signal.throwIfAborted();
      if (attempt === 2) {
        const failure = timeout.aborted ? new Error(`模型调用超过 ${timeoutMs} 毫秒。`) : error;
        if (Object.isExtensible(failure)) failure.autoRetries = attempt - 1;
        throw failure;
      }
      elapsedMs += performance.now() - started;
      await delay(3000, undefined, { signal });
    }
  }
}
