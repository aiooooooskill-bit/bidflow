import { execFile } from 'node:child_process';
import { copyFile, lstat, mkdir, mkdtemp, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { engineDir, prepareData, skillsDir } from './runtime.js';

const exec = promisify(execFile);

export function failure(code, message) {
  return Object.assign(new Error(message), { code: 'bidflow/' + code });
}

export function validateName(name, platform = process.platform) {
  if (typeof name !== 'string' || !name.trim() || ['.', '..', '-h', '--help'].includes(name)
      || /[\\/\u0000-\u001f\u007f]/u.test(name)) {
    throw failure('bad-project', '项目名必须是单个有效的目录名。');
  }
  if (platform === 'win32' && (/[<>:"|?*]|[ .]$/u.test(name)
      || /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[1-9¹²³]) *(?:\.|$)/iu.test(name))) {
    throw failure('bad-project', 'Windows 项目名不能使用保留名称、<>:"|?* 等字符，也不能以空格或点结尾。');
  }
}

export function checkPath(path, platform = process.platform) {
  if (platform === 'win32' && path.length > 260) {
    throw failure('path-too-long', '完整文件路径超过 260 个字符，请缩短项目名或文件名。');
  }
}

export async function statIfPresent(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

export function createEngine({ dataRoot, engineTimeoutMs }, recognize) {
  const env = prepareData(dataRoot);
  const projectsDir = env.BIDFLOW_PROJECTS;
  const uvAvailable = exec('uv', ['--version'], { timeout: 5000 }).then(() => true, () => false);

  async function runPython(module, args, signal, { root = projectsDir, timeout = engineTimeoutMs, maxBuffer = 16 * 1024 * 1024 } = {}) {
    const unavailable = () => failure('uv-unavailable',
      '未找到可用的 uv。请按 https://docs.astral.sh/uv/getting-started/installation/ 安装 uv，确认 uv --version 可用后重启 DSH。');
    if (!await uvAvailable) throw unavailable();
    signal?.throwIfAborted();
    try {
      const { stdout } = await exec('uv', ['run', '--project', engineDir, '--frozen', '-q', 'python', '-m', module, ...args], {
        cwd: engineDir,
        env: { ...process.env, ...env, BIDFLOW_PROJECTS: root },
        // uv 会把 SIGTERM 转给 Python。SIGKILL 只结束 uv，Python 会继续写文件。
        timeout, maxBuffer, killSignal: 'SIGTERM', signal,
      });
      return stdout;
    } catch (error) {
      signal?.throwIfAborted();
      if (error.code === 'ENOENT') throw unavailable();
      throw error;
    }
  }

  // 启动即同步，首个引擎命令等它完成。失败时仍可打开知识页重试。
  const defaultsReady = runPython('bid', ['wiki', 'syncDefaults', '--json'])
    .catch(error => console.warn('bidflow 出厂知识页同步失败', error.stdout?.trim() || error.message));

  async function projectDir(project) {
    validateName(project);
    const path = join(projectsDir, project);
    if (!(await statIfPresent(projectsDir))?.isDirectory() || !(await statIfPresent(path))?.isDirectory()) {
      throw failure('project-not-found', `项目不存在（${project}）。`);
    }
    return path;
  }

  async function execute(command, project, args, signal, root = projectsDir) {
    await defaultsReady;
    signal?.throwIfAborted();
    try {
      return await runPython('bid', [command, ...args], signal, { root });
    } catch (error) {
      signal?.throwIfAborted();
      if (error.code === 'bidflow/uv-unavailable') throw error;
      let reason = error.stderr?.trim();
      try { reason ||= JSON.parse(error.stdout).error; } catch {}
      if (reason?.startsWith('出厂知识页有更新尚未合入')) throw failure('engine-failed', reason);
      if (error.killed) reason = `执行超时（超过 ${engineTimeoutMs} 毫秒）`;
      throw failure('engine-failed', `bid ${command}（${project}）失败：${reason || error.message}`);
    }
  }

  async function run(command, project, args = [], options = [], signal) {
    await projectDir(project);
    return JSON.parse(await execute(command, project, ['--json', ...options, '--', project, ...args], signal));
  }

  function stepOptions(step) {
    if (step === undefined) return [];
    if (typeof step !== 'string' || !/^[a-z]+$/u.test(step)) {
      throw failure('bad-step', '步骤名无效。');
    }
    return ['--step', step];
  }

  async function workspaceCommand(command, operation, input, signal, output) {
    const folder = await mkdtemp(join(tmpdir(), 'bidflow-input-'));
    const path = join(folder, 'input.json');
    try {
      await writeFile(path, JSON.stringify(input), { mode: 0o600 });
      const args = [operation, '--json', '--input', path, ...(output ? ['--output', output] : [])];
      return JSON.parse(await execute(command, command === 'library' ? '资料库' : '知识库与成长', args, signal));
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }

  async function written(command, project, form, signal) {
    if (form === undefined) return run(command, project, [], [], signal);
    const folder = await mkdtemp(join(tmpdir(), 'bidflow-written-'));
    try {
      const input = join(folder, 'input.json');
      await writeFile(input, JSON.stringify(form), { mode: 0o600 });
      return await run(command, project, [], ['--input', input], signal);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }

  async function checkCreate(project) {
    validateName(project);
    if (project.startsWith('.')) throw failure('bad-project', '项目名不能以点开头。');
    checkPath(join(projectsDir, project, 'out', 'docx', '草稿', '电子版（合一）.docx'));
    const root = await statIfPresent(projectsDir);
    if (root && !root.isDirectory()) throw failure('bad-projects-root', '项目根目录必须是实际目录。');
    if (await statIfPresent(join(projectsDir, project))) throw failure('project-exists', '项目名已存在。');
  }

  async function listProjects(signal) {
    const directory = await statIfPresent(projectsDir);
    if (!directory) return [];
    if (!directory.isDirectory()) throw failure('bad-projects-root', '项目根目录必须是实际目录。');
    const entries = await readdir(projectsDir, { withFileTypes: true });
    const names = [];
    for (const entry of entries) {
      signal?.throwIfAborted();
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const path = join(projectsDir, entry.name);
      if ((await statIfPresent(join(path, 'state.json')))?.isFile()
          || (await statIfPresent(join(path, 'source')))?.isDirectory()) names.push(entry.name);
    }
    return names.sort();
  }

  async function firstWord(project) {
    const source = join(await projectDir(project), 'source');
    if (!(await statIfPresent(source))?.isDirectory()) return null;
    const files = await readdir(source, { withFileTypes: true });
    const first = files.filter(file => file.isFile() && /\.docx$/iu.test(file.name) && !file.name.startsWith('~$')
      && !/[\\/\u0000-\u001f\u007f]/u.test(file.name))
      .map(file => file.name).sort()[0];
    return first === undefined ? null : [basename(projectsDir), project, 'source', first];
  }

  return {
    dataRoot,
    skillsDir,
    written,
    evaluate: (args, signal) => runPython('bid.label_eval', args, signal, { timeout: 65 * 60_000, maxBuffer: 512 * 1024 }),
    projectDir,
    listProjects,
    list: async signal => JSON.parse(await execute('list', '项目列表', ['--json'], signal)),
    firstWord,
    viewPath: (project, name, folder) => [basename(projectsDir), project,
      ...(['source', 'supplemental', 'converted', 'embedded'].includes(folder) ? [] : ['out']), folder, name],
    locateWord: (project, unit, signal) => run('locate-word', project, [JSON.stringify({ unit })], [], signal),
    checkCreate,
    async importFiles(project, inputs, settings, form, signal, raw) {
      const inspect = project === null;
      if (inspect) project = '上传预览';
      else await checkCreate(project);
      const staging = await mkdtemp(join(inspect ? tmpdir() : projectsDir, '.bidflow-init-'));
      const dir = join(staging, project);
      const published = [];
      try {
        for (const file of inputs) {
          checkPath(join(dir, 'source', file.name));
          if (file.converted) checkPath(join(dir, 'converted', file.name + 'x'));
        }
        await execute('init', project, [project, inputs[0].path], signal, staging);
        for (const file of inputs.slice(1)) await copyFile(file.path, join(dir, 'source', file.name));
        for (const file of inputs.filter(f => f.converted)) {
          await mkdir(join(dir, 'converted'), { recursive: true });
          await copyFile(file.converted, join(dir, 'converted', file.name + 'x'));
        }
        await writeFile(join(dir, 'upload.json'), JSON.stringify(inputs.map(file => file.name)));
        const input = join(staging, '.options.json');
        const command = async (cmd, data = form) => {
          await writeFile(input, JSON.stringify(data), { mode: 0o600 });
          return JSON.parse(await execute(cmd, project, ['--json', '--input', input, '--', project], signal, staging));
        };
        if (inspect && !raw && !form.recognition) {
          const { prompt } = await command('lots', { question: true });
          return await recognize(prompt, recognition => command('lots', { ...form, recognition }), signal);
        }
        if (inspect) return await command('lots');
        if (settings) await execute('meta', project, ['--json', '--', project, JSON.stringify(settings)], signal, staging);
        const result = await command('confirm-lots');
        signal.throwIfAborted();
        const names = [project, ...result.children ?? []];
        for (const name of names) await checkCreate(name);
        for (const name of names) {
          await rename(join(staging, name), join(projectsDir, name));
          published.push(name);
        }
        return result;
      } catch (error) {
        for (const name of published.reverse()) await rename(join(projectsDir, name), join(staging, name));
        if (['EEXIST', 'ENOTEMPTY'].includes(error.code)) throw failure('project-exists', '项目名已存在。');
        throw error;
      } finally {
        await rm(staging, { recursive: true, force: true });
      }
    },
    async sourceInfo(project) {
      const dir = await projectDir(project);
      const word = await firstWord(project);
      const source = word && await statIfPresent(join(dir, 'source', word.at(-1)));
      const state = await statIfPresent(join(dir, 'state.json'));
      return { sourceFile: word?.at(-1) ?? null, updatedAt: Math.max(source?.mtimeMs ?? 0, state?.mtimeMs ?? 0) || null };
    },
    status: (project, signal) => run('status', project, [], ['--read-only'], signal),
    details: (project, signal) => run('details', project, [], [], signal),
    meta: (project, changes) => run('meta', project, [JSON.stringify(changes)]),
    gate: (project, number, skip, review) => run('gate', project, [String(number)],
      [skip ? '--skip' : '--confirm', ...(review ? ['--review'] : [])]),
    exportDraft: project => run('export', project, [], ['--draft']),
    rerun: (project, step, reselect) => run('rerun', project, [step], reselect ? ['--reselect'] : []),
    tasks: (project, step, signal) => run('tasks', project, [], stepOptions(step), signal),
    partial: (project, signal) => run('partial', project, [], [], signal),
    growth: (project, signal) => run('growth', project, [], [], signal),
    source: (project, signal) => run('source', project, [], [], signal),
    interpret: (project, signal) => run('interpret', project, [], [], signal),
    searchUnits: (project, query, signal) => run('search-units', project, [JSON.stringify({ query })], [], signal),
    reviewInterpret: (project, command, form) => run(command, project, [JSON.stringify(form)]),
    outline: (project, signal) => run('outline', project, [], [], signal),
    editOutline: (project, command, form) => run(command, project, [JSON.stringify(form)]),
    bidder: (project, signal) => run('bidder', project, [], [], signal),
    picks: (project, signal) => run('picks', project, [], [], signal),
    editOrganization: (project, command, form) => run(command, project, [JSON.stringify(form)]),
    bidders: async signal => JSON.parse(await execute('bidders', '资料库', ['--json'], signal)),
    libraryFile: async (form, signal) => JSON.parse(await execute('library-file', '资料库', ['--json', JSON.stringify(form)], signal)),
    library: (operation, form, uploads, signal, output) => workspaceCommand('library', operation, { form, uploads }, signal, output),
    knowledge: (operation, form, signal) => workspaceCommand('wiki', operation, { form }, signal),
    growthPage: (operation, form, signal, output) => workspaceCommand('growth-page', operation, { form }, signal, output),
    requeue: (project, step) => run('requeue', project, [], stepOptions(step)),
    lease: (project, until, holding = []) => run('lease', project, [],
      ['--max', '1', ...(until ? ['--until', until] : []), ...holding.flatMap(key => ['--holding', key])]),
    prefix: (project, signal) => run('prefix', project, [], [], signal),
    release: (project, key) => run('release', project, [key]),
    async submit(project, key, answer, seconds, signal) {
      const dir = await mkdtemp(join(tmpdir(), 'bidflow-'));
      const path = join(dir, 'answer.txt');
      try {
        await writeFile(path, answer, { encoding: 'utf8', mode: 0o600 });
        // 交卷一旦发出就等待结果，避免与释放同一题的操作交错。
        signal.throwIfAborted();
        return await run('submit', project, [key], ['--answer-file', path, '--seconds', String(seconds)]);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    },
  };
}

export function readConfig(raw = {}) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw failure('bad-config', 'bidflow 配置必须是对象。');
  }
  const {
    dataRoot = '',
    concurrency = 4,
    provider = '',
    model = '',
    reasoningEffort = 'follow',
    timeoutMs = 30 * 60_000,
    engineTimeoutMs = 2 * 60_000,
  } = raw;
  if (typeof dataRoot !== 'string' || (dataRoot.trim() && !isAbsolute(dataRoot)) || dataRoot.includes('\0')) {
    throw failure('bad-config', 'dataRoot 必须是绝对路径或留空。');
  }
  if (typeof provider !== 'string' || typeof model !== 'string') {
    throw failure('bad-config', 'provider 和 model 必须是字符串。');
  }
  if (!['follow', 'off', 'low', 'high', 'xhigh'].includes(reasoningEffort)) {
    throw failure('bad-config', 'reasoningEffort 可选 follow、off、low、high 或 xhigh。');
  }
  for (const [key, value] of Object.entries({ concurrency, timeoutMs, engineTimeoutMs })) {
    if (!Number.isSafeInteger(value) || value < 1 || value > 2 ** 31 - 1) {
      throw failure('bad-config', `${key} 必须是 1 至 2147483647 之间的整数。`);
    }
  }
  return {
    dataRoot: dataRoot.trim() ? resolve(dataRoot) : join(homedir(), 'bidflow'),
    concurrency, provider: provider.trim(), model: model.trim(), reasoningEffort, timeoutMs, engineTimeoutMs,
  };
}
