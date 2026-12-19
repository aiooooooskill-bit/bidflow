import { useEffect, useRef, useState } from 'react'
import { parseExcel } from './parse.ts'
import { excelFormat } from './format.ts'
import type { ExcelPreview } from './model.ts'
import { zh } from './locales.ts'
import css from './ExcelBody.module.ts'

const limits = { maxBytes: 16 * 1024 * 1024, maxCells: 250_000, timeoutMs: 15_000 }

export function ExcelBody({ data, path, signal, loadWorkbook }) {
  const [state, setState] = useState<{ value: ExcelPreview } | { error: string }>()
  const [attempt, setAttempt] = useState(0)
  const [workbook, setWorkbook] = useState(null)
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const controller = new AbortController()
    const active = AbortSignal.any([controller.signal, signal])
    void parseExcel(data, excelFormat(path), limits, active).then(
      value => { if (!active.aborted) setState({ value }) },
      error => { if (!active.aborted) setState({ error: error?.message }) },
    )
    void loadWorkbook().then(module => { if (!active.aborted) setWorkbook(module) }).catch(() => {})
    return () => controller.abort()
  }, [data, path, signal, attempt, loadWorkbook])
  useEffect(() => {
    if (!host.current || !workbook || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => window.dispatchEvent(new Event('resize')))
    observer.observe(host.current)
    return () => observer.disconnect()
  }, [workbook, state])
  if (!state) return <p className={css.status} role="status">{zh.loading}</p>
  if ('error' in state) return <div className={css.status} role="alert">
    {zh[state.error] || zh.invalid}
    <button type="button" onClick={() => { setState(undefined); setAttempt(value => value + 1) }}>{zh.retry}</button>
  </div>

  const { sheets, unsupportedFeatures } = state.value
  const hasFormulas = sheets.some(sheet => sheet.celldata?.some(cell => cell.v?.f !== undefined))
  const Workbook = workbook?.Workbook
  return <section className={css.body} data-excel-preview aria-label={zh.title}>
    {workbook && <style>{workbook.styles}</style>}
    {unsupportedFeatures.length > 0 && <div className={css.notice} role="note">⚠
      {zh.unsupportedNotice.replace('{features}', unsupportedFeatures.map(feature => zh[feature]).join(zh.featureSeparator))}
    </div>}
    {Workbook ? <div ref={host} className={`${css.workbook} ${hasFormulas ? css.withFormulaWarning : ''}`}>
      {hasFormulas && <details className={css.formulaWarning}><summary aria-label={zh.formulaWarning}>⚠</summary>
        <span className="bf-pv-excel-formula">{zh.formulaWarning}</span></details>}
      <Workbook data={sheets} lang={zh.language} allowEdit={false} showToolbar={false} showFormulaBar
        showSheetTabs forceCalculation={false} cellContextMenu={['copy']} headerContextMenu={[]}
        sheetTabContextMenu={[]} filterContextMenu={[]} />
    </div> : <>
      {hasFormulas && <div className={css.notice} role="note">{zh.formulaWarning}</div>}
      <ReadOnlySheets sheets={sheets} />
    </>}
  </section>
}

function columnLabel(index: number) {
  let label = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(65 + (n - 1) % 26) + label
  }
  return label
}

function ReadOnlySheets({ sheets }: Pick<ExcelPreview, 'sheets'>) {
  const visible = sheets.filter(sheet => sheet.hide !== 1)
  const list = visible.length ? visible : sheets
  const [index, setIndex] = useState(0)
  const sheet = list[index] ?? list[0]!
  const cells = new Map(sheet.celldata?.map(cell => [`${cell.r}_${cell.c}`, cell.v]))
  const merges = sheet.config?.merge ?? {}
  const covered = new Set<string>()
  for (const { r, c, rs, cs } of Object.values(merges)) {
    for (let row = r; row < r + rs; row++) {
      for (let col = c; col < c + cs; col++) {
        if (row !== r || col !== c) covered.add(`${row}_${col}`)
      }
    }
  }
  const columns = Array.from({ length: sheet.column ?? 1 }, (_, col) => col)
  return <>
    <div key={index} className="bf-pv-excel-table" tabIndex={0}>
      <table>
        <colgroup><col style={{ width: 44 }} />{columns.map(col => <col key={col}
          style={{ width: sheet.config?.columnlen?.[col] ?? sheet.defaultColWidth ?? 73 }} />)}</colgroup>
        <thead><tr><th></th>{columns.map(col => <th key={col} scope="col">{columnLabel(col)}</th>)}</tr></thead>
        <tbody>{Array.from({ length: sheet.row ?? 1 }, (_, row) => <tr key={row}
          style={{ height: sheet.config?.rowlen?.[row] ?? sheet.defaultRowHeight ?? 20 }}>
          <th scope="row">{row + 1}</th>
          {columns.map(col => {
            const id = `${row}_${col}`
            if (covered.has(id)) return null
            const cell = cells.get(id)
            return <td key={col} colSpan={merges[id]?.cs} rowSpan={merges[id]?.rs} style={{
              color: cell?.fc, background: cell?.bg, fontWeight: cell?.bl ? 600 : undefined,
              textAlign: cell?.ht === 0 ? 'center' : cell?.ht === 2 ? 'right' : 'left',
            }}>{cell?.m ?? String(cell?.v ?? '')}</td>
          })}
        </tr>)}</tbody>
      </table>
    </div>
    <div className="bf-pv-excel-tabs" role="group" aria-label="工作表">{list.map((tab, number) =>
      <button type="button" key={number} aria-pressed={tab === sheet} onClick={() => setIndex(number)}>{tab.name}</button>)}</div>
  </>
}
