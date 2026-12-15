import { crearMock } from './mock';

export const cliente = crearMock();

export type { ClienteYvo } from './contrato';
export { catalogoLugares, repartidores } from './fixtures';
export { ErrorYvo } from './tipos';
export type {
  Contacto,
  Envio,
  EstadoCarga,
  EstadoEnvio,
  Lugar,
  NuevoEnvio,
  Posicion,
  Repartidor,
  Rol,
  Seguimiento,
  Sesion,
} from './tipos';
