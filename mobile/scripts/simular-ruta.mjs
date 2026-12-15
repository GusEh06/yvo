import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const crudo = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../docs/mocks/ruta-simulador-panama.json'), 'utf8'),
);
const ruta = {
  envioId: 'f6000001-0000-4000-8000-000000000001',
  puntos: (crudo.datos?.puntos ?? crudo.puntos).map((punto) => ({ lat: punto.lat, lng: punto.lng })),
};

const args = new Map();
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const token = argv[i];
  if (!token.startsWith('--')) continue;
  const valor = argv[i + 1];
  if (valor && !valor.startsWith('--')) {
    args.set(token.slice(2), valor);
    i += 1;
  } else {
    args.set(token.slice(2), 'true');
  }
}

const intervalo = Number(args.get('intervalo') ?? 400);
const salto = Math.max(1, Number(args.get('salto') ?? 1));
const tope = Number(args.get('pasos') ?? 0);
const envioId = String(args.get('envio') ?? ruta.envioId);
const url = args.get('url') || process.env.YVO_POSICION_URL || '';

function rumbo(a, b) {
  const y = Math.sin(((b.lng - a.lng) * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180);
  const x =
    Math.cos((a.lat * Math.PI) / 180) * Math.sin((b.lat * Math.PI) / 180) -
    Math.sin((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.cos(((b.lng - a.lng) * Math.PI) / 180);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

function esperar(ms) {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolver) => setTimeout(resolver, ms));
}

let emitidos = 0;
let anterior = null;

for (let i = 0; i < ruta.puntos.length; i += salto) {
  const punto = ruta.puntos[i];
  const siguiente = ruta.puntos[Math.min(i + salto, ruta.puntos.length - 1)];
  const posicion = {
    envioId,
    lat: punto.lat,
    lng: punto.lng,
    rumbo: rumbo(punto, siguiente),
    velocidad: salto > 1 ? 24 : 9,
    ts: Date.now(),
  };
  console.log(JSON.stringify(posicion));
  if (url) {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(posicion),
    });
  }
  emitidos += 1;
  anterior = punto;
  if (tope > 0 && emitidos >= tope) break;
  await esperar(intervalo);
}

if (emitidos < 2 || !anterior) {
  console.error('El simulador no avanzó.');
  process.exit(1);
}
