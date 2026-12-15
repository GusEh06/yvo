import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const crudo = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../docs/mocks/ruta-simulador-panama.json'), 'utf8'),
);
const ruta = {
  puntos: (crudo.datos?.puntos ?? crudo.puntos).map((punto) => ({ lat: punto.lat, lng: punto.lng })),
};

function metros(a, b) {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

if (!Array.isArray(ruta.puntos) || ruta.puntos.length < 30) {
  console.error('La ruta no tiene suficientes puntos.');
  process.exit(1);
}

const inicio = ruta.puntos[0];
const fin = ruta.puntos.at(-1);
const medio = ruta.puntos[Math.floor(ruta.puntos.length / 2)];
if (inicio.lat === fin.lat && inicio.lng === fin.lng) {
  console.error('El marcador no se mueve: inicio y fin coinciden.');
  process.exit(1);
}
if (metros(inicio, medio) < 500) {
  console.error('El marcador casi no avanza a la mitad de la ruta.');
  process.exit(1);
}

let salto = 0;
for (let i = 1; i < ruta.puntos.length; i++) {
  const punto = ruta.puntos[i];
  if (punto.lat < 8.94 || punto.lat > 9.04 || punto.lng < -79.55 || punto.lng > -79.45) {
    console.error('Punto fuera de Ciudad de Panamá', punto);
    process.exit(1);
  }
  salto = Math.max(salto, metros(ruta.puntos[i - 1], punto));
}

if (salto > 800) {
  console.error(`Hay un salto de ${salto.toFixed(0)} m, la ruta no sigue la calle.`);
  process.exit(1);
}

if (metros(inicio, { lat: 8.9824, lng: -79.5196 }) > 400) {
  console.error('El inicio no está en Obarrio.');
  process.exit(1);
}
if (metros(fin, { lat: 8.9521, lng: -79.5347 }) > 500) {
  console.error('El final no está en el Casco Antiguo.');
  process.exit(1);
}

console.log(`puntos ${ruta.puntos.length}`);
console.log(`inicio ${inicio.lat},${inicio.lng}`);
console.log(`mitad ${medio.lat},${medio.lng}`);
console.log(`fin ${fin.lat},${fin.lng}`);
console.log(`salto máximo ${salto.toFixed(0)} m`);
console.log('se movió: sí');
