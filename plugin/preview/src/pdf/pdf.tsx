import { ScanOverlay } from '../ScanOverlay.jsx'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { renderPdfPage, type PdfDocument } from './document.ts'
import { openPdf } from './runtime.ts'
import { PdfWorkerFailure } from './errors.ts'
import { pdfTextRenderer } from './text.ts'
import { locatePassage, rangesForMatch } from './locate.ts'
import { ZoomViewport, zoomSurfaceClass } from '../zoom/ZoomViewport.tsx'
import { FIT_WIDTH, type ZoomPreference } from '../zoom/types.ts'
import { zh } from './locales.ts'
import css from './PdfBody.module.ts'

function pdfText(key: keyof typeof zh, values: Record<string, unknown> = {}) {
  return zh[key].replace(/\{([^}]+)\}/gu, (_, name) => String(values[name] ?? ''))
}
const labels = { controls: zh.zoomControls, menu: zh.zoomMenu, out: zh.zoomOut, into: zh.zoomIn,
  fitWidth: zh.zoomFitWidth, value: (percent: number) => pdfText('zoomValue', { percent }) }
const Button = ({ children, onClick }: { children: ReactNode; onClick: () => void }) =>
  <button type="button" onClick={onClick}>{children}</button>

type Location = { page?: number; boxes?: number[][]; text: string; following?: string[] }
type Result = Awaited<ReturnType<typeof locatePassage>>

