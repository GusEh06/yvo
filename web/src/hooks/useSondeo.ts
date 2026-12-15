import { useEffect, useRef } from 'react'

/** Repite una lectura cada cierto tiempo mientras la pestaña se ve. Con el API real, es lo que mantiene la conversación al día. */
export function useSondeo(leer: () => void, ms = 6000, activo = true) {
  const ultima = useRef(leer)
  useEffect(() => {
    ultima.current = leer
  })
  useEffect(() => {
    if (!activo) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') ultima.current()
    }, ms)
    return () => window.clearInterval(timer)
  }, [ms, activo])
}
