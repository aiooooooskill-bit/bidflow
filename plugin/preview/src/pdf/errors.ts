export class PdfWorkerFailure extends Error {
  readonly kind = 'worker'

  constructor(cause: Event) {
    super(undefined, { cause })
    this.name = 'PdfWorkerFailure'
  }
}
