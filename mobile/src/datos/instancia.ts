import type { ClienteYvo } from './contrato';
import { almacenSeguro } from './almacen';
import { crearHttp } from './http';
import { crearMock } from './mock';

/**
 * EXPO_PUBLIC_USE_MOCKS=true (o ausente) usa fixtures locales.
 * false usa el API en EXPO_PUBLIC_API_URL.
 */
export function usarMocks(): boolean {
  const valor = process.env.EXPO_PUBLIC_USE_MOCKS?.trim().toLowerCase();
  if (!valor) return true;
  return valor !== 'false' && valor !== '0' && valor !== 'no';
}

/** Con mocks lee docs/mocks. Sin ellos llama a EXPO_PUBLIC_API_URL y guarda la sesión en el almacén seguro. */
export function crearCliente(conMocks = usarMocks()): ClienteYvo {
  if (conMocks) return crearMock();
  return crearHttp(urlDelApi(), { almacen: almacenSeguro() });
}

export function urlDelApi(): string {
  return (process.env.EXPO_PUBLIC_API_URL?.trim() || 'http://localhost:3000').replace(/\/$/, '');
}

export const cliente = crearCliente();
