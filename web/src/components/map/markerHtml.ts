import type { MarkerKind } from '@/components/map/types'

const drop = `<svg viewBox="0 0 64 84" width="32" height="42" aria-hidden="true">
  <path fill="var(--magenta)" d="M32 3C32 3 7 36 7 53a25 25 0 0 0 50 0C57 36 32 3 32 3z"/>
  <ellipse cx="24" cy="52" rx="4" ry="4.6" fill="var(--blush)"/>
  <ellipse cx="40" cy="52" rx="4" ry="4.6" fill="var(--blush)"/>
  <circle cx="25.3" cy="52.4" r="1.7" fill="var(--eggplant)"/>
  <circle cx="41.3" cy="52.4" r="1.7" fill="var(--eggplant)"/>
</svg>`

function dot(fill: string, stroke: string) {
  return `<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
    <circle cx="9" cy="9" r="6.5" fill="${fill}" stroke="${stroke}" stroke-width="3"/>
  </svg>`
}

export function markerHtml(kind: MarkerKind) {
  if (kind === 'courier') return drop
  if (kind === 'origin') return dot('var(--blush)', 'var(--eggplant)')
  return dot('var(--magenta)', 'var(--magenta)')
}
