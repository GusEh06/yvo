/**
 * Espejo de backend/app/services/tariff, versión 1.
 * El anillo sale de la recta: 3.50 / 4.50 / 6.00 / 8.00.
 * El tamaño multiplica (sobre 1, pequeño 1.2, mediano 1.5, grande 2).
 * El seguro es 1.5 % del valor, entre 0.50 y 15.00.
 * El total se redondea a B/. 0.25. Un par nuevo estima la ruta como
 * recta × 1.3 y no cobra recargo. Obarrio → Casco usa los 6.076 km publicados.
 */

export type TamanoPaquete = 'sobre' | 'pequeno' | 'mediano' | 'grande';

const FACTOR: Record<TamanoPaquete, number> = {
  sobre: 1,
  pequeno: 1.2,
  mediano: 1.5,
  grande: 2,
};

/** desde/hasta en milésimas de km. El primero incluye el 0. */
const ANILLOS = [
  { desde: 0, hasta: 3000, monto: 3.5, inclusivo: true },
  { desde: 3000, hasta: 6000, monto: 4.5, inclusivo: false },
  { desde: 6000, hasta: 10000, monto: 6, inclusivo: false },
  { desde: 10000, hasta: 15000, monto: 8, inclusivo: false },
];

export function redondear(valor: number, decimales: number): number {
  const factor = 10 ** decimales;
  return Math.round(valor * factor) / factor;
}

/** Half-up al múltiplo de 0.25. Coincide con Math.round(monto / 0.25) * 0.25. */
export function redondearCuarto(monto: number): number {
  return Math.round(monto / 0.25) * 0.25;
}

export function anilloPorRecta(km: number): number | null {
  const mil = Math.round(km * 1000);
  if (mil < 0 || mil > 15000) return null;
  for (const anillo of ANILLOS) {
    if (anillo.inclusivo ? mil < anillo.desde : mil <= anillo.desde) continue;
    if (mil <= anillo.hasta) return anillo.monto;
  }
  return null;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const lat1 = a.lat * rad;
  const lat2 = b.lat * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function mismo(punto: { lat: number; lng: number }, lat: number, lng: number) {
  return Math.abs(punto.lat - lat) < 0.0001 && Math.abs(punto.lng - lng) < 0.0001;
}

export function kilometros(origen: { lat: number; lng: number }, destino: { lat: number; lng: number }) {
  if (mismo(origen, 8.9824, -79.5196) && mismo(destino, 8.9521, -79.5347)) {
    return { recta: 3.892, ruta: 6.076 };
  }
  if (mismo(origen, 8.9925, -79.5078) && mismo(destino, 8.9824, -79.5196)) {
    return { recta: 1.509, ruta: 1.82 };
  }
  const recta = redondear(haversineKm(origen, destino), 3);
  return { recta, ruta: redondear(recta * 1.3, 3) };
}

export type Desglose = {
  kmRecta: string;
  kmRuta: string;
  montoAnillo: string;
  montoTotal: string;
  fuera: boolean;
};

function dinero(monto: number): string {
  return redondearCuarto(monto).toFixed(2);
}

export function cotizarMonto(entrada: {
  origen: { lat: number; lng: number };
  destino: { lat: number; lng: number };
  tamano: TamanoPaquete;
  valorDeclarado: number;
  quiereSeguro: boolean;
}): Desglose {
  const { recta, ruta } = kilometros(entrada.origen, entrada.destino);
  const anillo = anilloPorRecta(recta);
  if (anillo == null) {
    return {
      kmRecta: recta.toFixed(3),
      kmRuta: ruta.toFixed(3),
      montoAnillo: '0.00',
      montoTotal: '0.00',
      fuera: true,
    };
  }
  const base = Math.max(recta, 0.4);
  const umbral = redondear(base * 1.4, 3);
  const exceso = redondear(Math.max(0, ruta - umbral), 3);
  const recargo = redondear(0.35 * exceso, 4);
  const tamano = redondear((anillo + recargo) * FACTOR[entrada.tamano], 4);
  let seguro = 0;
  if (entrada.quiereSeguro) {
    const prima = redondear(entrada.valorDeclarado * 0.015, 2);
    seguro = redondear(Math.min(15, Math.max(0.5, prima)), 2);
  }
  const crudo = redondear(tamano + seguro, 4);
  return {
    kmRecta: recta.toFixed(3),
    kmRuta: ruta.toFixed(3),
    montoAnillo: anillo.toFixed(2),
    montoTotal: dinero(crudo),
    fuera: false,
  };
}
