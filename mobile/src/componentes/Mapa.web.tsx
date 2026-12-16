import { RECORRIDO_COLOR, RUTA_COLOR, RUTA_GROSOR } from '@/mapa/estilo';
import { colores } from '@/tema/tokens';
import { proyectar, type Punto } from '@/mapa/geometria';

import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

export type PropsMapa = {
  centro: Punto;
  zoom?: number;
  ruta?: Punto[];
  recorrido?: Punto[];
  marcador?: Punto & { rumbo?: number };
  origen?: Punto;
  destino?: Punto;
};

export function Mapa({ centro, zoom = 15, ruta, recorrido, marcador, origen, destino }: PropsMapa) {
  const [caja, setCaja] = useState({ ancho: 0, alto: 0 });
  const listo = caja.ancho > 0 && caja.alto > 0;
  const mundo = proyectar(centro.lat, centro.lng, zoom);
  const origenPixel = listo
    ? {
        x: mundo.x - caja.ancho / 2,
        y: mundo.y - caja.alto / 2,
      }
    : { x: 0, y: 0 };

  const tiles = listo ? teselas(zoom, origenPixel, caja.ancho, caja.alto) : [];

  function pixel(punto: Punto) {
    const proyectado = proyectar(punto.lat, punto.lng, zoom);
    return {
      x: proyectado.x - origenPixel.x,
      y: proyectado.y - origenPixel.y,
    };
  }

  return (
    <View
      style={estilos.lienzo}
      onLayout={(evento) => {
        const { width, height } = evento.nativeEvent.layout;
        setCaja({ ancho: width, alto: height });
      }}
    >
      {tiles.map((tile) => (
        <Image
          key={`${tile.x}-${tile.y}`}
          source={{ uri: `https://tile.openstreetmap.org/${zoom}/${tile.x}/${tile.y}.png` }}
          style={{ position: 'absolute', left: tile.left, top: tile.top, width: 256, height: 256 }}
        />
      ))}
      {listo ? (
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          {ruta && ruta.length > 1 ? (
            <Polyline points={ruta.map((punto) => pixel(punto)).map((p) => `${p.x},${p.y}`).join(' ')} stroke={RUTA_COLOR} strokeWidth={RUTA_GROSOR} strokeLinecap="round" fill="none" />
          ) : null}
          {recorrido && recorrido.length > 1 ? (
            <Polyline points={recorrido.map((punto) => pixel(punto)).map((p) => `${p.x},${p.y}`).join(' ')} stroke={RECORRIDO_COLOR} strokeWidth={RUTA_GROSOR} strokeLinecap="round" fill="none" />
          ) : null}
        </Svg>
      ) : null}
      {origen && listo ? <MarcaMapa punto={pixel(origen)} color={colores.berenjena} /> : null}
      {destino && listo ? <MarcaMapa punto={pixel(destino)} color={colores.magenta} /> : null}
      {marcador && listo ? (
        <View
          style={[
            estilos.vehiculo,
            {
              left: pixel(marcador).x - 11,
              top: pixel(marcador).y - 11,
              transform: [{ rotate: `${marcador.rumbo ?? 0}deg` }],
            },
          ]}
        />
      ) : null}
      <Text style={estilos.credito}>© OpenStreetMap</Text>
    </View>
  );
}

function MarcaMapa({ punto, color }: { punto: { x: number; y: number }; color: string }) {
  return <View style={[estilos.parada, { left: punto.x - 7, top: punto.y - 7, backgroundColor: color }]} />;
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
  lienzo: {
    flex: 1,
    backgroundColor: '#E7E2E4',
    overflow: 'hidden',
  },
  vehiculo: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colores.magenta,
    borderWidth: 3,
    borderColor: colores.blanco,
  },
  parada: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colores.blanco,
  },
  credito: {
    position: 'absolute',
    left: 10,
    bottom: 8,
    color: colores.tintaSuave,
    fontSize: 11,
    lineHeight: 14,
  },
});
