import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { attachment, openFile } from './files.js';
import { failure, statIfPresent } from './projects.js';

const DAY = 24 * 60 * 60_000;
const EXPORT_NAME = /^bidflow-训练数据-\d{4}-\d{2}-\d{2}\.jsonl$/u;
const TICKET = /^[0-9a-f]{32}$/u;

export function createKnowledge(engine, lifetime) {
  let evaluation = { state: 'idle' };
  let active;
  const exports = new Map();

  async function runEvaluation(id) {
    const plan = await engine.knowledge('evalPlan', { id }, lifetime);
    const batch = randomUUID().replaceAll('-', '');
    let index = 0;
    for (const run of plan.runs) {
      lifetime.throwIfAborted();
      evaluation = { ...evaluation, total: plan.runs.length, completed: index,
        current: run, repeat: run.dataset === 'tune' ? index + 1 : null };
      const args = ['--save', 'p37-' + batch + '-' + (++index),
        ...(id === undefined ? [] : ['--pending', id]), '--', run.project];
      const stdout = await engine.evaluate(args, lifetime);
      const score = JSON.parse(stdout.trim());
      const revision = id === undefined ? score.wiki_revision : score.pending_revision;
      if (revision !== plan.revision) {
        throw failure('eval-stale', '评测期间知识库或待审条目已变化，请重新运行。');
      }
      evaluation = { ...evaluation, completed: index };
    }
    evaluation = { ...evaluation, state: 'done', current: null };
  }

  function start(id) {
    if (active) throw failure('eval-running', '已有评测运行中。');
    if (id !== undefined && (typeof id !== 'string' || !id.trim())) {
      throw failure('bad-eval', '请选择待审条目。');
    }
    evaluation = { state: 'running', id: id ?? null, total: id === undefined ? 2 : 3, completed: 0, current: null };
    active = runEvaluation(id).catch(error => {
      const message = error.stderr?.trim().split('\n').at(-1) || error.message;
      evaluation = { ...evaluation, state: 'error', current: null, message };
    }).finally(() => { active = undefined; });
    return evaluation;
  }

  async function directory(cwd, name) {
    const parent = join(cwd, '.bidflow');
    for (const path of [parent, join(parent, name)]) {
      await mkdir(path, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
      if (!(await statIfPresent(path))?.isDirectory()) throw failure('bad-file', '成长文件目录无效。');
    }
    return join(parent, name);
  }

  async function prune(folder, pattern, keep) {
    const now = Date.now();
    for (const name of await readdir(folder)) {
      if (name === keep || !pattern.test(name)) continue;
      const path = join(folder, name);
      const info = await statIfPresent(path);
      if (info?.isFile() && now - info.mtimeMs > DAY) {
        await unlink(path).catch(error => { if (error.code !== 'ENOENT') throw error; });
      }
    }
  }

  async function preview(form, signal) {
    const { content } = await engine.growthPage('preview', form, signal);
    const folder = await directory(engine.dataRoot, 'growth-preview');
    let suffix = form.part === 'question' ? '.md' : '.txt';
    if (form.part === 'answer') {
      try {
        JSON.parse(content);
        suffix = '.json';
      } catch {
        // 按普通文本预览无法解析为 JSON 的答案。
      }
    }
    const file = createHash('sha256').update(content).digest('hex') + suffix;
    await prune(folder, /^[0-9a-f]{64}\.(?:md|json|txt)$/u, file);
    const path = join(folder, file);
    const info = await statIfPresent(path);
    if (info && !info.isFile()) throw failure('bad-file', '样本预览文件无效。');
    if (!info || Date.now() - info.mtimeMs > DAY / 2) {
      const temp = join(folder, '.' + randomUUID());
      try {
        await writeFile(temp, content, { mode: 0o600, flag: 'wx' });
        await rename(temp, path);
      } finally {
        await unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error; });
      }
    }
    return ['.bidflow', 'growth-preview', file];
  }

  async function exportDataset(signal) {
    const folder = await directory(engine.dataRoot, 'growth-export');
    const ticket = randomUUID().replaceAll('-', '');
    await prune(folder, /^[0-9a-f]{32}\.jsonl$/u);
    for (const [key, value] of exports) if (value.expires <= Date.now()) exports.delete(key);
    const path = join(folder, ticket + '.jsonl');
    const result = await engine.growthPage('export', {}, signal, path);
    exports.set(ticket, { file: result.file, path, expires: Date.now() + DAY });
    return { ...result, ticket };
  }

  return {
    status: () => evaluation,
    start,
    dispose: () => active,
    preview,
    exportDataset,
    async download(ticket) {
      const item = TICKET.test(ticket ?? '') && exports.get(ticket);
      if (!item || item.expires <= Date.now() || !EXPORT_NAME.test(item.file)) {
        throw failure('file-not-found', '训练数据集下载已失效。');
      }
      const handle = await openFile(item.path);
      if (!handle) throw failure('file-not-found', '训练数据集文件不存在。');
      return attachment(handle, item.file, 'application/x-ndjson; charset=utf-8', 'bidflow.jsonl');
    },
  };
}
