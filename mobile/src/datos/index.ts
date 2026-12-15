import type { ClienteYvo } from './contrato';
import { crearHttp } from './http';
import { crearMock } from './mock';

/**
 * EXPO_PUBLIC_USE_MOCKS=true (o ausente) usa fixtures locales.
 * false usa el API en EXPO_PUBLIC_API_URL. Mismo contrato que docs/api-keys-setup.md.
 */
export function usarMocks(): boolean {
  const valor = process.env.EXPO_PUBLIC_USE_MOCKS?.trim().toLowerCase();
  if (!valor) return true;
  return valor !== 'false' && valor !== '0' && valor !== 'no';
}

function crearCliente(): ClienteYvo {
  if (usarMocks()) return crearMock();
  const base = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  return crearHttp(base);
}

export const cliente = crearCliente();

export { accionSiguiente, PREFIJO_API } from './maquina';
export type { AccionEnvio } from './maquina';
export type { ClienteYvo } from './contrato';
export { enviosDeMocks } from './fixtures';
export { ErrorYvo } from './tipos';
export type {
  Direccion,
  Envio,
  EstadoCarga,
  EstadoEnvio,
  FaseMapa,
  NuevoEnvio,
  RastreoPublico,
  ResultadoUbicacion,
  Rol,
  Seguimiento,
  Sesion,
  Ubicacion,
  Usuario,
} from './tipos';
