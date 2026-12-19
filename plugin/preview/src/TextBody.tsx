import { useMemo, useState } from 'react'

export function TextBody({ data, format }) {
  const text = useMemo(() => new TextDecoder().decode(data), [data])
  const [wrap, setWrap] = useState(true)
  const [copied, setCopied] = useState(false)
  if (text.includes('\u0000')) return <p className="bf-pv-status" role="alert">此文件无法作为文本预览。</p>
  const code = format === 'code'
  return <div className="bf-pv-text" data-wrap={wrap}>
    {code && <div className="bf-pv-code-actions">
      <button type="button" aria-pressed={wrap} onClick={() => setWrap(value => !value)}>自动换行</button>
      <button type="button" onClick={() => {
        void navigator.clipboard.writeText(text).then(() => setCopied(true), () => setCopied(false))
      }}>{copied ? '已复制' : '复制'}</button>
    </div>}
    <pre>{text.split(/\r\n|\n|\r/u).map((line, index) => <span className="bf-pv-text-line" key={index}>
      {code && <span className="bf-pv-line-number" aria-hidden="true">{index + 1}</span>}{line || ' '}
    </span>)}</pre>
  </div>
}
