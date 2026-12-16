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
  /** Polilínea de Routes del envío (`ruta.polyline`, specs/api.md). Opcional y puede ser null. */
  ruta?: RutaContrato
  confirmado_en: string | null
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
  /** Solo negocio y sucursal. Con rol sucursal debe ser una de las suyas; si no, se usa la primera. */
  sucursal_id?: string
}

/** Un renglón de GET /envios/{id}/linea-de-tiempo. En el rastreo público solo vienen los que tienen publico: true. */
export type EventoTimeline = {
  id: string
  tipo: string
  mensaje: string
  publico?: boolean
  actor_rol?: string
  metadatos?: Record<string, unknown>
  ocurrido_en: string
}

export type RastreoPublico = {
  codigo: string
  estado: EstadoEnvio
  fase_mapa: EstadoEnvio
  estado_texto: string
  origen: { barrio: string; lat: number; lng: number }
  destino: { barrio: string; lat: number; lng: number }
  repartidor: { nombre: string; vehiculo: string } | null
  ubicacion_actual: {
    lat: number
    lng: number
    /** Grados de 0 a 360 (specs/api.md, PR #109). Mismo valor que `rumbo`. */
    heading?: number | null
    /** Alias anterior de `heading`. */
    rumbo?: number | null
    velocidad_kmh: number
    distancia_restante_m?: number | null
    eta_segundos?: number | null
    registrado_en: string
  } | null
  /** En el rastreo, specs/api.md la deja como arreglo de `{lat, lng}`; la web también acepta `{ polyline }`. */
  ruta: RutaContrato
  /** Opcionales (PR #109). Repiten los de `ubicacion_actual`. Sin ellos, la web no muestra el ETA. */
  eta_segundos?: number | null
  distancia_restante_m?: number | null
  linea_de_tiempo: EventoTimeline[]
  actualizado_en: string
}

/** La polilínea de Routes: arreglo en el rastreo, `{ polyline, duracion_s }` en Envio (specs/api.md). Nunca una recta. */
export type RutaContrato =
  | { lat: number; lng: number }[]
  | { polyline?: { lat: number; lng: number }[] | null; duracion_s?: number | null }
  | null

export type MarcoWs = {
  tipo: string
  canal?: string
  ocurrido_en: string
  datos: unknown
}

export type EstadoOperativo = 'pendiente' | 'disponible' | 'ocupado' | 'fuera_de_turno'

/** Perfil de GET /admin/repartidores/disponibles más la distancia a la puerta. */
export type RepartidorMesa = {
  usuario_id: string
  nombre: string
  vehiculo: string
  placa: string
  estado_operativo: EstadoOperativo
  distancia_km: string
}

/** Los roles de specs/api.md. Salen del token y de GET /auth/yo. */
export type RolUsuario = RolAutor

export type Usuario = {
  id: string
  nombre: string
  apellido: string
  correo: string
  telefono: string
  rol: RolUsuario
  estado: string
  negocio_id: string | null
  sucursal_ids: string[]
  creado_en: string
}

type DatosRegistro = {
  nombre: string
  apellido: string
  correo: string
  telefono: string
  contrasena: string
}

export type RegistroPersona = DatosRegistro & { tipo: 'persona' }

export type RegistroNegocio = DatosRegistro & {
  tipo: 'negocio'
  negocio: {
    nombre_comercial: string
    ruc: string
    modo_facturacion: 'mensual' | 'por_envio'
    correo_facturacion: string
  }
  sucursal: {
    nombre: string
    direccion: string
    referencia: string | null
    barrio: string
    lat: number
    lng: number
  }
}

/** Cuerpo de POST /auth/registro para persona y negocio. El repartidor se registra desde la app. */
export type Registro = RegistroPersona | RegistroNegocio

export type Sesion = {
  token_acceso: string
  token_actualizacion: string
  expira_en: number
  tipo_token: 'Bearer'
  usuario: Usuario
}

export type Negocio = {
  id: string
  nombre_comercial: string
  ruc: string
  modo_facturacion: 'mensual' | 'por_envio'
  correo_facturacion: string
  dueno_id: string
}

export type ResumenMensual = {
  mes: string
  moneda: 'PAB'
  monto_total: string
  envios_contados: number
  por_sucursal: { sucursal_id: string; nombre: string; monto: string; envios: number }[]
}

export type FiltroMesa = {
  estado?: EstadoEnvio | ''
  desde?: string
  hasta?: string
}

export type CrearEnvio = {
  cotizacion_id: string
  destinatario_nombre: string
  destinatario_telefono: string
  contenido: string
  notas: string | null
}

export type CategoriaTicket = 'donde_esta' | 'dano' | 'pago' | 'otro'

export type EstadoTicket = 'abierto' | 'en_atencion' | 'resuelto' | 'cerrado'

export type PrioridadTicket = 'normal' | 'alta'

export type PersonaTicket = { id: string; nombre: string }

/** Rol del usuario según specs/api.md. Va en el autor de cada mensaje del ticket. */
export type RolAutor = 'persona' | 'negocio' | 'sucursal' | 'repartidor' | 'soporte' | 'admin'

export type AutorTicket = PersonaTicket & { rol: RolAutor }

export type MensajeTicket = {
  id: string
  autor: AutorTicket
  cuerpo: string
  creado_en: string
}

export type Ticket = {
  id: string
  envio_id: string
  codigo_envio: string
  asunto: string
  categoria: CategoriaTicket
  estado: EstadoTicket
  prioridad: PrioridadTicket
  abierto_por: PersonaTicket
  asignado_a: PersonaTicket | null
  mensajes: MensajeTicket[]
  creado_en: string
  actualizado_en: string
}

export type PedirAyuda = {
  categoria: CategoriaTicket
  mensaje: string
}

export type CambiarTicket = {
  estado?: EstadoTicket
  prioridad?: PrioridadTicket
  asignado_a?: string | null
}

export type FiltroTickets = {
  estado?: EstadoTicket | ''
}
