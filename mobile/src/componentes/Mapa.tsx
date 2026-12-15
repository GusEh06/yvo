import { claveMapas, idMapa } from '@/mapa/config';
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
};

function aCoord(punto: Punto) {
  return { latitude: punto.lat, longitude: punto.lng };
}

function delta(zoom: number) {
  return 360 / 2 ** zoom;
}

export function Mapa({ centro, zoom = 15, ruta, recorrido, marcador, origen, destino }: PropsMapa) {
  const clave = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY?.trim() || claveMapas() : process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY?.trim() || claveMapas();
  const enExpoGo = Constants.executionEnvironment === 'storeClient';
  const usarGoogle = Boolean(clave) && !enExpoGo;
  const mapId = idMapa();
  const region = {
    latitude: centro.lat,
    longitude: centro.lng,
    latitudeDelta: delta(zoom),
    longitudeDelta: delta(zoom),
  };

  return (
    <MapView
      style={estilos.mapa}
      provider={usarGoogle ? PROVIDER_GOOGLE : undefined}
      googleMapId={usarGoogle && mapId ? mapId : undefined}
      region={region}
      showsCompass={false}
      toolbarEnabled={false}
      rotateEnabled={false}
      pitchEnabled={false}
    >
      {ruta && ruta.length > 1 ? (
        <Polyline coordinates={ruta.map(aCoord)} strokeColor="rgba(42, 18, 48, 0.35)" strokeWidth={4} />
      ) : null}
      {recorrido && recorrido.length > 1 ? (
        <Polyline coordinates={recorrido.map(aCoord)} strokeColor={colores.magenta} strokeWidth={4} />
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
