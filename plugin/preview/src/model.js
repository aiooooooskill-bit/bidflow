const formats = {
  office: 'doc docx ppt pptx',
  pdf: 'pdf',
  excel: 'xls xlsx csv tsv',
  markdown: 'md markdown mdown mkd',
  image: 'png jpg jpeg gif webp bmp ico svg',
  html: 'htm html',
  code: 'js jsx ts tsx mjs cjs json jsonc xml css scss less py sh bash zsh ps1 sql c cpp h hpp cs java go rs rb php yaml yml toml ini diff patch',
};
const bySuffix = new Map(Object.entries(formats).flatMap(([format, names]) => names.split(' ').map(name => [name, format])));
const unsupported = new Set('zip rar 7z tar gz exe dll bin mp3 mp4 mov tiff woff woff2 odt ods odp docm xlsm pptm'.split(' '));
export function previewFormat(path) {
  const suffix = path.split('/').at(-1).match(/\.([^.]+)$/u)?.[1].toLowerCase();
  return bySuffix.get(suffix) ?? (unsupported.has(suffix) ? 'unsupported' : 'text');
}

export async function resolvePreview(rpc, project, options, signal) {
  const { file, unit, folder, following, label, library, name, chapter } = options;
  if (options.edition) {
    const output = await rpc('exportDelivery', { project, kind: options.edition, preview: true }, signal);
    const path = await rpc('viewPath', { project, file: output.file, folder: 'docx' }, signal);
    return { path: path.join('/'), name: output.file, version: output.version };
  }
  const result = chapter ? await rpc('previewChapter', { project, chapter }, signal)
    : library ? await rpc('libraryPath', { project, ...library }, signal)
    : file ? await rpc('viewPath', { project, file, folder }, signal)
    : unit ? await rpc('locateWord', { project, unit }, signal)
      : await rpc('firstWord', { project }, signal);
  if (!result) return null;
  const parts = Array.isArray(result) ? result : result.path;
  const location = unit ? { unit, text: result.text, ...(following?.length ? { following } : {}), ...(label ? { label } : {}) }
    : chapter ? { text: result.text, label: result.label, following: result.following } : undefined;
  const source = result.source ?? options.source;
  return { ...(library && ['资质','财务','人员','业绩'].includes(parts[1]) ? { protected: true } : {}), ...(source ? { source } : {}), ...(chapter ? { version: result.version } : {}), path: parts.join('/'), name: name ?? parts.at(-1), location };
}

export const emptyTabs = () => ({ tabs: [], active: null });
export function selectTab(state, id) {
  return state.tabs.some(tab => tab.id === id) ? { ...state, active: id } : state;
}
export function openTab(state, file) {
  const id = JSON.stringify([file.sessionId, file.path]);
  if (state.tabs.some(tab => tab.id === id)) {
    // 再次定位需要应用新的段落；普通点击只选中已有标签。
    return { active: id, tabs: file.location || file.version || file.source
      ? state.tabs.map(tab => tab.id === id ? { ...tab, ...file } : tab) : state.tabs };
  }
  return { active: id, tabs: [...state.tabs, { ...file, id }] };
}

const widthKey = 'bidflow.preview.width';
const defaultWidth = 50;
export function clampWidth(width) {
  return Math.max(25, Math.min(75, width));
}
export function previewWidth(storage) {
  try {
    const value = storage?.getItem(widthKey);
    if (value?.trim() && Number.isFinite(Number(value))) return clampWidth(Number(value));
  } catch {}
  return defaultWidth;
}
export function rememberWidth(storage, width) {
  if (!Number.isFinite(width)) return;
  try { storage?.setItem(widthKey, String(clampWidth(width))); } catch {}
}
