import { randomUUID } from 'node:crypto';
import { copyFile, mkdtemp, open, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { failure } from './projects.js';

const ttl = 60 * 60_000;
const legacy = { '.doc': 'docx', '.xls': 'xlsx' };

async function magic(path, ext) {
  const handle = await open(path, 'r');
  try {
    const block = Buffer.alloc(4);
    await handle.read(block, 0, 4, 0);
    if (block.readUInt32BE() !== (legacy[ext] ? 0xd0cf11e0 : 0x504b0304)) {
      throw failure('bad-upload', '招标文件内容与 ' + ext + ' 格式不一致。');
    }
  } finally {
    await handle.close();
  }
}

async function convert(kit, file, ext, bytes, token, signal) {
  if (!kit?.convertTo) throw failure('office-unavailable', '未找到 DSH 的 Office 转换组件，请检查安装或上传新版 Word、Excel 文件。');
  const format = legacy[ext];
  const name = file.name + 'x';
  try {
    const source = { key: token, version: token, bytes,
      async read(readSignal, maxBytes) {
        if (bytes > maxBytes) throw failure('upload-too-large', '文件超过 Office 组件的大小限制。');
        const content = await readFile(file.path, { signal: readSignal });
        return { bytes: content, version: token };
      } };
    const result = await kit.convertTo({ extension: ext.slice(1), format, source,
      output: { owner: token, name } }, signal);
    signal.throwIfAborted();
    file.converted = join(file.dir, name);
    await copyFile(result.path, file.converted);
    await magic(file.converted, '.' + format);
  } catch (error) {
    signal.throwIfAborted();
    const why = error.code === 'unavailable' ? 'DSH 的 Office 转换组件不可用' : '请检查文件是否损坏或加密';
    throw failure('conversion-failed', file.name + ' 转换失败，' + why + '。也可以另存为 .' + format + ' 再上传。');
  }
}

export function createUploads(engine, kit, withUpload, header) {
  const staged = new Map();

  async function discard(token) {
    const file = staged.get(token);
    if (!file || file.busy) return;
    staged.delete(token);
    clearTimeout(file.timer);
    await rm(file.dir, { recursive: true, force: true });
  }

  async function stage(request, signal) {
    const name = header(request, 'x-bidflow-filename').replace(/\.[^.]+$/u, ext => ext.toLowerCase());
    if (!/^[^./\\\u0000-\u001f\u007f][^/\\\u0000-\u001f\u007f]*\.(docx?|xlsx?)$/u.test(name)
        || name.startsWith('~$') || Buffer.byteLength(name) > 254) {
      throw failure('bad-file', '请选择有效的 .doc、.docx、.xls 或 .xlsx 文件。');
    }
    return withUpload(request, signal, name, '招标文件', async (path, bytes) => {
      const ext = extname(name);
      await magic(path, ext);
      const token = randomUUID();
      const dir = await mkdtemp(join(tmpdir(), 'bidflow-source-'));
      const file = { dir, name, path: join(dir, name), expires: Date.now() + ttl };
      try {
        await copyFile(path, file.path);
        if (legacy[ext]) await convert(kit(), file, ext, bytes, token, signal);
        signal.throwIfAborted();
        file.timer = setTimeout(() => discard(token).catch(() => {}), ttl);
        file.timer.unref();
        staged.set(token, file);
        return { token, name };
      } catch (error) {
        await rm(dir, { recursive: true, force: true });
        throw error;
      }
    });
  }

  async function batch({ tokens, project, settings, owners, selected, added, confirmed, bidDate }, signal, inspect, raw = false) {
    if (!inspect && typeof project !== 'string') throw failure('bad-project', '请填写有效的项目名。');
    if (!Array.isArray(tokens) || !tokens.length || new Set(tokens).size !== tokens.length) {
      throw failure('bad-upload', '请选择文件，不能重复上传。');
    }
    const files = tokens.map(token => staged.get(token));
    if (files.some(f => !f || f.expires <= Date.now() || f.busy)) {
      throw failure('bad-upload', '上传已过期或文件正在处理，请稍后重试或重新上传。');
    }
    if (new Set(files.map(f => f.name.normalize().toLowerCase())).size !== files.length) {
      throw failure('bad-upload', '文件重名，请更名后一起上传。');
    }
    for (const file of files) file.busy = true;
    let done = false;
    try {
      let meta;
      if (!inspect) {
        if (!Array.isArray(settings?.gates) || settings.gates.some(n => !Number.isInteger(n) || n < 1 || n > 6)
            || !settings.bidder || !settings.representative) {
          throw failure('bad-upload', '投标主体、授权代表或关口设置无效。');
        }
        meta = { gates: settings.gates, run_intent: 'paused' };
      }
      // 答卷绑定有序的上传令牌，调整归属、确认时均由后端重新核对，客户端不能替换答卷。
      const key = tokens.join('/');
      const recognition = files[0].batchKey === key ? files[0].recognition : undefined;
      if (!raw && !inspect && !recognition) throw failure('bad-upload', '请先读取招标文件。');
      const result = await engine.importFiles(inspect ? null : project, files, meta,
        { owners, selected, added, confirmed, bidDate, recognition, bidder: settings?.bidder,
          representative: settings?.representative, version: settings?.version }, signal, raw);
      if (inspect && !raw) {
        const { attempts, error } = result.recognition;
        files[0].batchKey = key;
        files[0].recognition = { attempts, error };
      }
      done = !inspect;
      return result;
    } finally {
      for (const file of files) file.busy = false;
      await Promise.all(tokens.filter(token => raw || done || staged.get(token)?.expires <= Date.now()).map(discard));
    }
  }

  async function upload(request, signal) {
    const mode = request.headers.get('x-bidflow-upload-mode');
    if (mode === 'stage') return stage(request, signal);
    const inspect = mode === 'inspect';
    const project = header(request, 'x-bidflow-project');
    if (!inspect) await engine.checkCreate(project);
    const raw = header(request, 'x-bidflow-settings');
    let settings;
    if (raw && !inspect) {
      try { settings = JSON.parse(raw); } catch { throw failure('bad-upload', '投标主体、授权代表或关口设置无效。'); }
    }
    const { token } = await stage(request, signal);
    return batch({ tokens: [token], project, settings, bidDate: settings?.bidDate }, signal, inspect, true);
  }

  return { batch, upload, dispose: () => Promise.all([...staged.keys()].map(discard)) };
}
