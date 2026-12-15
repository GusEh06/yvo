import type { Stop } from '@/api/types'
import type { Registro } from '@/contrato/tipos'
import { digitsOnly, isPanamaMobile } from '@/lib/format'

export type TipoCuenta = 'persona' | 'negocio'

export type ValoresRegistro = {
  tipo: TipoCuenta
  nombre: string
  apellido: string
  correo: string
  telefono: string
  contrasena: string
  nombre_comercial: string
  ruc: string
  modo_facturacion: 'mensual' | 'por_envio'
  correo_facturacion: string
  sucursal_nombre: string
  ubicacion: Stop | null
  referencia: string
}

export type CampoRegistro = Exclude<keyof ValoresRegistro, 'tipo' | 'modo_facturacion' | 'referencia'>

export type ErroresRegistro = Partial<Record<CampoRegistro, string>>

export const VALORES_VACIOS: ValoresRegistro = {
  tipo: 'persona',
  nombre: '',
  apellido: '',
  correo: '',
  telefono: '',
  contrasena: '',
  nombre_comercial: '',
  ruc: '',
  modo_facturacion: 'mensual',
  correo_facturacion: '',
  sucursal_nombre: 'Principal',
  ubicacion: null,
  referencia: '',
}

export const MIN_CONTRASENA = 8

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function correoValido(correo: string) {
  return CORREO.test(correo.trim())
}

const ORDEN: CampoRegistro[] = [
  'nombre',
  'apellido',
  'correo',
  'telefono',
  'contrasena',
  'nombre_comercial',
  'ruc',
  'correo_facturacion',
  'sucursal_nombre',
  'ubicacion',
]

export type ResultadoRegistro =
  | { ok: true; pedido: Registro }
  | { ok: false; errores: ErroresRegistro; primero: CampoRegistro }

/** Revisa el formulario y arma el cuerpo de POST /auth/registro. Los mensajes se muestran tal cual. */
export function validarRegistro(valores: ValoresRegistro): ResultadoRegistro {
  const errores: ErroresRegistro = {}
  const nombre = valores.nombre.trim()
  const apellido = valores.apellido.trim()
  const correo = valores.correo.trim()
  if (nombre.length < 2) errores.nombre = 'Escribe tu nombre.'
  if (apellido.length < 2) errores.apellido = 'Escribe tu apellido.'
  if (!correoValido(correo)) errores.correo = 'Ese correo no se ve bien. Revísalo.'
  if (!isPanamaMobile(valores.telefono)) errores.telefono = 'Escribe tu celular de 8 dígitos, empieza con 6.'
  if (valores.contrasena.length < MIN_CONTRASENA) errores.contrasena = 'Usa al menos ' + MIN_CONTRASENA + ' caracteres.'

  const esNegocio = valores.tipo === 'negocio'
  const facturacion = valores.correo_facturacion.trim() || correo
  if (esNegocio) {
    if (valores.nombre_comercial.trim().length < 2) errores.nombre_comercial = 'Escribe el nombre de tu negocio.'
    if (valores.ruc.trim().length < 3) errores.ruc = 'Escribe el RUC de tu negocio.'
    if (!correoValido(facturacion)) errores.correo_facturacion = 'Ese correo de facturación no se ve bien.'
    if (valores.sucursal_nombre.trim().length < 2) errores.sucursal_nombre = 'Ponle un nombre a tu primera sucursal.'
    if (!valores.ubicacion) errores.ubicacion = 'Elige dónde queda tu sucursal.'
  }

  const primero = ORDEN.find((campo) => errores[campo])
  if (primero) return { ok: false, errores, primero }

  const base = {
    nombre,
    apellido,
    correo,
    telefono: '+507' + digitsOnly(valores.telefono),
    contrasena: valores.contrasena,
  }
  if (!esNegocio || !valores.ubicacion) return { ok: true, pedido: { tipo: 'persona', ...base } }
  return {
    ok: true,
    pedido: {
      tipo: 'negocio',
      ...base,
      negocio: {
        nombre_comercial: valores.nombre_comercial.trim(),
        ruc: valores.ruc.trim(),
        modo_facturacion: valores.modo_facturacion,
        correo_facturacion: facturacion,
      },
      sucursal: {
        nombre: valores.sucursal_nombre.trim(),
        direccion: valores.ubicacion.address,
        referencia: valores.referencia.trim() || null,
        barrio: valores.ubicacion.label,
        lat: valores.ubicacion.lat,
        lng: valores.ubicacion.lng,
      },
    },
  }
}
