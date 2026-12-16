const fallback = {
  magenta: '#e8317f',
  jade: '#14b8a6',
  eggplant: '#2a1230',
  blush: '#fff4f7',
  route: '#e8317f',
  'route-casing': '#fff4f7',
} as const

export type BrandColor = keyof typeof fallback

/** Lee el alias definido en index.css a partir de yvo-tokens.css. */
export function brandColor(name: BrandColor) {
  if (typeof document === 'undefined') return fallback[name]
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()
  return value || fallback[name]
}

