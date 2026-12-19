import { build } from 'esbuild';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

const root = import.meta.dirname;
const require = createRequire(import.meta.url);
const pdf = dirname(require.resolve('pdfjs-dist/package.json'));
const vendor = resolve(root, 'vendor/dsh');
const target = 'chrome135';
const define = { 'process.env.NODE_ENV': '"production"' };
const output = resolve(root, '../bidflow/client.js');
const excelWorker = await build({
  absWorkingDir: root, entryPoints: ['src/excel/worker.ts'], bundle: true, minify: true,
  target, format: 'iife', define, write: false, legalComments: 'inline',
});

const css = await build({
  absWorkingDir: root, entryPoints: ['src/preview.css'], bundle: true, minify: true, target, write: false,
});

const assets = {};
const licenses = [resolve(vendor, 'LICENSE'), resolve(pdf, 'LICENSE')];
for (const [kind, folder] of Object.entries({ cMapUrl: 'cmaps', standardFontDataUrl: 'standard_fonts', wasmUrl: 'wasm' })) {
  assets[kind] = {};
  for (const name of (await readdir(resolve(pdf, folder))).sort()) {
    const file = resolve(pdf, folder, name);
    if (name.startsWith('LICENSE')) licenses.push(file);
    else assets[kind][name] = (await readFile(file)).toString('base64');
  }
}
const xlsx = dirname(require.resolve('xlsx'));
licenses.push(
  resolve(vendor, 'ui-sidebar-documentpreview/licenses/FortuneSheet.txt'),
  resolve(dirname(require.resolve('exceljs/package.json')), 'LICENSE'),
  resolve(dirname(require.resolve('fast-xml-parser')), '../LICENSE'),
  resolve(dirname(require.resolve('papaparse/package.json')), 'LICENSE'),
  resolve(dirname(require.resolve('fflate/package.json')), 'LICENSE'),
  ...(await readdir(xlsx)).filter(name => /^(LICENSE|NOTICE)(\.|$)/u.test(name)).sort().map(name => resolve(xlsx, name)),
);
const notices = (await Promise.all(licenses.map(file => readFile(file, 'utf8')))).join('\n\n');
const raw = new Map([
  ['pdfjs-dist/build/pdf.worker.min.mjs?raw', await readFile(require.resolve('pdfjs-dist/build/pdf.worker.min.mjs'), 'utf8')],
  ['./worker.ts?raw', excelWorker.outputFiles[0].text],
  ['./preview.css?inline', css.outputFiles[0].text],
  ['@fortune-sheet/react/dist/index.css?inline', await readFile(resolve(root, 'node_modules/@fortune-sheet/react/dist/index.css'), 'utf8')],
]);
const { metafile } = await build({
  absWorkingDir: root, entryPoints: ['src/client-main.js'], outfile: output,
  bundle: true, format: 'iife', globalName: 'bidflowClient', keepNames: true, minify: true, target, metafile: true,
  define: { ...define, __BF_PDFJS_ASSETS__: JSON.stringify(assets) },
  // 编辑器与页内预览共用同一个 Markdown 解析器，字符实体解码也能在静态渲染中运行。
  alias: { 'decode-named-character-reference': require.resolve('decode-named-character-reference') },
  inject: ['./src/jsx.js'], external: ['react', 'react-dom'],
  legalComments: 'inline',
  banner: { js: '// 由 plugin/preview/build.mjs 生成。\n//! DSH、PDF.js 与表格预览依赖许可\n'
    + notices.split(/\r?\n/u).map(line => '// ' + line).join('\n')
    + '\nwindow.__ModuleLoader__.load({ id: "bidflow-dsh", factory(require) {' },
  footer: { js: 'return bidflowClient.default; } });' },
  plugins: [{ name: '内联预览资源', setup(builder) {
    builder.onResolve({ filter: /\?(raw|inline)$/ }, args => raw.has(args.path) ? { path: args.path, namespace: '预览资源' } : null);
    builder.onLoad({ filter: /.*/, namespace: '预览资源' }, args => ({ contents: raw.get(args.path), loader: 'text' }));
  } }],
});
console.log(`已生成插件客户端（${Object.values(metafile.outputs)[0].bytes.toLocaleString('zh-CN')} 字节）。`);
