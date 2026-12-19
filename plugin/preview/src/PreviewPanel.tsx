import { localMinute } from './ScanOverlay.jsx'
import { originLabel } from './FilePages.jsx'
import { Component, useCallback, useEffect, useRef, useState } from 'react'
import { clampWidth, previewFormat, rememberWidth } from './model.js'
import { unbox } from './remote.ts'
import { officeZh } from './office/locales.ts'

const renderers = {
  pdf: () => import('./pdf/pdf.tsx').then(module => module.PdfBody),
  excel: () => import('./excel/ExcelBody.tsx').then(module => module.ExcelBody),
  markdown: () => import('./markdown/MarkdownBody.tsx').then(module => module.MarkdownBody),
  image: () => import('./image/ImageBody.tsx').then(module => module.ImageBody),
  html: () => import('./html/HtmlBody.tsx').then(module => module.HtmlBody),
  text: () => import('./TextBody.tsx').then(module => module.TextBody),
}
renderers.office = renderers.pdf
renderers.code = renderers.text

async function loadWorkbook() {
  // 桌面加载器是否提供 React DOM 由运行时决定。
  if (!require('react-dom')?.createPortal) return null
  return import('./excel/workbook.ts')
}

class PreviewError extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed ? <p className="bf-pv-status" role="alert">{this.props.message}</p> : this.props.children
  }
}

export function PreviewPanel({ t, state, width, setWidth, storage, close, select, api, lifetime, actions }) {
  const tab = state.tabs.find(item => item.id === state.active)
  const drag = useRef(null)
  const updateWidth = next => {
    const value = clampWidth(next)
    setWidth(value)
    rememberWidth(storage, value)
  }
  if (!tab) return null
  return <aside className="bf-pv-panel" style={{ flexBasis: `${width}%` }} aria-label={t('pvTitle')}>
    <div className="bf-pv-resize" role="separator" aria-label={t('pvResize')} aria-orientation="vertical"
      tabIndex={0} aria-valuemin={25} aria-valuemax={75} aria-valuenow={Math.round(width)}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        updateWidth(width + (event.key === 'ArrowLeft' ? 2 : -2))
      }}
      onPointerDown={event => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        const available = event.currentTarget.parentElement.parentElement.getBoundingClientRect().width
        drag.current = { x: event.clientX, width, available }
      }}
      onPointerMove={event => {
        if (drag.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
          const { x, width: initial, available } = drag.current
          if (available > 0) updateWidth(initial + (x - event.clientX) / available * 100)
        }
      }}
      onLostPointerCapture={() => { drag.current = null }} />
    {tab.parts ? <UploadPreview {...{ t, tab, state, close, select }} />
      : <PreviewFile key={tab.id} {...{ t, tab, state, api, lifetime, close, select, actions }} />}
  </aside>
}

function PreviewHeader({ t, state, id, select, close, refresh = undefined }) {
  return <div className="bf-pv-header">
      <div className="bf-pv-tabs" role="tablist" aria-label={t('pvTitle')}>
        {state.tabs.map(file => <button type="button" role="tab" key={file.id} title={file.name}
          aria-selected={file.id === id} onClick={() => select(file.id)}>{file.name}</button>)}
      </div>
      {refresh && <button type="button" className="bf-pv-icon" aria-label={t('pvRefresh')} title={t('pvRefresh')}
        onClick={refresh}>↻</button>}
      <button type="button" className="bf-pv-icon" aria-label={t('pvClose')} title={t('pvClose')} onClick={close}>✕</button>
  </div>
}

// 上传时还未建项目和会话。按 scan 的全局序号直接定位，不根据相似文本猜页码。
function UploadPreview({ t, tab, state, close, select }) {
  const target = useRef(null)
  useEffect(() => {
    target.current?.scrollIntoView({ block: 'center' })
  }, [tab.location])
  return <>
    <PreviewHeader {...{ t, state, id: tab.id, select, close }} />
    <div className="bf-pv-hint" role="status">{t('originalText', { number: tab.location.position })}</div>
    <div className="bf-pv-viewer bf-pv-source" role="tabpanel" aria-label={tab.name}>
      {tab.parts.map(part => part.texts.map((text, i) => {
        const number = part.start + i
        const active = number === tab.location.position
        return <p key={number} ref={active ? target : null} aria-current={active || undefined}>
          <span>{number}</span>{text}
        </p>
      }))}
    </div>
  </>
}

export function PreviewFile({ t, tab, state, api, lifetime, close, select, actions }) {
  const [opened] = useState(localMinute)
  const stamp = tab.protected ? tab.stamp || opened : undefined
  const { id, sessionId, path, location, name, version } = tab
  const format = previewFormat(path)
  const [attempt, setAttempt] = useState(0)
  const [load, setLoad] = useState(null)
  const [located, setLocated] = useState(null)
  // 只在转换/读取失败时提供“用系统应用打开”（确认图 08 的失败处理）；右上角不再放此按钮。
  const [opening, setOpening] = useState(false)
  const [openError, setOpenError] = useState('')
  const onLocation = useCallback(page => setLocated({ location, page }), [location])
  useEffect(() => {
    if (format === 'unsupported') return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, lifetime])
    void Promise.all([api.read({ sessionId, path }, format, signal), renderers[format]()]).then(([result, Body]) => {
      signal.throwIfAborted()
      setLoad({ Body, value: unbox(result, t('pvReadFailed')), signal, attempt, version })
    }).catch(error => { if (!signal.aborted) setLoad({ error: error?.message || t('pvReadFailed'), attempt, version }) })
    return () => controller.abort()
  }, [api, attempt, format, lifetime, path, sessionId, t, version])

  const current = load?.attempt === attempt && load.version === version ? load : null
  const Body = current?.Body
  async function openSystem() {
    setOpenError('')
    setOpening(true)
    try { await api.open({ sessionId, path }, lifetime) }
    catch (error) { if (!lifetime.aborted) setOpenError(error?.message || t('pvOpenFailed')) }
    finally { setOpening(false) }
  }
  return <>
    {state && <PreviewHeader {...{ t, state, id, select, close }} refresh={() => {
      setLocated(null)
      setAttempt(value => value + 1)
    }} />}
    {actions}
    {tab.source && <div className="bf-pv-hint">{originLabel(t, tab.source)}</div>}
    {state && location && located?.location === location && <div className="bf-pv-hint" role="status">
      {located.page === null ? t('pvNotLocated')
        : t(location.label ? 'pvLocatedNamed' : 'pvLocated', { label: location.label, page: located.page })}
    </div>}
    <div className="bf-pv-viewer" data-format={format} role="tabpanel" aria-label={name}>
      {format === 'unsupported' ? <p className="bf-pv-status">{t('pvUnsupported')}</p>
        : current?.error ? <div className="bf-pv-status" role="alert">
          <span>{t(format === 'office' ? 'pvConvertFailed' : 'pvReadFailed')} {current.error}</span>
          {!stamp && <button type="button" onClick={openSystem} disabled={opening}>{t('pvOpen')}</button>}
          {openError && <span>{t('pvOpenFailed')} {openError}</span>}
        </div>
          : Body ? <PreviewError key={attempt} message={t('pvReadFailed')}>
            <Body data={current.value.data} signal={current.signal} {...{ path, name, location, onLocation, format, loadWorkbook, stamp }} />
          </PreviewError>
            : <p className="bf-pv-status" role="status">{t(format === 'office' ? 'pvConverting' : 'pvLoading')}</p>}
    </div>
  </>
}
