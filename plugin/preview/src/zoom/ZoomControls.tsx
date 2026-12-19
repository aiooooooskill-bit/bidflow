import { forwardRef, useImperativeHandle, useState } from 'react'
import type { ZoomLabels } from './types.ts'

export const DOCUMENT_ZOOM = { minimum: 0.1, maximum: 4 }
export type ZoomControlsHandle = { showZoom: (zoom: number) => void }

export const ZoomControls = forwardRef<ZoomControlsHandle, {
  zoom: number
  labels: ZoomLabels
  visible: boolean
  fit: { label: string; selected: boolean; onSelect: () => void }
  onZoom: (zoom: number) => void
  onActiveChange: (active: boolean) => void
}>(function ZoomControls({ zoom, labels, visible, fit, onZoom, onActiveChange }, ref) {
  const [value, setValue] = useState(zoom)
  useImperativeHandle(ref, () => ({ showZoom: setValue }), [])
  return <div className="bf-pv-zoom-controls" data-visible={visible} role="group" aria-label={labels.controls}
    onPointerEnter={() => onActiveChange(true)} onPointerLeave={() => onActiveChange(false)}>
    <button type="button" aria-label={labels.out} onClick={() => onZoom(value / 1.25)}>−</button>
    <span>{labels.value(Math.round(value * 100))}</span>
    <button type="button" aria-label={labels.into} onClick={() => onZoom(value * 1.25)}>＋</button>
    <button type="button" aria-pressed={fit.selected} onClick={fit.onSelect}>{fit.label}</button>
  </div>
})
