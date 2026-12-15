import type { MarcoWs, RastreoPublico } from '@/contrato/tipos'

export type VistaSeguimiento = {
  rastreo: RastreoPublico | null
  error: string | null
  aviso: string | null
}

export function enlacePublico(origen: string, token: string) {
  return `${origen.replace(/\/$/, '')}/r/${encodeURIComponent(token)}`
}

export function enlaceApp(token: string) {
  return `yvo://rastreo/${encodeURIComponent(token)}`
}

/** Si ya hay datos, el titular sigue siendo el estado. El enlace faltante solo sale sin rastreo. */
export function titularSeguimiento(vista: VistaSeguimiento) {
  if (vista.rastreo) return vista.rastreo.estado_texto
  if (vista.error) return 'No encontramos ese enlace.'
  return 'Buscando el envío.'
}

export function aplicarMarco(vista: VistaSeguimiento, marco: MarcoWs): VistaSeguimiento {
  if (marco.tipo === 'seguimiento.reconectando') {
    const datos = marco.datos as { mensaje?: string }
    return { ...vista, aviso: datos.mensaje ?? 'Reconectando…' }
  }
  if (marco.tipo === 'seguimiento.listo') {
    return { ...vista, aviso: null }
  }
  if (marco.tipo === 'suscripcion.rechazada') {
    const datos = marco.datos as { mensaje?: string }
    const mensaje = datos.mensaje ?? 'No encontramos ese seguimiento.'
    if (vista.rastreo) return { ...vista, aviso: mensaje }
    return { ...vista, error: mensaje }
  }
  if (marco.tipo === 'envio.estado') {
    return { rastreo: marco.datos as RastreoPublico, error: null, aviso: null }
  }
  if (marco.tipo === 'envio.ubicacion') {
    const punto = marco.datos as RastreoPublico['ubicacion_actual']
    if (!vista.rastreo || !punto) return vista
    return {
      ...vista,
      aviso: null,
      rastreo: { ...vista.rastreo, ubicacion_actual: punto, actualizado_en: marco.ocurrido_en },
    }
  }
  if (marco.tipo === 'envio.timeline') {
    const evento = marco.datos as RastreoPublico['linea_de_tiempo'][number]
    if (!vista.rastreo) return vista
    return {
      ...vista,
      rastreo: { ...vista.rastreo, linea_de_tiempo: [...vista.rastreo.linea_de_tiempo, evento] },
    }
  }
  return vista
}
