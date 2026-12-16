import { AvatarRepartidor } from '@/componentes/AvatarRepartidor';
import { estadoAvatar, type EstadoAvatar } from '@/mapa/avatar';
import { COLOR_CASA, COLOR_ORIGEN, COLOR_TIERRA, encuadre, PATRON_PUNTEADO, RUTA_COLOR, RUTA_GROSOR } from '@/mapa/estilo';
import { proyectar, type Punto } from '@/mapa/geometria';
import { useGiro, useMenosMovimiento, useMovimiento } from '@/mapa/movimiento';
import { partirRutaEn } from '@/mapa/ruta';
import { colores } from '@/tema/tokens';

import { useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Polyline } from 'react-native-svg';

export type PropsMapa = {
  centro: Punto;
  zoom?: number;
  ruta?: Punto[];
  marcador?: Punto & { rumbo?: number };
  origen?: Punto;
  destino?: Punto;
  interactivo?: boolean;
  estado?: EstadoAvatar;
  seguir?: boolean;
};

const AVATAR = 52;

/** Mapa de respaldo (web, sin Google): teselas abiertas con un velo rubor, la ruta y el avatar. */
export function Mapa({ centro, zoom = 15, ruta, marcador, origen, destino, estado, seguir = true }: PropsMapa) {
  const [caja, setCaja] = useState({ ancho: 0, alto: 0 });
  const menos = useMenosMovimiento();
  const movido = useMovimiento(marcador ?? null, menos);
  const giro = useGiro(marcador?.rumbo);
  const listo = caja.ancho > 0 && caja.alto > 0;
  const partes = useMemo(() => (ruta && ruta.length > 1 ? partirRutaEn(ruta, movido) : null), [ruta, movido]);

  // La cámara sigue al repartidor; sin él, o sin seguir, encuadra la ruta al tamaño real del mapa.
  let vista = { centro, zoom };
  if (movido && seguir) vista = { centro: movido, zoom };
  else if (ruta && ruta.length > 1 && listo) vista = encuadre(ruta, caja.ancho, caja.alto);

  const mundo = proyectar(vista.centro.lat, vista.centro.lng, vista.zoom);
  const esquina = listo ? { x: mundo.x - caja.ancho / 2, y: mundo.y - caja.alto / 2 } : { x: 0, y: 0 };
  const tiles = listo ? teselas(vista.zoom, esquina, caja.ancho, caja.alto) : [];

  function pixel(punto: Punto) {
    const p = proyectar(punto.lat, punto.lng, vista.zoom);
    return { x: p.x - esquina.x, y: p.y - esquina.y };
  }
  const linea = (puntos: Punto[]) =>
    puntos
      .map(pixel)
      .map((p) => `${p.x},${p.y}`)
      .join(' ');

  return (
    <View style={estilos.lienzo} onLayout={(evento) => setCaja({ ancho: evento.nativeEvent.layout.width, alto: evento.nativeEvent.layout.height })}>
      {tiles.map((tile) => (
        <Image
          key={`${tile.x}-${tile.y}`}
          source={{ uri: `https://tile.openstreetmap.org/${vista.zoom}/${tile.x}/${tile.y}.png` }}
          style={{ position: 'absolute', left: tile.left, top: tile.top, width: 256, height: 256 }}
        />
      ))}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.velo]} />
      {listo ? (
        <Svg width={caja.ancho} height={caja.alto} style={StyleSheet.absoluteFill} pointerEvents="none">
          {partes && partes.pendiente.length > 1 ? (
            <Polyline points={linea(partes.pendiente)} stroke={RUTA_COLOR} strokeWidth={RUTA_GROSOR} strokeDasharray={PATRON_PUNTEADO.join(' ')} strokeLinecap="round" fill="none" />
          ) : null}
          {partes && partes.recorrido.length > 1 ? (
            <Polyline points={linea(partes.recorrido)} stroke={RUTA_COLOR} strokeWidth={RUTA_GROSOR} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          ) : null}
          {origen ? <Circle cx={pixel(origen).x} cy={pixel(origen).y} r={8} fill={COLOR_ORIGEN} stroke={COLOR_TIERRA} strokeWidth={3} /> : null}
          {destino ? (
            <Path
              d={casa(pixel(destino))}
              fill={COLOR_CASA}
              stroke={COLOR_TIERRA}
              strokeWidth={3}
              strokeLinejoin="round"
            />
          ) : null}
        </Svg>
      ) : null}
      {movido && listo ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: pixel(movido).x - (AVATAR * 1.6) / 2, top: pixel(movido).y - (AVATAR * 1.6) / 2 }}>
          <AvatarRepartidor estado={estado ?? estadoAvatar('en_camino')} giro={giro} tamano={AVATAR} quieto={menos} />
        </View>
      ) : null}
      <Text style={estilos.credito}>© OpenStreetMap</Text>
    </View>
  );
}

/** La casita del destino (30 px), con la base en el punto. */
function casa(p: { x: number; y: number }) {
  const x = p.x - 15;
  const y = p.y - 27;
  return `M${x + 3} ${y + 15} L${x + 15} ${y + 3} L${x + 27} ${y + 15} V${y + 27} H${x + 3}Z`;
}

function teselas(zoom: number, origen: { x: number; y: number }, ancho: number, alto: number) {
  const x0 = Math.floor(origen.x / 256);
  const y0 = Math.floor(origen.y / 256);
  const x1 = Math.floor((origen.x + ancho) / 256);
  const y1 = Math.floor((origen.y + alto) / 256);
  const maximo = 2 ** zoom;
  const lista: { x: number; y: number; left: number; top: number }[] = [];
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      if (y < 0 || y >= maximo) continue;
      const envuelto = ((x % maximo) + maximo) % maximo;
      lista.push({ x: envuelto, y, left: x * 256 - origen.x, top: y * 256 - origen.y });
    }
  }
  return lista;
}

const estilos = StyleSheet.create({
  lienzo: { flex: 1, backgroundColor: COLOR_TIERRA, overflow: 'hidden' },
  // Velo rubor sobre las teselas abiertas, para acercarlas a la base del estilo de marca.
  velo: { backgroundColor: 'rgba(251, 230, 238, 0.45)' },
  credito: { position: 'absolute', left: 10, bottom: 8, color: colores.tintaSuave, fontSize: 11, lineHeight: 14 },
});
