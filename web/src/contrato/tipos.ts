export type Tamano = 'sobre' | 'pequeno' | 'mediano' | 'grande'

export type Direccion = {
  direccion: string
  referencia: string | null
  barrio: string
  lat: number
  lng: number
}

export type Cotizacion = {
  id: string
  tarifa_version: number
  estado: 'vigente' | 'vencida'
  vence_en: string
  moneda: 'PAB'
  tamano: Tamano
  multiplicador: string
  valor_declarado: string
  quiere_seguro: boolean
  km_recta: string
  km_ruta: string
  km_umbral: string
  km_exceso: string
  monto_anillo: string
  monto_recargo: string
  monto_tamano: string
  monto_seguro: string
  monto_crudo: string
  monto_total: string
  dentro_de_cobertura: boolean
  origen: Direccion
  destino: Direccion
  ruta: { lat: number; lng: number }[]
  creado_en: string
}

export type EstadoEnvio =
  | 'borrador'
  | 'cotizado'
  | 'confirmado'
  | 'asignado'
  | 'aceptado'
  | 'recogido'
  | 'en_camino'
  | 'entregado'
  | 'cancelado'

export type Envio = {
  id: string
  codigo: string
  token_rastreo: string | null
  cotizacion_id: string | null
  estado: EstadoEnvio
  estado_texto: string
  repartidor: { id: string; nombre: string; vehiculo: string } | null
  origen: Direccion
  destino: Direccion
  destinatario_nombre: string
  destinatario_telefono: string
  contenido: string
  notas: string | null
  tamano: Tamano
  valor_declarado: string
  quiere_seguro: boolean
  monto_total: string | null
  moneda: 'PAB'
  enlace: string | null
  ruta: { lat: number; lng: number }[]
  creado_en: string
  actualizado_en: string
}

export type Confirmacion = {
  envio: Envio
  pin: string
  pin_aviso: string
}

export type PedirCotizacion = {
  origen: Direccion
  destino: Direccion
  tamano: Tamano
  valor_declarado: string
  quiere_seguro: boolean
}

export type CrearEnvio = {
  cotizacion_id: string
  destinatario_nombre: string
  destinatario_telefono: string
  contenido: string
  notas: string | null
}
