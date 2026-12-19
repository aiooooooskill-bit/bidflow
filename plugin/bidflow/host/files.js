import { createUploads } from './uploads.js';
import { constants, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, open, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { failure, statIfPresent } from './projects.js';

const MAX_UPLOAD = 50 * 1024 * 1024;
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const isDocx = name => /\.docx$/iu.test(name) && !name.startsWith('~$');
const isInput = name => /\.(docx?|xlsx?)$/iu.test(name) && !name.startsWith('~$');
const isOutputDocx = name => isDocx(name) && name.toLowerCase() !== '封面.docx';
const isView = name => /^(?:0[1-9]|1[1-5])-.+\.md$/iu.test(name);
const sessionFile = '.dsh-session.json';

export const imageMime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp' };

function validFile(name, extension) {
  return typeof name === 'string' && !/[\\/\u0000-\u001f\u007f]/u.test(name) && extension(name);
}

function header(request, key) {
  try {
    return decodeURIComponent(request.headers.get(key) ?? '');
  } catch {
    throw failure('bad-upload', '上传请求头的编码无效。');
  }
}

async function directory(root, ...segments) {
  let path = root;
  for (const segment of segments) {
    path = join(path, segment);
    if (!(await statIfPresent(path))?.isDirectory()) return null;
  }
  return path;
}

async function list(path, extension) {
  if (!path) return [];
  return (await readdir(path, { withFileTypes: true }))
    .filter(entry => entry.isFile() && validFile(entry.name, extension))
    .map(entry => entry.name).sort();
}

export async function openFile(path) {
  if (!path || !(await statIfPresent(path))?.isFile()) return null;
  let handle;
  try {
    handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    if ((await handle.stat()).isFile()) return handle;
  } catch (error) {
    await handle?.close();
    if (['ENOENT', 'ELOOP'].includes(error.code)) return null;
    throw error;
  }
  await handle.close();
  return null;
}

export async function attachment(handle, name, mime, fallback) {
  try {
    const { size } = await handle.stat();
    const encoded = encodeURIComponent(name).replace(/['()*]/gu, char => '%' + char.charCodeAt(0).toString(16));
    return new Response(Readable.toWeb(handle.createReadStream()), {
      headers: {
        'content-type': mime,
        'content-length': String(size),
        'cache-control': 'no-store',
        'content-disposition': 'attachment; filename="' + fallback + '"; filename*=UTF-8\'\'' + encoded,
      },
    });
  } catch (error) {
    await handle.close();
    throw error;
  }
}

export async function readText(path) {
  const handle = await openFile(path);
  if (!handle) return null;
  try {
    return await handle.readFile('utf8');
  } finally {
    await handle.close();
  }
}

function validSessionId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/u.test(id);
}

export function createProjectFiles(engine, kit) {
  const sessionWrites = new Map();

  async function output(project, folder) {
    return directory(await engine.projectDir(project), 'out', folder);
  }

  async function file(project, name, folder, extension) {
    if (!validFile(name, extension)) throw failure('bad-file', '文件名或扩展名无效。');
    const path = await output(project, folder);
    return path ? join(path, name) : null;
  }

  const uploads = createUploads(engine, kit, withUpload, header);

  async function withUpload(request, signal, name, label, action, check) {
    if (Number(request.headers.get('content-length')) > MAX_UPLOAD) {
      throw failure('upload-too-large', label + '不能超过 50 MB。');
    }
    if (!request.body) throw failure('bad-upload', '请选择' + label + '。');
    await check?.();
    const staging = await mkdtemp(join(tmpdir(), 'bidflow-upload-'));
    const path = join(staging, name);
    let bytes = 0;
    try {
      await pipeline(Readable.fromWeb(request.body), async function* (chunks) {
        for await (const chunk of chunks) {
          bytes += chunk.length;
          if (bytes > MAX_UPLOAD) throw failure('upload-too-large', label + '不能超过 50 MB。');
          yield chunk;
        }
      }, createWriteStream(path, { flags: 'wx', mode: 0o600 }), { signal });
      if (!bytes) throw failure('bad-upload', label + '为空。');
      return await action(path, bytes);
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  }

  function uploadLibrary(request, signal, action) {
    const name = header(request, 'x-bidflow-filename');
    if (!validFile(name, n => !n.startsWith('.') && !n.includes('..') && !/[:*?"<>|]/u.test(n)
      && /\.(docx|xlsx|pdf|png|jpe?g|gif|bmp)$/iu.test(n))) {
      throw failure('bad-file', '请选择 Word、Excel、PDF 或支持的图片文件。');
    }
    return withUpload(request, signal, name, '资料文件', action);
  }

  async function confirmed(project) {
    return (await engine.status(project)).gates[6] === 'confirmed';
  }

  async function download(project, name, edition) {
    const markdown = name === '递交清单.md';
    if (!validFile(name, n => isOutputDocx(n) || markdown) || (edition && !['draft', 'final'].includes(edition))) {
      throw failure('bad-file', '下载文件名或版本无效。');
    }
    if ((edition === 'final' || (!edition && name === '响应文件.docx')) && !await confirmed(project)) {
      throw failure('file-not-found', '请先确认终稿。');
    }
    let path = await output(project, 'docx');
    if (edition && path) {
      path = await directory(path, edition === 'final' ? '终稿' : '草稿');
      const manifest = path && await readText(join(path, 'files.json'));
      if (!manifest || !JSON.parse(manifest).some(row => row.file === name)) path = null;
    }
    const handle = await openFile(path && join(path, name));
    if (!handle) throw failure('file-not-found', '下载文件不存在。');
    return markdown ? attachment(handle, name, 'text/markdown; charset=utf-8', 'checklist.md')
      : attachment(handle, name, DOCX, 'bidflow.docx');
  }

  async function session(project, update = {}) {
    const root = await engine.projectDir(project);
    return sessionBinding(root, sessionFile, update);
  }

  async function librarySession(update) {
    const root = join(engine.dataRoot, '.bidflow');
    const existing = await statIfPresent(root);
    if (existing && !existing.isDirectory()) throw failure('bad-session', '资料库会话目录无效。');
    if (update.sessionId !== undefined) await mkdir(root, { recursive: true, mode: 0o700 });
    return sessionBinding(root, 'library-session.json', update);
  }

  async function sessionBinding(root, name, update) {
    const path = join(root, name);

    async function read() {
      const text = await readText(path);
      if (!text) return null;
      try {
        const id = JSON.parse(text)?.sessionId;
        return validSessionId(id) ? id : null;
      } catch {
        return null;
      }
    }

    const sessionInfo = sessionId => ({ sessionId, cwd: engine.dataRoot });
    if (update.sessionId === undefined) return sessionInfo(await read());
    if (!validSessionId(update.sessionId)
        || (update.expectedSessionId !== null && !validSessionId(update.expectedSessionId))) {
      throw failure('bad-session', '会话标识无效。');
    }

    const previous = sessionWrites.get(path);
    const write = (async () => {
      await previous?.catch(() => {});
      const current = await read();
      if (current !== update.expectedSessionId) return sessionInfo(current);
      const staging = await mkdtemp(join(root, '.bidflow-session-'));
      try {
        const temp = join(staging, name);
        await writeFile(temp, JSON.stringify({ sessionId: update.sessionId }) + '\n', { mode: 0o600 });
        await rename(temp, path);
      } finally {
        await rm(staging, { recursive: true, force: true });
      }
      return sessionInfo(update.sessionId);
    })();
    sessionWrites.set(path, write);
    try {
      return await write;
    } finally {
      if (sessionWrites.get(path) === write) sessionWrites.delete(path);
    }
  }

  async function libraryAsset(parts) {
    const parent = await directory(engine.dataRoot, 'library', ...parts.slice(0, -1));
    const handle = await openFile(parent && join(parent, parts.at(-1)));
    if (!handle) throw failure('file-not-found', '要预览的资料库文件不存在。');
    return { path: ['library', ...parts], handle };
  }

  async function libraryPath(project, form, signal) {
    await engine.projectDir(project);
    const { path, handle } = await libraryAsset(await engine.libraryFile(form, signal));
    await handle.close();
    return path;
  }

  async function inputRoot(project, meta) {
    const owner = meta.parent || project;
    const root = await engine.projectDir(owner);
    if (meta.parent) {
      const family = JSON.parse(await readText(join(root, 'meta.json')) || '{}');
      if (family.children?.[meta.lot] !== project) throw failure('bad-project', '父子项目关系无效。');
    }
    return { owner, root };
  }

  async function inputs(project) {
    const dir = await engine.projectDir(project);
    const meta = JSON.parse(await readText(join(dir, 'meta.json')) || '{}');
    const { owner, root } = await inputRoot(project, meta);
    const parsed = await directory(dir, 'parse');
    const manifest = JSON.parse(parsed && await readText(join(parsed, 'sources.json')) || '{}');
    const source = manifest.components?.map(c => c.file) ?? await list(await directory(root, 'source'), isInput);
    const supplemental = await list(await directory(root, 'supplemental'), () => true);
    return { owner, root, source, supplemental, ...manifest };
  }

  async function viewPath(project, name, folder = 'views') {
    const types = { source: isInput, converted: isInput, embedded: isInput, supplemental: () => true,
      views: isView, docx: isOutputDocx };
    if (!Object.hasOwn(types, folder) || !validFile(name, types[folder])) {
      throw failure('bad-file', '预览目录或文件名无效。');
    }
    if (folder === 'docx' && name === '响应文件.docx' && !await confirmed(project)) {
      throw failure('file-not-found', '请先确认终稿。');
    }
    let parent;
    if (folder === 'views' || folder === 'docx') parent = await output(project, folder);
    else {
      const data = await inputs(project);
      const allowed = { source: [...data.source, ...data.duplicates?.map(row => row.file) ?? []],
        converted: data.components?.map(row => row.converted), embedded: data.embedded?.map(row => row.asset),
        supplemental: data.supplemental };
      if (!allowed[folder]?.includes(name)) throw failure('bad-file', '文件不在本项目清单内。');
      project = data.owner;
      parent = await directory(data.root, folder);
    }
    const handle = await openFile(parent && join(parent, name));
    if (!handle) throw failure('file-not-found', '要预览的文件不存在。');
    await handle.close();
    return engine.viewPath(project, name, folder);
  }

  async function firstWord(project) {
    const data = await inputs(project);
    const name = data.source.find(file => /\.docx?$/iu.test(file)) ?? data.source[0];
    const converted = data.components?.find(c => c.file === name)?.converted;
    return name ? viewPath(project, converted || name, converted ? 'converted' : 'source') : null;
  }

  async function locateWord(project, unit, signal) {
    const { text, source } = await engine.locateWord(project, unit, signal);
    if (!source) return { path: await firstWord(project), text };
    const folder = source.asset ? 'embedded' : source.converted ? 'converted' : 'source';
    const path = await viewPath(project, source.asset || source.converted || source.file, folder);
    return { path, text, source };
  }

  return {
    ...uploads, uploadLibrary, download, session, librarySession, libraryAsset, libraryPath,
    firstWord, locateWord, viewPath,
    async sources(project) {
      const { root, owner, ...sources } = await inputs(project);
      return sources;
    },
    async views(project) {
      const [views, docx] = await Promise.all([
        output(project, 'views').then(path => list(path, isView)),
        output(project, 'docx').then(path => list(path, isOutputDocx)),
      ]);
      if (docx.includes('响应文件.docx') && !await confirmed(project)) docx.splice(docx.indexOf('响应文件.docx'), 1);
      return { views, docx };
    },
    async view(project, name) {
      const markdown = await readText(await file(project, name, 'views', isView));
      if (markdown === null) throw failure('file-not-found', '解读产出不存在。');
      return { file: name, markdown };
    },
  };
}
