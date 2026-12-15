import { TARIFA_FIJA } from '@/tema/tokens';

import type { Envio, Lugar, Repartidor } from './tipos';

/** Puntos tomados de OpenStreetMap (Nominatim), diciembre 2026. */
export const catalogoLugares: Lugar[] = [
  {
    id: 'obarrio',
    barrio: 'Obarrio',
    direccion: 'Vía España, Plaza Obarrio',
    referencia: 'Planta baja, entrada por Avenida Central España',
    lat: 8.9924706,
    lng: -79.5204967,
  },
  {
    id: 'cangrejo',
    barrio: 'El Cangrejo',
    direccion: 'Estación Vía Argentina',
    referencia: 'Salida hacia Avenida Central España',
    lat: 8.988818,
    lng: -79.522615,
  },
  {
    id: 'calle50',
    barrio: 'Obarrio',
    direccion: 'Calle 50, Avenida Nicanor de Obarrio',
    referencia: 'Acera del edificio de oficinas, frente al semáforo',
    lat: 8.9804811,
    lng: -79.5231168,
  },
  {
    id: 'pacifica',
    barrio: 'Punta Pacífica',
    direccion: 'Punta Pacífica',
    referencia: 'Lobby, frente a la bahía',
    lat: 8.9764382,
    lng: -79.5079439,
  },
  {
    id: 'costa',
    barrio: 'Costa del Este',
    direccion: 'Town Center, Costa del Este',
    referencia: 'Local 12, primer nivel, al lado de la fuente',
    lat: 9.0142675,
    lng: -79.4648223,
  },
];

export const lugar = (id: string): Lugar => {
  const encontrado = catalogoLugares.find((item) => item.id === id);
  if (!encontrado) {
    throw new Error(`Lugar desconocido: ${id}`);
  }
  return encontrado;
};

export const repartidores: Repartidor[] = [
  {
    id: 'rep_luis',
    nombre: 'Luis González',
    telefono: '50762341180',
    vehiculo: 'Honda Wave',
    placa: '8B-291',
  },
];

export const enviosIniciales: Envio[] = [
  {
    id: 'env_ana',
    codigo: 'YVO-1048',
    pin: '4821',
    estado: 'asignado',
    descripcion: 'Sobre con documentos',
    tarifa: TARIFA_FIJA,
    ventana: 'Hoy, antes de las 4:00 p.m.',
    remitente: {
      id: 'per_andrea',
      nombre: 'Andrea Vargas',
      telefono: '50766712044',
      rol: 'persona',
    },
    destinatario: {
      id: 'des_ana',
      nombre: 'Ana Morales',
      telefono: '50763452210',
      rol: 'destinatario',
    },
    recogida: lugar('obarrio'),
    entrega: lugar('costa'),
    repartidorId: 'rep_luis',
    creadoEn: '2026-12-16T09:10:00-05:00',
  },
  {
    id: 'env_carlos',
    codigo: 'YVO-1051',
    pin: '9033',
    estado: 'aceptado',
    descripcion: 'Caja de pastel',
    tarifa: TARIFA_FIJA,
    ventana: 'Hoy, de 3:00 a 5:00 p.m.',
    remitente: {
      id: 'neg_chela',
      nombre: 'Chela Mendoza',
      telefono: '50761204488',
      rol: 'negocio',
      local: 'Panadería Donde Chela',
    },
    destinatario: {
      id: 'des_carlos',
      nombre: 'Carlos Pérez',
      telefono: '50769883312',
      rol: 'destinatario',
    },
    recogida: lugar('cangrejo'),
    entrega: lugar('pacifica'),
    repartidorId: 'rep_luis',
    creadoEn: '2026-12-16T10:05:00-05:00',
  },
];

export const usuarios = {
  repartidor: {
    rol: 'repartidor' as const,
    usuarioId: 'rep_luis',
    nombre: 'Luis González',
    detalle: 'Honda Wave · 8B-291',
  },
  persona: {
    rol: 'persona' as const,
    usuarioId: 'per_andrea',
    nombre: 'Andrea Vargas',
    detalle: 'Envíos personales',
  },
  negocio: {
    rol: 'negocio' as const,
    usuarioId: 'neg_chela',
    nombre: 'Panadería Donde Chela',
    detalle: 'Chela Mendoza',
  },
};
