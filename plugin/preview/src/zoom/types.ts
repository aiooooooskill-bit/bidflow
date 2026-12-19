export type ZoomPreference =
  | { readonly kind: 'fit-width' }
  | { readonly kind: 'fixed'; readonly scale: number }

export const FIT_WIDTH: ZoomPreference = { kind: 'fit-width' }

export interface ZoomLabels {
  readonly controls: string
  readonly menu: string
  readonly out: string
  readonly into: string
  readonly value: (percent: number) => string
  readonly fitWidth: string
}
