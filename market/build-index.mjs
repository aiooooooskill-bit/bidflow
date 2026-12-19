// 生成 DSH 插件索引（format 1）：列出 vX.Y.Z[-pre] 标签处的 bidflow 版本。
// 用法：node market/build-index.mjs  → 写入 market/index.json
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const REPO = 'https://github.com/aiooooooskill-bit/bidflow';
const PKG = 'plugin/bidflow';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const show = (ref, f) => JSON.parse(git('show', `${ref}:${PKG}/${f}`));

const tags = git('tag', '--list', 'v*').split('\n').filter(t => /^v\d+\.\d+\.\d+(-[\w.]+)?$/.test(t));
if (!tags.length) throw new Error('没有版本标签');

const versions = tags.map(tag => {
  const commit = git('rev-list', '-n', '1', tag);
  const pkg = show(commit, 'package.json');
  if (`v${pkg.version}` !== tag) throw new Error(`${tag} 与 package.json 版本 ${pkg.version} 不一致`);
  return {
    version: pkg.version,
    publishTimestamp: Number(git('log', '-1', '--format=%ct', commit)),
    source: { type: 'git', url: REPO, commit, path: PKG },
    engines: { dsh: pkg.engines.dsh },
    _commit: commit,
  };
}).sort((a, b) => b.publishTimestamp - a.publishTimestamp);

const latest = versions[0]._commit;
const zh = show(latest, 'locale/zh.json').meta;
const en = show(latest, 'locale/en.json').meta;
const icon = 'data:image/svg+xml;base64,' + Buffer.from(git('show', `${latest}:${PKG}/icon.svg`)).toString('base64');

const index = {
  format: 1,
  title: { en: 'bidflow', zh: 'bidflow' },
  plugins: [{
    name: show(latest, 'package.json').name,
    title: { en: en.title, zh: zh.title },
    description: { en: en.description, zh: zh.description },
    icon,
    repository: { url: REPO, directory: PKG },
    versions: versions.map(({ _commit, ...v }) => v),
  }],
};
writeFileSync(new URL('./index.json', import.meta.url), JSON.stringify(index, null, 2) + '\n');
console.log(versions.map(v => `${v.version} ${v.source.commit}`).join('\n'));
