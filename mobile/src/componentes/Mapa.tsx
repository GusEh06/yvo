import { idMapa, usarGoogle } from '@/mapa/config';
import { encuadre, RECORRIDO_COLOR, RUTA_COLOR, RUTA_GROSOR } from '@/mapa/estilo';
import type { Punto } from '@/mapa/geometria';
import { colores } from '@/tema/tokens';

import Constants from 'expo-constants';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';

export type PropsMapa = {
  centro: Punto;
  zoom?: number;
  ruta?: Punto[];
  recorrido?: Punto[];
  marcador?: Punto & { rumbo?: number };
  origen?: Punto;
  destino?: Punto;
  /** false para un mapa de vista previa dentro de una pantalla que se desplaza. */
  interactivo?: boolean;
};

function aCoord(punto: Punto) {
  return { latitude: punto.lat, longitude: punto.lng };
}

function delta(zoom: number) {
  return 360 / 2 ** zoom;
}

/**
 * Google Maps (PROVIDER_GOOGLE, con Map ID si hay) cuando existe la clave de la plataforma.
 * Sin clave, o en Expo Go, queda el mapa del sistema: la app nunca se bloquea por la clave.
 */
export function Mapa({ centro, zoom = 15, ruta, recorrido, marcador, origen, destino, interactivo = true }: PropsMapa) {
  const enExpoGo = Constants.executionEnvironment === 'storeClient';
  const google = usarGoogle(Platform.OS, enExpoGo);
  const mapId = idMapa();
  // Sin posición del repartidor se encuadra la ruta completa.
  const vista = !marcador && ruta && ruta.length > 1 ? encuadre(ruta) : { centro, zoom };
  const region = {
    latitude: vista.centro.lat,
    longitude: vista.centro.lng,
    latitudeDelta: delta(vista.zoom),
    longitudeDelta: delta(vista.zoom),
  };

  return (
    <MapView
      style={estilos.mapa}
      provider={google ? PROVIDER_GOOGLE : undefined}
      googleMapId={google && mapId ? mapId : undefined}
      region={region}
      showsCompass={false}
      toolbarEnabled={false}
      rotateEnabled={false}
      pitchEnabled={false}
      scrollEnabled={interactivo}
      zoomEnabled={interactivo}
    >
      {ruta && ruta.length > 1 ? (
        <Polyline coordinates={ruta.map(aCoord)} strokeColor={RUTA_COLOR} strokeWidth={RUTA_GROSOR} lineCap="round" lineJoin="round" />
      ) : null}
      {recorrido && recorrido.length > 1 ? (
        <Polyline coordinates={recorrido.map(aCoord)} strokeColor={RECORRIDO_COLOR} strokeWidth={RUTA_GROSOR} lineCap="round" lineJoin="round" />
      ) : null}
      {origen ? <Marker coordinate={aCoord(origen)} pinColor={colores.berenjena} /> : null}
      {destino ? <Marker coordinate={aCoord(destino)} pinColor={colores.magenta} /> : null}
      {marcador ? (
        <Marker coordinate={aCoord(marcador)} anchor={{ x: 0.5, y: 0.5 }} flat rotation={marcador.rumbo ?? 0}>
          <View style={estilos.vehiculo} />
        </Marker>
      ) : null}
    </MapView>
  );
}

const estilos = StyleSheet.create({
  mapa: { flex: 1 },
  vehiculo: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colores.magenta,
    borderWidth: 3,
    borderColor: colores.blanco,
  },
});
