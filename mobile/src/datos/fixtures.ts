import lista from '../../../docs/mocks/envios-lista.json';
import login from '../../../docs/mocks/auth-login.json';
import rastreo from '../../../docs/mocks/rastreo-publico.json';

import type { Envio, RastreoPublico, Usuario } from './tipos';

/**
 * Reparto de la demo (specs/api.md, «Reparto de la demo»): Ricardo Vega lleva YVO-4K7M, el envío
 * en camino con PIN 4821. José Mendoza es el repartidor simulado y queda libre.
 */
export const ID_JOSE = 'a1000004-0000-4000-8000-000000000004';
export const ID_RICARDO = 'a1000008-0000-4000-8000-000000000008';

export const enviosDeMocks = (lista as { datos: Envio[] }).datos;
export const loginAna = (login as { datos: { usuario: Usuario } }).datos.usuario;
export const rastreoDeMocks = (rastreo as { datos: RastreoPublico }).datos;

/** El GET nunca trae el PIN. Estos valores solo viven en el mock, para la entrega de la demo. */
export const pinesDeMocks: Record<string, string> = {
  'f6000001-0000-4000-8000-000000000001': '4821',
  'f6000003-0000-4000-8000-000000000003': '9033',
};
