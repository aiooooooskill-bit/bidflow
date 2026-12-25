import { randomUUID } from 'node:crypto';
import { copyFile, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { Readable } from 'node:stream';
import { imageMime } from './files.js';
import { recognitionQueue } from './recognition.js';
import { ask, currentRoute } from './model.js';
import { failure } from './projects.js';

const operations = new Set([
  'reviewRead', 'reviewSave', 'recognizeStart', 'caseOrder', 'invoiceSave', 'invoiceDelete', 'caseLinks',
  'subjectDelete', 'documentDelete', 'profileFieldDelete', 'personScanDelete', 'legalDelete',
  'snapshot', 'module', 'profileSave', 'subjectCreate', 'subjectAdd', 'licenseDecide', 'representativeSave', 'agentDelete', 'moduleSave', 'moduleDelete', 'moduleGroupDelete', 'moduleImport',
  'assignOwner', 'subjectChoices', 'documentSave', 'rosterPreview', 'rosterImport', 'personSave', 'personDelete',
  'personIntakeAdd', 'personIntakeChoose', 'personIntakeDelete', 'personIntakeSave', 'caseSave', 'caseDelete',
]);
const uploadToken = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gu;
const ttl = 60 * 60_000;

async function validateUpload(path) {
  const handle = await open(path, 'r');
  const magic = Buffer.alloc(12);
  try {
    await handle.read(magic, 0, magic.length, 0);
  } finally {
    await handle.close();
  }
  const ext = extname(path).toLowerCase();
  const valid = {
    '.docx': () => magic.readUInt32LE() === 0x04034b50,
    '.xlsx': () => magic.readUInt32LE() === 0x04034b50,
    '.pdf': () => magic.toString('ascii', 0, 5) === '%PDF-',
    '.png': () => magic.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    '.jpg': () => magic[0] === 255 && magic[1] === 216 && magic[2] === 255,
    '.gif': () => /^GIF8[79]a/u.test(magic.toString('ascii')),
    '.bmp': () => magic.toString('ascii', 0, 2) === 'BM',
  }[ext === '.jpeg' ? '.jpg' : ext];
  if (!valid?.()) throw failure('bad-upload', '资料内容与文件格式不一致。');
}

export function createLibrary(ctx, config, engine, files, lifetime) {
  const staged = new Map();
  let recovered;
  const queue = recognitionQueue(ctx, config, engine, lifetime, () => { recovered = undefined; });

  // 宿主重启或收尾失败后，档案里会留下没有任务在跑的“识别中”，首次操作前改为可重试。
  function recover() {
    recovered ??= engine.library('recognizeRecover', { active: queue.versions() }, {}, lifetime).catch(error => {
      recovered = undefined;
      throw error;
    });
    return recovered;
  }

  async function sweep() {
    for (const [token, upload] of staged) {
      if (upload.users || upload.expires > Date.now()) continue;
      staged.delete(token);
      await rm(upload.dir, { force: true, recursive: true });
    }
  }

  async function upload(request, signal) {
    await sweep();
    return files.uploadLibrary(request, signal, async (path, bytes) => {
      await validateUpload(path);
      const token = randomUUID();
      const dir = await mkdtemp(join(tmpdir(), 'bidflow-library-upload-'));
      try {
        const name = basename(path);
        const file = join(dir, name);
        await copyFile(path, file);
        signal.throwIfAborted();
        staged.set(token, { dir, path: file, expires: Date.now() + ttl, users: 0 });
        return { token, name, bytes };
      } catch (error) {
        await rm(dir, { force: true, recursive: true });
        throw error;
      }
    });
  }

  async function call(operation, form, signal) {
    const files = {};
    const held = [];
    const tokens = new Set(JSON.stringify(form).match(uploadToken) ?? []);
    for (const token of tokens) {
      const entry = staged.get(token);
      if (!entry || entry.expires < Date.now()) continue;
      entry.users++;
      entry.expires = Date.now() + ttl;
      held.push(entry);
      files[token] = entry.path;
    }
    try {
      return await engine.library(operation, form, files, signal);
    } finally {
      for (const entry of held) entry.users--;
    }
  }

  async function action(operation, form, requestSignal) {
    if (!form || typeof form !== 'object' || Array.isArray(form)) throw failure('bad-request', '资料库参数必须是对象。');
    const signal = AbortSignal.any([lifetime, requestSignal]);
    await sweep();
    if (operation === 'recognizeCancel' || operations.has(operation)) await recover();
    if (operation === 'recognizeCancel') return queue.cancel(form);
    if (operations.has(operation)) {
      const value = await call(operation, form, signal);
      for (const ref of value.jobs ?? []) queue.enqueue(ref);
      return value;
    }
    if (operation !== 'profileExtract' && operation !== 'resumeDraft') {
      throw failure('bad-request', '未知的资料库操作。');
    }
    const route = currentRoute(ctx, config);
    if (route.provider !== 'qwen' || !route.model) throw failure('bad-model', '请在 DSH 或插件配置中选择 qwen 通道的本地模型。');
    const { prompt, context } = await call(operation + 'Task', form, signal);
    let question = prompt;
    for (let attempt = 1; ; attempt++) {
      const { text } = await ask(ctx, route, [question], signal, config.timeoutMs);
      try {
        return await call(operation + 'Check', { context, answer: text }, signal);
      } catch (error) {
        if (attempt === 2 || signal.aborted || error.code !== 'bidflow/engine-failed') throw error;
        question = prompt + '\n\n上一轮校验失败，请按上述 JSON 格式重新作答。' + error.message;
      }
    }
  }

  async function asset(form, signal) {
    const parts = await call('asset', form, AbortSignal.any([lifetime, signal]));
    return files.libraryAsset(parts);
  }

  async function download(form, signal) {
    const dir = await mkdtemp(join(tmpdir(), 'bidflow-watermark-'));
    try {
      const path = join(dir, 'output');
      const { mime, ext } = await engine.library('download', form, {}, AbortSignal.any([lifetime, signal]), path);
      const handle = await open(path, 'r');
      const headers = { 'content-type': mime, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
      if (form.library !== 'thumbnail') {
        const name = basename(form.file, extname(form.file)) + ext;
        headers['content-disposition'] = "attachment; filename*=UTF-8''" + encodeURIComponent(name);
      }
      return new Response(Readable.toWeb(handle.createReadStream()), { headers });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  return {
    action, upload, download,
    async preview(form, signal) {
      const { path, handle } = await asset(form, signal);
      await handle.close();
      return path;
    },
    async thumbnail(form, signal) {
      if (form.kind !== '模块') return download(form, signal);
      const { path, handle } = await asset(form, signal);
      const mime = imageMime[extname(path.at(-1)).slice(1).toLowerCase()];
      if (!mime) {
        await handle.close();
        throw failure('bad-file', '这个文件请在页内预览。');
      }
      return new Response(Readable.toWeb(handle.createReadStream()), {
        headers: { 'content-type': mime, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
      });
    },
    async dispose() {
      await queue.dispose();
      const entries = [...staged.values()];
      staged.clear();
      await Promise.all(entries.map(entry => rm(entry.dir, { recursive: true, force: true })));
    },
  };
}
