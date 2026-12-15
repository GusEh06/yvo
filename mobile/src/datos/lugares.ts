import geo from '../../../docs/mocks/geo-ejemplos.json';

import type { Direccion } from './tipos';

export const lugares = (geo as { datos: { direccion: Direccion }[] }).datos.map((item) => item.direccion);
