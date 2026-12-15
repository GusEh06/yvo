const fallback = {
  magenta: '#e8317f',
  jade: '#14b8a6',
  eggplant: '#2a1230',
  blush: '#fff4f7',
  route: '#14b8a6',
  'route-casing': '#2a1230',
} as const

export type BrandColor = keyof typeof fallback

/** Lee el token desde tokens.css. El fallback solo cubre el primer pintado. */
export function brandColor(name: BrandColor) {
  if (typeof document === 'undefined') return fallback[name]
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()
  return value || fallback[name]
}
