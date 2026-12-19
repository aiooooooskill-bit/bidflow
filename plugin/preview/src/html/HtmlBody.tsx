import { useMemo } from 'react'
import { createBasicHtmlDocument } from './basic-document.ts'

export function HtmlBody({ data }) {
  const html = useMemo(() => {
    try { return createBasicHtmlDocument(data) } catch { return undefined }
  }, [data])
  return html === undefined
    ? <p className="bf-pv-status" role="alert">无法预览此 HTML 文件。</p>
    : <iframe className="bf-pv-html" srcDoc={html} sandbox="" title="HTML 预览" data-html-preview />
}
