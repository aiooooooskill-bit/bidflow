import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from 'pdfjs-dist'

export type PdfDocument = Pick<PDFDocumentProxy, 'numPages' | 'getPage'>

export interface PdfSession {
  readonly document: Promise<PdfDocument>
  dispose(): Promise<void>
}

export interface PdfPageSize {
  readonly width: number
  readonly height: number
}

export type RenderPdfText = (page: PDFPageProxy, viewport: PageViewport) => {
  readonly promise: Promise<void>
  cancel(): void
}

export async function renderPdfPage(
  document: PdfDocument,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  pixelRatio: number,
  renderText?: RenderPdfText,
): Promise<PdfPageSize> {
  signal.throwIfAborted()
  const page: PDFPageProxy = await document.getPage(pageNumber)
  try {
    signal.throwIfAborted()
    const viewport = page.getViewport({ scale: 96 / 72 })
    const ratio = Math.min(pixelRatio, Math.sqrt(16_777_216 / (viewport.width * viewport.height)))
    canvas.width = Math.max(1, Math.floor(viewport.width * ratio))
    canvas.height = Math.max(1, Math.floor(viewport.height * ratio))
    canvas.style.setProperty('--pdf-page-width', `${viewport.width}px`)
    canvas.style.setProperty('--pdf-page-height', `${viewport.height}px`)
    const task = page.render({
      canvas,
      viewport,
      transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
    })
    let text: ReturnType<RenderPdfText> | undefined
    let cancelled = false
    const cancel = (): void => {
      if (cancelled) return
      cancelled = true
      task.cancel()
      text?.cancel()
    }
    signal.addEventListener('abort', cancel, { once: true })
    try {
      text = renderText?.(page, viewport)
      if (signal.aborted) cancel()
      await Promise.all([task.promise, text?.promise])
      signal.throwIfAborted()
      return { width: viewport.width, height: viewport.height }
    } catch (error) {
      cancel()
      await Promise.allSettled([task.promise, text?.promise])
      throw error
    } finally {
      signal.removeEventListener('abort', cancel)
    }
  } finally {
    page.cleanup()
  }
}
