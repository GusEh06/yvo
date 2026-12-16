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

/**
 * El marco envio.estado del enlace público puede llegar sin linea_de_tiempo ni ruta:
 * se mezcla con el rastreo que ya hay y lo que falta (o viene undefined) no pisa lo existente.
 */
export function mezclarRastreo(actual: RastreoPublico | null, datos: Partial<RastreoPublico>): RastreoPublico {
  const definidos = Object.fromEntries(Object.entries(datos ?? {}).filter(([, valor]) => valor !== undefined)) as Partial<RastreoPublico>
  return { linea_de_tiempo: [], ruta: [], ...actual, ...definidos } as RastreoPublico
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
    return { rastreo: mezclarRastreo(vista.rastreo, marco.datos as Partial<RastreoPublico>), error: null, aviso: null }
  }
  if (marco.tipo === 'envio.ubicacion') {
    const punto = marco.datos as RastreoPublico['ubicacion_actual']
    if (!vista.rastreo || !punto) return vista
    const { eta_segundos, distancia_restante_m } = punto
    return {
      ...vista,
      aviso: null,
      rastreo: {
        ...vista.rastreo,
        ubicacion_actual: punto,
        // El ETA viaja con la posición en el WS; si el marco no lo trae, se queda el último que llegó.
        eta_segundos: eta_segundos === undefined ? vista.rastreo.eta_segundos : eta_segundos,
        distancia_restante_m: distancia_restante_m === undefined ? vista.rastreo.distancia_restante_m : distancia_restante_m,
        actualizado_en: marco.ocurrido_en,
      },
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

/** Rumbo del repartidor: `heading` del contrato nuevo o `rumbo` de hoy. */
export function rumboDe(ubicacion: RastreoPublico['ubicacion_actual']) {
  if (!ubicacion) return null
  const valor = ubicacion.heading ?? ubicacion.rumbo
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : null
}

/**
 * La frase del ETA, como en branding/ui/tracking.html. Sin `eta_segundos` o ya entregado, no hay frase.
 * Devuelve las partes para poner los minutos en DM Mono.
 */
export function fraseEta(rastreo: RastreoPublico | null) {
  if (!rastreo || rastreo.estado === 'entregado') return null
  const eta = rastreo.eta_segundos ?? rastreo.ubicacion_actual?.eta_segundos
  if (typeof eta !== 'number' || !Number.isFinite(eta) || eta < 0) return null
  if (eta <= 120) return { antes: 'Menos de ', minutos: '2 min', despues: '. Ten a la mano a quien reciba.' }
  const nombre = rastreo.repartidor?.nombre ?? 'El repartidor'
  return { antes: nombre + ' llega en unos ', minutos: Math.max(2, Math.round(eta / 60)) + ' min', despues: '. Puedes cerrar esto, el enlace sigue vivo.' }
}
