import { cpSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import manifest from '../package.json' with { type: 'json' };

const packageRoot = fileURLToPath(new URL('../', import.meta.url));
export const engineDir = join(packageRoot, 'engine');
export const skillsDir = join(packageRoot, 'skills');

function seed(dataRoot, name) {
  const target = join(dataRoot, name);
  if (lstatSync(target, { throwIfNoEntry: false })) return;
  // 先复制到同一卷，避免中断后把半份种子当作用户已有的目录。
  const temp = mkdtempSync(join(dataRoot, '.seed-'));
  try {
    cpSync(join(packageRoot, 'defaults', name), temp, { recursive: true });
    if (!lstatSync(target, { throwIfNoEntry: false })) renameSync(temp, target);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export function prepareData(dataRoot) {
  mkdirSync(dataRoot, { recursive: true, mode: 0o700 });
  const marker = join(dataRoot, 'bidflow-data.json');
  if (!lstatSync(marker, { throwIfNoEntry: false })) {
    writeFileSync(marker, '{"format":1}\n', { flag: 'wx', mode: 0o600 });
  }
  seed(dataRoot, 'wiki');
  seed(dataRoot, 'eval');
  const env = {
    BIDFLOW_PROJECTS: join(dataRoot, 'projects'),
    BIDFLOW_LIBRARY: join(dataRoot, 'library'),
    BIDFLOW_WIKI: join(dataRoot, 'wiki'),
    BIDFLOW_PENDING: join(dataRoot, 'wiki', '_pending'),
    BIDFLOW_EVAL: join(dataRoot, 'eval'),
  };
  const runtime = join(dataRoot, 'runtime');
  for (const dir of [...Object.values(env), join(dataRoot, '.bidflow'), runtime]) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (!lstatSync(dir).isDirectory()) throw new Error(`bidflow 数据目录无效：${dir}`);
  }

  const current = 'venv-' + manifest.version;
  for (const entry of readdirSync(runtime, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === current || !/^venv-\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/u.test(entry.name)) continue;
    const path = join(runtime, entry.name);
    if (!lstatSync(join(path, 'pyvenv.cfg'), { throwIfNoEntry: false })?.isFile()) continue;
    rm(path, { recursive: true, force: true }).catch(error => console.warn('bidflow 无法清理旧虚拟环境', path, error.message));
  }
  return { ...env, UV_PROJECT_ENVIRONMENT: join(runtime, current), BIDFLOW_VISION: join(packageRoot, 'bin', 'vision'),
    PYTHONDONTWRITEBYTECODE: '1', PYTHONUTF8: '1' };
}
