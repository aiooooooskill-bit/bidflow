import type { FileBytes, FileVersion, Priority, Result as RemoteResult, SessionFile } from '../remote.ts'

// 缓存以渲染代次、会话、绝对路径和文件版本为键；同一转换的取消由所有请求方共同决定。

export type OfficeFileBytes = FileBytes & {
  readonly missingFonts: readonly string[]
  readonly generation: string
}

export type ReadOfficeDocument = (file: SessionFile, signal: AbortSignal) => Promise<RemoteResult<OfficeFileBytes>>

export type ReadOfficeBytes = (file: SessionFile, signal: AbortSignal, priority: Priority) => ReturnType<ReadOfficeDocument>

type Result = Awaited<ReturnType<ReadOfficeDocument>>
type Success = Extract<Result, { ok: true }>
type Stat = (file: SessionFile, signal: AbortSignal) => Promise<RemoteResult<FileVersion>>
interface Pending {
  readonly controller: AbortController
  readonly promise: Promise<Result>
  users: number
}

export class OfficePreviewCache {
  private readonly ready = new Map<string, Success>()
  private readonly pending = new Map<string, Pending>()
  private bytes = 0
  private readers = 0
  private generation: string | undefined
  private generationQuery = 0
  private acceptedQuery = 0
  private readonly superseded = new Error()
  private readonly lifetime = new AbortController()
  private readonly tasks = new Set<Promise<Result>>()
  private readonly reads = new Set<Promise<Result>>()

  constructor(private readonly stat: Stat, private readonly convert: ReadOfficeBytes,
    private readonly maxEntries: number, private readonly maxBytes: number,
    private readonly maxPending: number, private readonly maxReaders: number,
    private readonly currentGeneration: (signal: AbortSignal) => Promise<RemoteResult<string>>,
    private readonly busy: () => Error) {}

  async read(file: SessionFile, signal: AbortSignal, priority: Priority = 'foreground'): Promise<Result> {
    signal.throwIfAborted()
    this.lifetime.signal.throwIfAborted()
    const readerLimit = priority === 'background' ? this.maxReaders - 1 : this.maxReaders
    if (this.readers >= readerLimit || (priority === 'background' && this.maxPending === 1)) throw this.busy()
    this.readers++
    const operation = this.lookup(file, signal, priority)
    this.reads.add(operation)
    try { return await operation } finally { this.readers--; this.reads.delete(operation) }
  }

  private async lookup(file: SessionFile, signal: AbortSignal, priority: Priority): Promise<Result> {
    for (let attempt = 0; attempt < 2; attempt++) {
      try { return await this.lookupGeneration(file, signal, priority) }
      catch (error) { if (error !== this.superseded) throw error }
    }
    throw this.busy()
  }

  private async lookupGeneration(file: SessionFile, signal: AbortSignal, priority: Priority): Promise<Result> {
    signal = AbortSignal.any([signal, this.lifetime.signal])
    signal.throwIfAborted()
    const query = ++this.generationQuery
    const generation = await this.currentGeneration(signal)
    signal.throwIfAborted()
    if (!generation.ok) return generation
    if (query < this.acceptedQuery && generation.value !== this.generation) throw this.superseded
    this.acceptedQuery = Math.max(query, this.acceptedQuery)
    if (generation.value !== this.generation) {
      this.generation = generation.value
      this.ready.clear()
      this.bytes = 0
      for (const pending of this.pending.values()) pending.controller.abort(this.superseded)
      this.pending.clear()
    }
    const metadata = await this.stat(file, signal)
    signal.throwIfAborted()
    if (!metadata.ok) return metadata
    if (generation.value !== this.generation) throw this.superseded
    const key = JSON.stringify([generation.value, file.sessionId, metadata.value.absolutePath, metadata.value.version])
    const cached = this.ready.get(key)
    if (cached !== undefined) {
      this.ready.delete(key)
      this.ready.set(key, cached)
      return cached
    }
    const pendingKey = JSON.stringify([key, priority])
    let entry = this.pending.get(pendingKey)
    if (entry === undefined) {
      const pendingLimit = priority === 'background' ? this.maxPending - 1 : this.maxPending
      if (this.tasks.size >= pendingLimit) throw this.busy()
      const controller = new AbortController()
      const promise = Promise.resolve().then(() => {
        controller.signal.throwIfAborted()
        return this.convert(file, controller.signal, priority)
      }).then((result) => {
        controller.signal.throwIfAborted()
        if (generation.value === this.generation && result.ok && result.value.generation === generation.value
          && result.value.version === metadata.value.version
          && result.value.absolutePath === metadata.value.absolutePath) {
          this.retain(key, result)
        }
        return result
      }).finally(() => {
        this.tasks.delete(promise)
        if (this.pending.get(pendingKey)?.controller === controller) this.pending.delete(pendingKey)
      })
      this.tasks.add(promise)
      entry = { controller, promise, users: 0 }
      this.pending.set(pendingKey, entry)
    }
    const shared = entry
    shared.users += 1
    return new Promise<Result>((resolve, reject) => {
      let settled = false
      const finish = (): boolean => {
        if (settled) return false
        settled = true
        signal.removeEventListener('abort', abort)
        shared.users -= 1
        if (shared.users === 0 && this.pending.get(pendingKey) === shared) {
          this.pending.delete(pendingKey)
          shared.controller.abort()
        }
        return true
      }
      const abort = (): void => {
        const reason: unknown = signal.reason
        finish()
        reject(reason instanceof Error ? reason : new Error('转换已取消', { cause: reason }))
      }
      signal.addEventListener('abort', abort, { once: true })
      shared.promise.then(
        (result) => { if (finish()) resolve(result) },
        (error: unknown) => { if (finish()) reject(error instanceof Error ? error : new Error('转换失败', { cause: error })) },
      )
    })
  }

  async dispose(): Promise<void> {
    this.lifetime.abort()
    this.pending.clear()
    this.ready.clear()
    this.bytes = 0
    await Promise.allSettled([...this.reads, ...this.tasks])
  }

  private retain(key: string, result: Success): void {
    const previous = this.ready.get(key)
    if (previous !== undefined) { this.ready.delete(key); this.bytes -= previous.value.data.byteLength }
    const size = result.value.data.byteLength
    if (size > this.maxBytes) return
    while (this.ready.size >= this.maxEntries || this.bytes + size > this.maxBytes) {
      const oldest = this.ready.entries().next().value as [string, Success]
      this.ready.delete(oldest[0])
      this.bytes -= oldest[1].value.data.byteLength
    }
    this.ready.set(key, result)
    this.bytes += size
  }
}
