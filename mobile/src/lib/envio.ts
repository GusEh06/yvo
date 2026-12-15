import type { Direccion, EstadoEnvio, NuevoEnvio } from '@/datos';

export function fraseEstado(estado: EstadoEnvio): string {
  switch (estado) {
    case 'borrador':
      return 'Todavía es un borrador';
    case 'cotizado':
      return 'La tarifa ya quedó fija';
    case 'confirmado':
      return 'Estamos buscando un repartidor';
    case 'asignado':
      return 'Por aceptar';
    case 'aceptado':
      return 'Lista para recoger';
    case 'recogido':
      return 'Recogido, falta salir';
    case 'en_camino':
      return 'En camino';
    case 'incidencia':
      return 'Hay un problema con este envío';
    case 'entregado':
      return 'Entregado';
    case 'cancelado':
      return 'Cancelado';
  }
}

export function esPendiente(estado: EstadoEnvio) {
  return estado !== 'entregado' && estado !== 'cancelado';
}

export function fraseLugar(lugar: Direccion) {
  return lugar.direccion.includes(lugar.barrio) ? lugar.direccion : `${lugar.barrio} · ${lugar.direccion}`;
}

export function validarAlta(entrada: { nombre: string; celular: string; direccion: string }):
  | { ok: true; envio: NuevoEnvio }
  | { ok: false; mensaje: string } {
  const nombre = entrada.nombre.trim();
  const celular = entrada.celular.trim();
  const direccion = entrada.direccion.trim();
  if (!nombre || !direccion || celular.replace(/\D/g, '').length < 8) {
    return { ok: false, mensaje: 'Escribe quién recibe, el celular y la dirección.' };
  }
  return {
    ok: true,
    envio: {
      destinatario_nombre: nombre,
      destinatario_telefono: celular,
      contenido: 'Paquete',
      notas: direccion,
    },
  };
}
