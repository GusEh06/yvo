import { createRoot } from 'react-dom/client'

import { YvoAvatar, type YvoAvatarState } from '@/brand/avatar/YvoAvatar'

export const TAMANO_REPARTIDOR = 64

/**
 * El repartidor en el mapa: el avatar de Yvo con su parpadeo, rebote y anillo (yvo-avatar.css).
 * Vive en un nodo propio para que Google y Leaflet lo muevan sin volver a montarlo.
 */
export function crearRepartidor() {
  const el = document.createElement('div')
  el.className = 'yvo-courier'
  const root = createRoot(el)
  let vivo = true
  return {
    el,
    pintar(state: YvoAvatarState, theme: 'light' | 'dark', label: string) {
      if (vivo) root.render(<YvoAvatar state={state} theme={theme} size={TAMANO_REPARTIDOR} label={label} />)
    },
    girar(giro: number) {
      el.style.setProperty('--yvo-giro', giro.toFixed(1) + 'deg')
    },
    quitar() {
      vivo = false
      // Desmontar en medio de un render de React avisa; se deja para después.
      window.setTimeout(() => root.unmount(), 0)
    },
  }
}

export type Repartidor = ReturnType<typeof crearRepartidor>
