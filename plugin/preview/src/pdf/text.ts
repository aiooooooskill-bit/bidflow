import 'pdfjs-dist'
import { TextLayerBuilder } from 'pdfjs-dist/web/pdf_viewer.mjs'
import type { RenderPdfText } from './document.ts'

export function pdfTextRenderer(host: HTMLDivElement): RenderPdfText {
  return (page, viewport) => {
    let cancelled = false
    const lifetime = new AbortController()
    const layer = new TextLayerBuilder({ pdfPage: page, abortSignal: lifetime.signal, onAppend: () => {
      if (cancelled) layer.cancel()
      else host.append(container)
    } })
    const container = layer.div
    container.style.setProperty('--total-scale-factor', String(viewport.scale * viewport.userUnit))
    container.style.setProperty('--scale-round-x', '1px')
    container.style.setProperty('--scale-round-y', '1px')
    const resize = (): void => {
      container.style.scale = String(host.getBoundingClientRect().width / viewport.width)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()
    return {
      promise: layer.render({ viewport } as Parameters<TextLayerBuilder['render']>[0]),
      cancel() {
        cancelled = true
        lifetime.abort()
        observer.disconnect()
        layer.cancel()
        container.remove()
      },
    }
  }
}
