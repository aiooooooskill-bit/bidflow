import workerSource from 'pdfjs-dist/build/pdf.worker.min.mjs?raw'

export { workerSource }

export type PdfAssetKind = 'cMapUrl' | 'standardFontDataUrl' | 'wasmUrl'

export type PdfAssetMap = Readonly<Record<PdfAssetKind, Readonly<Record<string, string>>>>

declare global {
  const __BF_PDFJS_ASSETS__: PdfAssetMap
}

export interface PdfBinaryDataFactory {
  fetch(request: { readonly kind: PdfAssetKind; readonly filename: string }): Promise<Uint8Array>
}

export function createPdfBinaryDataFactory(assets: PdfAssetMap = __BF_PDFJS_ASSETS__): new () => PdfBinaryDataFactory {
  return class implements PdfBinaryDataFactory {
    fetch({ kind, filename }: { readonly kind: PdfAssetKind; readonly filename: string }): Promise<Uint8Array> {
      return Promise.resolve().then(() => {
        const files = assets[kind]
        const data = Object.hasOwn(files, filename) ? files[filename] : undefined
        if (data === undefined) throw new Error(`PDF.js 缺少内联资源： ${kind}/${filename}`)
        return Uint8Array.from(atob(data), character => character.charCodeAt(0))
      })
    }
  }
}
