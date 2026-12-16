import { AvatarRepartidor } from '@/componentes/AvatarRepartidor';
import { estadoAvatar, type EstadoAvatar } from '@/mapa/avatar';
import { idMapa, usarGoogle } from '@/mapa/config';
import { COLOR_CASA, COLOR_ORIGEN, COLOR_TIERRA, paddingPara, PATRON_PUNTEADO, RUTA_COLOR, RUTA_GROSOR } from '@/mapa/estilo';
import { ESTILO_MARCA } from '@/mapa/estiloMarca';
import type { Punto } from '@/mapa/geometria';
import { useGiro, useMenosMovimiento, useMovimiento } from '@/mapa/movimiento';
import { partirRutaEn } from '@/mapa/ruta';

import Constants from 'expo-constants';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import Svg, { Path } from 'react-native-svg';

export type PropsMapa = {
  centro: Punto;
  zoom?: number;
  ruta?: Punto[];
  marcador?: Punto & { rumbo?: number };
  origen?: Punto;
  destino?: Punto;
  /** false para un mapa de vista previa dentro de una pantalla que se desplaza. */
  interactivo?: boolean;
  /** La cara del avatar. Por defecto, en camino. */
  estado?: EstadoAvatar;
  /** La cámara sigue al repartidor. Si es false, encuadra la ruta completa. */
  seguir?: boolean;
};

function aCoord(punto: Punto) {
  return { latitude: punto.lat, longitude: punto.lng };
}

function delta(zoom: number) {
  return 360 / 2 ** zoom;
}

/**
 * Google Maps (PROVIDER_GOOGLE) con el estilo de marca (docs/maps/estilo-marca.json) y el Map ID si hay.
 * Sin clave, o en Expo Go, queda el mapa del sistema con la misma ruta y el mismo avatar.
 */
export function Mapa({ centro, zoom = 15, ruta, marcador, origen, destino, interactivo = true, estado, seguir = true }: PropsMapa) {
  const mapa = useRef<MapView>(null);
  const [caja, setCaja] = useState({ ancho: 0, alto: 0 });
  const menos = useMenosMovimiento();
  const movido = useMovimiento(marcador ?? null, menos);
  const giro = useGiro(marcador?.rumbo);
  const enExpoGo = Constants.executionEnvironment === 'storeClient';
  const google = usarGoogle(Platform.OS, enExpoGo);
  const mapId = idMapa();
  const partes = useMemo(() => (ruta && ruta.length > 1 ? partirRutaEn(ruta, movido) : null), [ruta, movido]);
  const lat = marcador?.lat;
  const lng = marcador?.lng;

  useEffect(() => {
    const vista = mapa.current;
    if (!vista || caja.ancho === 0) return;
    if (lat !== undefined && lng !== undefined && seguir) {
      vista.animateCamera({ center: { latitude: lat, longitude: lng } }, { duration: menos ? 0 : 900 });
      return;
    }
    if (ruta && ruta.length > 1) {
      const margen = paddingPara(caja.ancho, caja.alto);
      vista.fitToCoordinates(ruta.map(aCoord), { edgePadding: { top: margen, right: margen, bottom: margen, left: margen }, animated: !menos });
    }
  }, [caja.alto, caja.ancho, lat, lng, menos, ruta, seguir]);

  return (
    <View
      style={estilos.mapa}
      onLayout={(evento) => setCaja({ ancho: evento.nativeEvent.layout.width, alto: evento.nativeEvent.layout.height })}
    >
      <MapView
        ref={mapa}
        style={estilos.mapa}
        provider={google ? PROVIDER_GOOGLE : undefined}
        googleMapId={google && mapId ? mapId : undefined}
        customMapStyle={google ? ESTILO_MARCA : undefined}
        initialRegion={{ latitude: centro.lat, longitude: centro.lng, latitudeDelta: delta(zoom), longitudeDelta: delta(zoom) }}
        showsCompass={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        scrollEnabled={interactivo}
        zoomEnabled={interactivo}
      >
        {partes && partes.pendiente.length > 1 ? (
          <Polyline
            coordinates={partes.pendiente.map(aCoord)}
            strokeColor={RUTA_COLOR}
            strokeWidth={RUTA_GROSOR}
            lineDashPattern={PATRON_PUNTEADO}
            lineCap="round"
            lineJoin="round"
          />
        ) : null}
        {partes && partes.recorrido.length > 1 ? (
          <Polyline coordinates={partes.recorrido.map(aCoord)} strokeColor={RUTA_COLOR} strokeWidth={RUTA_GROSOR} lineCap="round" lineJoin="round" />
        ) : null}
        {origen ? (
          <Marker coordinate={aCoord(origen)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={estilos.origen} />
          </Marker>
        ) : null}
        {destino ? (
          <Marker coordinate={aCoord(destino)} anchor={{ x: 0.5, y: 0.9 }} tracksViewChanges={false}>
            <Casa />
          </Marker>
        ) : null}
        {movido ? (
          <Marker coordinate={aCoord(movido)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={!menos}>
            <AvatarRepartidor estado={estado ?? estadoAvatar('en_camino')} giro={giro} quieto={menos} />
          </Marker>
        ) : null}
      </MapView>
    </View>
  );
}

/** La casita del destino, como en branding/ui/tracking.html. */
export function Casa({ tamano = 30 }: { tamano?: number }) {
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 30 30">
      <Path d="M3 15 L15 3 L27 15 V27 H3Z" fill={COLOR_CASA} stroke={COLOR_TIERRA} strokeWidth={3} strokeLinejoin="round" />
    </Svg>
  );
}

const estilos = StyleSheet.create({
  mapa: { flex: 1 },
  origen: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLOR_ORIGEN,
    borderWidth: 3,
    borderColor: COLOR_TIERRA,
  },
});