export function PdfBody({ data, signal, location, onLocation, stamp }: {
  stamp?: string;
  data: Uint8Array<ArrayBuffer>; signal: AbortSignal; location?: Location;
  onLocation: (result: number | null) => void
}) {
  const [load, setLoad] = useState<{ document: PdfDocument } | { error: unknown }>()
  const [attempt, setAttempt] = useState(0)
  const [width, setWidth] = useState<number>()
  const [zoom, setZoom] = useState(1)
  const [preference, setPreference] = useState<ZoomPreference>(FIT_WIDTH)
  const [located, setLocated] = useState<{ location: Location; result: Result }>()
  const [rendered, setRendered] = useState(0)
  const scrollport = useRef<HTMLElement | null>(null)
  const lastJump = useRef<typeof located>(undefined)
  const attach = useCallback((node: HTMLElement | null) => { scrollport.current = node }, [])
  const pageReady = useCallback(() => setRendered(value => value + 1), [])
  const document = load && 'document' in load ? load.document : undefined

  useEffect(() => {
    const lifetime = new AbortController()
    const upstream = AbortSignal.any([lifetime.signal, signal])
    const session = openPdf(data, upstream, error => setLoad({ error }))
    void session.document.then(
      document => { if (!upstream.aborted) setLoad({ document }) },
      error => { if (!upstream.aborted) setLoad({ error }) },
    )
    return () => { lifetime.abort(); void session.dispose() }
  }, [data, signal, attempt])

  useEffect(() => {
    if (!document || !location?.text || location.boxes?.length) return
    const controller = new AbortController()
    const upstream = AbortSignal.any([signal, controller.signal])
    void locatePassage(location.page ? 1 : document.numPages, async number => {
      const page = await document.getPage(location.page ?? number)
      const { items } = await page.getTextContent({ includeMarkedContent: true, disableNormalization: true })
      return { items, view: page.view }
    },
      [location.text, ...(location.following ?? [])], upstream).catch(() => null).then(result => {
      if (location.page && result) result = { page: location.page, matches: { [location.page]: result.matches[1] } }
      if (!upstream.aborted) setLocated({ location, result })
    })
    return () => controller.abort()
  }, [document, location, signal])

  const match = location && located?.location === location ? located : undefined
  useEffect(() => {
    if (!match || !scrollport.current) return
    const port = scrollport.current
    if (!match.result) {
      if (lastJump.current !== match) {
        lastJump.current = match
        port.scrollTop = 0
        onLocation(null)
      }
      return
    }
    const rangesByPage = new Map(Object.entries(match.result.matches).map(([page, text]) => {
      const layer = port.querySelector<HTMLElement>(`[data-pdf-page="${page}"] .textLayer`)
      return [Number(page), layer ? rangesForMatch(layer, text) : []]
    }))
    const ranges = [...rangesByPage.values()].flat()
    const target = rangesByPage.get(match.result.page)?.[0]
    if (!target) return
    const highlighted = new Highlight(...ranges)
    CSS.highlights.set('bf-pv-location', highlighted)
    const frame = requestAnimationFrame(() => {
      if (lastJump.current === match) return
      lastJump.current = match
      const top = target.getBoundingClientRect().top - port.getBoundingClientRect().top
      port.scrollTop += top - 24
      onLocation(match.result!.page)
    })
    return () => {
      cancelAnimationFrame(frame)
      if (CSS.highlights.get('bf-pv-location') === highlighted) CSS.highlights.delete('bf-pv-location')
    }
  }, [match, rendered, onLocation])

  if (load && 'error' in load) return <div className={css.status} role="alert">
    <span>{failureText(load.error, pdfText)}</span>
    <Button onClick={() => { setLoad(undefined); setAttempt(value => value + 1) }}>{zh.retry}</Button>
  </div>
  if (!document) return <p className={css.status} role="status">{zh.loading}</p>
  return <ZoomViewport preference={preference} intrinsicWidth={width} horizontalInset={24} labels={labels}
    signal={signal} scrollportRef={attach} onPreference={setPreference} onRenderZoom={setZoom}>
    <section className={css.body} data-pdf-preview>
      {Array.from({ length: location?.page ? 1 : document.numPages }, (_, index) =>
        <PdfPage key={location?.page ?? index + 1} document={document} page={location?.page ?? index + 1}
        stamp={stamp} boxes={location?.boxes}
        requested={index === 0 || Boolean(match?.result?.matches[index + 1])} signal={signal}
        onWidth={index === 0 ? setWidth : undefined} zoom={zoom} zoomSurfaceClass={zoomSurfaceClass}
        t={pdfText} onReady={pageReady} />)}
    </section>
  </ZoomViewport>
}
function PdfPage({ document, page, stamp, boxes, requested: initiallyRequested, signal, onWidth, zoom, zoomSurfaceClass, t, onReady }: {
  readonly stamp?: string
  readonly boxes?: number[][]
  readonly document: PdfDocument
  readonly page: number
  readonly requested: boolean
  readonly signal: AbortSignal
  readonly onWidth: ((width: number) => void) | undefined
  readonly zoom: number
  readonly zoomSurfaceClass: string
  readonly onReady: () => void
} & { t: typeof pdfText }): ReactNode {
  const host = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState<number>()
  const [requested, setRequested] = useState(initiallyRequested)
  const [visible, setVisible] = useState(initiallyRequested)
  const renderedZoom = useRef<number>(undefined)
  const pendingRender = useRef(Promise.resolve())
  const textTask = useRef<ReturnType<ReturnType<typeof pdfTextRenderer>>>(undefined)
  const [state, setState] = useState<'loading' | 'ready'>('loading')
  const [failure, setFailure] = useState<{ readonly error: unknown }>()
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => { setAttempt(value => value + 1) }, [])
  useEffect(() => {
    const node = host.current as HTMLDivElement
    if (typeof IntersectionObserver === 'undefined') {
      setRequested(true)
      setVisible(true)
      return
    }
    let disposed = false
    const observer = new IntersectionObserver((entries) => {
      if (disposed) return
      const intersects = entries.some(entry => entry.isIntersecting)
      setVisible(intersects)
      if (!intersects) return
      setRequested(true)
    }, { rootMargin: '100% 0px' })
    observer.observe(node)
    return () => {
      disposed = true
      observer.disconnect()
    }
  }, [page])
  useEffect(() => () => { textTask.current?.cancel() }, [])
  useEffect(() => {
    if (!requested && !initiallyRequested) return
    setFailure(undefined)
    if (renderedZoom.current !== undefined && (!visible || renderedZoom.current === zoom)) return
    const node = canvas.current as HTMLCanvasElement
    const lifetime = new AbortController()
    const renderSignal = AbortSignal.any([lifetime.signal, signal])
    let newText: typeof textTask.current
    pendingRender.current = pendingRender.current.then(async () => {
      renderSignal.throwIfAborted()
      const buffer = node.ownerDocument.createElement('canvas')
      try {
        const size = await renderPdfPage(document, page, buffer, renderSignal, window.devicePixelRatio * zoom,
          textTask.current === undefined ? (pdfPage, viewport) => {
            newText = pdfTextRenderer(text.current as HTMLDivElement)(pdfPage, viewport)
            return newText
          } : undefined)
        renderSignal.throwIfAborted()
        const context = node.getContext('2d')
        if (context === null) throw new Error('无法创建 PDF 画布')
        node.width = buffer.width
        node.height = buffer.height
        node.style.setProperty('--pdf-page-width', `${size.width}px`)
        node.style.setProperty('--pdf-page-height', `${size.height}px`)
        context.drawImage(buffer, 0, 0)
        textTask.current ??= newText
        newText = undefined
        renderedZoom.current = zoom
        setWidth(size.width)
        onWidth?.(size.width)
        setState('ready')
        onReady()
      } finally {
        buffer.width = buffer.height = 0
        newText?.cancel()
      }
    }).catch((error: unknown) => { if (!renderSignal.aborted) setFailure({ error }) })
    return () => { lifetime.abort(); newText?.cancel() }
  }, [document, page, requested, initiallyRequested, visible, zoom, signal, attempt, onWidth, onReady])
  return <div ref={host} className={css.page} data-pdf-page={page}>
    {failure === undefined && state !== 'ready' && (requested
      ? <div className={css.placeholder} role="status" aria-label={t('rendering')} />
      : <div className={css.placeholder} />)}
    {failure !== undefined && <div className={css.status} role="alert">
      <span>{failureText(failure.error, t)}</span>
      <Button size="sm" onClick={retry}>{t('retry')}</Button>
    </div>}
    <div className={`${css.surface} ${zoomSurfaceClass}`} data-document-zoom-surface
      style={{ '--document-zoom-width': `${width ?? 0}px` } as CSSProperties}
      hidden={state !== 'ready'}>
      <canvas ref={canvas} className={css.canvas} role="img" aria-label={t('pageImage', { page })} />
      <div ref={text} className={css.text} data-pdf-text />
      <ScanOverlay stamp={stamp} boxes={boxes} />
    </div>
  </div>
}

function failureText(error: unknown, t: typeof pdfText): string {
  if (error instanceof PdfWorkerFailure) return t('workerFailed')
  if (error instanceof Error && error.name === 'PasswordException') return t('password')
  return t('failed', { message: error instanceof Error ? error.message : String(error) })
}
