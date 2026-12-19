import { ExcelPreviewError } from './error.ts'

export type ExcelFormat = 'xlsx' | 'xls' | 'csv' | 'tsv'

export function excelFormat(path: string): ExcelFormat {
  const suffix = path.slice(path.lastIndexOf('.') + 1).toLowerCase()
  if (suffix === 'xlsx' || suffix === 'xls' || suffix === 'csv' || suffix === 'tsv') return suffix
  throw new ExcelPreviewError('invalid')
}
