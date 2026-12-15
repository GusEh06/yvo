import { describe, expect, it } from 'vitest'

import type { RolUsuario } from '@/contrato/tipos'
import {
  areaDeRuta,
  destinoTrasEntrar,
  enlacesDe,
  esRol,
  inicioDe,
  listaDeRoles,
  puedeEntrar,
  ROLES,
  rolesDeArea,
  rutaSegura,
} from '@/session/roles'

const quienEntra = (ruta: string) => ROLES.filter((rol) => puedeEntrar(rol, ruta))

describe('qué rol entra a qué', () => {
  it('/negocio es del negocio y de la sucursal', () => {
    expect(quienEntra('/negocio')).toEqual(['negocio', 'sucursal'])
  })

  it('/admin es solo de admin: ni soporte entra', () => {
    expect(quienEntra('/admin')).toEqual(['admin'])
    expect(areaDeRuta('/admin?rol=repartidor')).toBe('admin')
    expect(rolesDeArea('admin')).toEqual(['admin'])
    expect(destinoTrasEntrar('soporte', '/admin')).toBe('/soporte')
    expect(destinoTrasEntrar('admin', '/admin')).toBe('/admin')
  })

  it('/soporte es de soporte y admin', () => {
    expect(quienEntra('/soporte')).toEqual(['soporte', 'admin'])
  })

  it('/enviar es de persona, negocio, sucursal y admin; el repartidor y soporte no crean envíos', () => {
    expect(quienEntra('/enviar')).toEqual(['persona', 'negocio', 'sucursal', 'admin'])
  })

  it('el detalle de un envío lo ve todo menos el repartidor, que trabaja en la app', () => {
    expect(quienEntra('/envios/f6000001')).toEqual(['persona', 'negocio', 'sucursal', 'soporte', 'admin'])
  })

  it('lo público es de todos: inicio, seguimiento, entrar y registro', () => {
    for (const ruta of ['/', '/r/trk_abc', '/seguimiento/trk_abc', '/entrar', '/registro', '/repartidor', '/no-existe']) {
      expect(quienEntra(ruta)).toEqual([...ROLES])
    }
  })

  it('reconoce el área por el primer tramo, con o sin query', () => {
    expect(areaDeRuta('/negocio?mes=2026-12')).toBe('negocio')
    expect(areaDeRuta('/soporte#tickets')).toBe('soporte')
    expect(areaDeRuta('/constructor')).toBeNull()
    expect(areaDeRuta('/toString')).toBeNull()
    expect(rolesDeArea('soporte')).toEqual(['soporte', 'admin'])
  })

  it('solo los seis roles del contrato son roles', () => {
    expect(ROLES).toEqual(['persona', 'negocio', 'sucursal', 'repartidor', 'soporte', 'admin'])
    expect(esRol('admin')).toBe(true)
    expect(esRol('jefe')).toBe(false)
    expect(esRol(undefined)).toBe(false)
  })
})

describe('a dónde cae cada rol', () => {
  it('cada rol aterriza en un área que sí es suya', () => {
    const inicios: Record<RolUsuario, string> = {
      persona: '/enviar',
      negocio: '/negocio',
      sucursal: '/negocio',
      repartidor: '/repartidor',
      soporte: '/soporte',
      admin: '/soporte',
    }
    for (const rol of ROLES) {
      expect(inicioDe(rol)).toBe(inicios[rol])
      expect(puedeEntrar(rol, inicioDe(rol))).toBe(true)
    }
  })

  it('después de entrar vuelve a donde iba si su rol puede, y si no, a su área', () => {
    expect(destinoTrasEntrar('negocio', '/negocio')).toBe('/negocio')
    expect(destinoTrasEntrar('persona', '/envios/abc?x=1')).toBe('/envios/abc?x=1')
    expect(destinoTrasEntrar('persona', '/soporte')).toBe('/enviar')
    expect(destinoTrasEntrar('soporte', '/enviar')).toBe('/soporte')
    expect(destinoTrasEntrar('admin', null)).toBe('/soporte')
  })

  it('no se deja llevar a otra web ni de vuelta a la entrada', () => {
    expect(rutaSegura('https://otro.sitio')).toBeNull()
    expect(rutaSegura('//otro.sitio')).toBeNull()
    expect(rutaSegura('/\\otro')).toBeNull()
    expect(rutaSegura('/enviar')).toBe('/enviar')
    expect(destinoTrasEntrar('persona', 'https://otro.sitio')).toBe('/enviar')
    expect(destinoTrasEntrar('persona', '/entrar?volver=/enviar')).toBe('/enviar')
    expect(destinoTrasEntrar('negocio', '/registro')).toBe('/negocio')
  })
})

describe('enlaces de arriba', () => {
  it('cada rol ve solo lo que puede usar', () => {
    const rutas = (rol: RolUsuario | null) => enlacesDe(rol).map((enlace) => enlace.to)
    expect(rutas(null)).toEqual([])
    expect(rutas('persona')).toEqual(['/enviar'])
    expect(rutas('negocio')).toEqual(['/enviar', '/negocio'])
    expect(rutas('sucursal')).toEqual(['/enviar', '/negocio'])
    expect(rutas('soporte')).toEqual(['/soporte'])
    expect(rutas('admin')).toEqual(['/soporte', '/admin', '/enviar'])
    expect(rutas('repartidor')).toEqual([])
  })

  it('nunca ofrece un enlace a donde el rol no puede entrar', () => {
    for (const rol of ROLES) for (const enlace of enlacesDe(rol)) expect(puedeEntrar(rol, enlace.to)).toBe(true)
  })

  it('arma la lista de roles para el aviso de sin permiso', () => {
    expect(listaDeRoles(['negocio', 'sucursal'])).toBe('negocio y sucursal')
    expect(listaDeRoles(['persona', 'negocio', 'sucursal', 'admin'])).toBe('persona, negocio, sucursal y admin')
    expect(listaDeRoles(['admin'])).toBe('admin')
  })
})

