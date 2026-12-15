export type Punto = { lat: number; lng: number };

export function distanciaMetros(a: Punto, b: Punto) {
  const radio = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * radio * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Grados desde el norte, en el sentido del reloj. */
export function rumboGrados(a: Punto, b: Punto) {
  const y = Math.sin(((b.lng - a.lng) * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180);
  const x =
    Math.cos((a.lat * Math.PI) / 180) * Math.sin((b.lat * Math.PI) / 180) -
    Math.sin((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.cos(((b.lng - a.lng) * Math.PI) / 180);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

export function indiceCercano(ruta: Punto[], punto: Punto) {
  let mejor = 0;
  let menor = Number.POSITIVE_INFINITY;
  ruta.forEach((candidato, indice) => {
    const distancia = distanciaMetros(candidato, punto);
    if (distancia < menor) {
      menor = distancia;
      mejor = indice;
    }
  });
  return mejor;
}

export function metrosDesde(ruta: Punto[], desde: number) {
  let total = 0;
  for (let i = Math.max(0, desde); i < ruta.length - 1; i++) {
    total += distanciaMetros(ruta[i], ruta[i + 1]);
  }
  return total;
}

export function formatoDistancia(metros: number) {
  if (metros < 80) return 'Ya está por llegar';
  if (metros < 1000) return `Faltan ${Math.round(metros / 10) * 10} m`;
  return `Faltan ${(metros / 1000).toFixed(1).replace('.', ',')} km`;
}

export function proyectar(lat: number, lng: number, zoom: number) {
  const seno = Math.sin((lat * Math.PI) / 180);
  const escala = 256 * 2 ** zoom;
  return {
    x: ((lng + 180) / 360) * escala,
    y: (0.5 - Math.log((1 + seno) / (1 - seno)) / (4 * Math.PI)) * escala,
  };
}

export function zoomPara(puntos: Punto[], ancho: number, alto: number) {
  if (puntos.length === 0) return 13;
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  for (const punto of puntos) {
    minLat = Math.min(minLat, punto.lat);
    maxLat = Math.max(maxLat, punto.lat);
    minLng = Math.min(minLng, punto.lng);
    maxLng = Math.max(maxLng, punto.lng);
  }
  for (let zoom = 16; zoom >= 11; zoom--) {
    const noroeste = proyectar(maxLat, minLng, zoom);
    const sureste = proyectar(minLat, maxLng, zoom);
    if (Math.abs(sureste.x - noroeste.x) < ancho - 64 && Math.abs(sureste.y - noroeste.y) < alto - 64) {
      return zoom;
    }
  }
  return 11;
}
