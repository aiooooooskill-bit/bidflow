import { ScanOverlay } from '../ScanOverlay.jsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import { bindImagePan } from './pan.ts'
import { ZoomViewport, zoomSurfaceClass } from '../zoom/ZoomViewport.tsx'
import { FIT_WIDTH, type ZoomPreference } from '../zoom/types.ts'
import css from './ImageBody.module.ts'
import { zh } from './locales.ts'

const types = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml' }
const labels = { controls: zh.zoomControls, menu: zh.zoomMenu, out: zh.zoomOut, into: zh.zoomIn,
  fitWidth: zh.zoomFitWidth, value: percent => zh.zoomValue.replace('{percent}', percent) }
const ignoreScrollport = () => {}

export function ImageBody({ data, path, name, signal, location, stamp }) {
  const [url, setUrl] = useState<string>()
  const [width, setWidth] = useState<number>()
  const [failed, setFailed] = useState(false)
  const [preference, setPreference] = useState<ZoomPreference>(FIT_WIDTH)
  const releasePan = useRef<() => void>(undefined)
  const attach = useCallback((node: HTMLImageElement | null) => {
    releasePan.current?.()
    releasePan.current = node ? bindImagePan(node) : undefined
  }, [])
  useEffect(() => {
    const source = URL.createObjectURL(new Blob([data], { type: types[path.split('.').at(-1).toLowerCase()] }))
    setUrl(source)
    return () => URL.revokeObjectURL(source)
  }, [data, path])
  return <ZoomViewport preference={preference} intrinsicWidth={width} horizontalInset={24} labels={labels}
    signal={signal} scrollportRef={ignoreScrollport} onPreference={setPreference}>
    <div className={css.frame} data-image-preview>
      {failed ? <p className={css.status} role="alert">{zh.failed}</p> : <>
        {!width && <p className={css.status} role="status">{zh.loading}</p>}
        <div className={`${css.surface} ${zoomSurfaceClass}`} data-document-zoom-surface
          style={{ '--document-zoom-width': `${width ?? 0}px` }} hidden={!width}>
          {url && <img ref={attach} className={css.image} src={url} alt={name} decoding="async"
            onLoad={event => setWidth(event.currentTarget.naturalWidth)} onError={() => setFailed(true)} />}
          <ScanOverlay stamp={stamp} boxes={location?.boxes} />
        </div>
      </>}
    </div>
  </ZoomViewport>
}
