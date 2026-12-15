import lista from '../../../docs/mocks/envios-lista.json';
import login from '../../../docs/mocks/auth-login.json';
import rastreo from '../../../docs/mocks/rastreo-publico.json';

import type { Envio, RastreoPublico, Usuario } from './tipos';

export const enviosDeMocks = (lista as { datos: Envio[] }).datos;
export const loginAna = (login as { datos: { usuario: Usuario } }).datos.usuario;
export const rastreoDeMocks = (rastreo as { datos: RastreoPublico }).datos;

/** El GET nunca trae el PIN. Estos valores solo viven en el mock, para la entrega de la demo. */
export const pinesDeMocks: Record<string, string> = {
  'f6000001-0000-4000-8000-000000000001': '4821',
  'f6000003-0000-4000-8000-000000000003': '9033',
};
