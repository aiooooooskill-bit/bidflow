export class ExcelPreviewError extends Error {
  constructor(readonly code: 'invalid' | 'tooLarge' | 'timeout' | 'encoding', options?: ErrorOptions) {
    super(code, options)
    this.name = 'ExcelPreviewError'
  }
}
