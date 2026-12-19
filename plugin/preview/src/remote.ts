import { OfficePreviewCache } from './office/cache.ts'
import { officeZh } from './office/locales.ts'

export interface SessionFile { sessionId: string; path: string }
export interface FileVersion { absolutePath: string; version: string }
export interface FileBytes extends FileVersion { data: Uint8Array; eof: boolean; offset: number; bytes: number }
export type Result<T> = { ok: true; value: T } | { ok: false; error: { code?: string; message?: string } }
export type Priority = 'foreground' | 'background'

export function unbox<T>(result: Result<T> | undefined, fallback: string): T {
  if (!result?.ok) throw new Error(result?.error?.message || fallback)
  return result.value
}

export function connectPreview(ctx, t) {
  let connected
  ctx.inject(['remote', 'remote.officeKit', 'remote.workspaceFiles', 'remote.session'], scope => {
    const { officeKit, workspaceFiles, session } = scope.remote
    const makeCache = () => new OfficePreviewCache(
      async ({ sessionId, path }, signal) => {
        const authorization = await workspaceFiles.readBytes(sessionId, path, { range: { offset: 0, length: 1 } }, signal)
        if (!authorization.ok) return authorization
        const stat = await workspaceFiles.stat(sessionId, path, signal)
        if (stat.ok && (stat.value.absolutePath !== authorization.value.absolutePath || stat.value.version !== authorization.value.version)) {
          throw new Error(t('pvChanged'))
        }
        return stat
      },
      async ({ sessionId, path }, signal, priority) => {
        const result = await officeKit.render(sessionId, path, priority, signal)
        signal.throwIfAborted()
        if (!result.ok && result.error.code === 'document-render/failed') {
          const reason = conversionErrorKey(result.error.details?.reason)
          throw new Error(officeZh[reason], { cause: result.error })
        }
        return result
      },
      8, 64 * 1024 * 1024, 8, 32, signal => officeKit.generation(signal), () => new Error(t('pvBusy')),
    )
    let cache = makeCache()
    const api = {
      read: (file, format, signal) => format === 'office' ? cache.read(file, signal) : readBytes(workspaceFiles, file, signal, t),
      async open({ sessionId, path }, signal) {
        const stat = unbox<FileVersion>(await workspaceFiles.stat(sessionId, path, signal), t('pvOpenFailed'))
        signal.throwIfAborted()
        unbox(await session.openWorkspacePath({ path: stat.absolutePath }, signal), t('pvOpenFailed'))
      },
    }
    connected = api
    function reset() {
      const retired = cache
      cache = makeCache()
      void retired.dispose()
    }
    scope.on('connection/reset', reset)
    scope.effect(() => () => {
      if (connected === api) connected = undefined
      return cache.dispose()
    })
  })
  const current = () => {
    if (!connected) throw new Error(t('pvUnavailable'))
    return connected
  }
  return { read: async (...args) => current().read(...args), open: (...args) => current().open(...args) }
}

async function readBytes(workspaceFiles, { sessionId, path }: SessionFile, signal: AbortSignal, t) {
  const first: Result<FileBytes> = await workspaceFiles.readBytes(sessionId, path, {}, signal)
  signal.throwIfAborted()
  if (!first.ok) return first
  if (first.value.data.byteLength > 64 * 1024 * 1024) throw new Error(t('pvTooLarge'))
  if (first.value.eof) return first
  const { absolutePath, version } = first.value
  const parts = [first.value.data]
  let length = first.value.data.byteLength
  while (true) {
    if (length >= 64 * 1024 * 1024) throw new Error(t('pvTooLarge'))
    const result: Result<FileBytes> = await workspaceFiles.readBytes(sessionId, path,
      { range: { offset: length, length: 4 * 1024 * 1024 } }, signal)
    signal.throwIfAborted()
    if (!result.ok) return result
    const value = result.value
    if (value.absolutePath !== absolutePath || value.version !== version || value.offset !== length) throw new Error(t('pvChanged'))
    if (!value.eof && value.data.byteLength === 0) throw new Error(t('pvReadFailed'))
    length += value.data.byteLength
    if (length > 64 * 1024 * 1024) throw new Error(t('pvTooLarge'))
    parts.push(value.data)
    if (!value.eof) continue
    const data = new Uint8Array(length)
    let offset = 0
    for (const part of parts) { data.set(part, offset); offset += part.byteLength }
    return { ok: true, value: { data, bytes: length, offset: 0, eof: true, absolutePath, version } }
  }
}

function conversionErrorKey(code: string | undefined): keyof typeof officeZh {
  switch (code) {
    case 'input-too-large': case 'output-too-large': return 'tooLarge'
    case 'invalid-document': case 'unsupported-format': return 'invalid'
    case 'timeout': return 'timeout'
    case 'unavailable': return 'unavailable'
    case 'busy': return 'busy'
    case 'source-changed': return 'changed'
    default: return 'failed'
  }
}
