import { Boton } from '@/componentes/Boton';
import { EstadoCargando, EstadoError, EstadoVacio } from '@/componentes/Estados';
import { Mapa } from '@/componentes/Mapa';
import { Volver } from '@/componentes/Volver';
import { cliente, useSeguimiento } from '@/datos';
import { compartirWhatsApp } from '@/lib/whatsapp';
import { formatoDistancia, indiceCercano, metrosDesde } from '@/mapa/geometria';
import { puntosDe } from '@/mapa/ruta';
import { useSimulador } from '@/mapa/usarSimulador';
import { colores, espacio, radio, tipo } from '@/tema/tokens';

import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function EnCamino() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { datos, estado, error, recargar } = useSeguimiento(id);
  const [simulando, setSimulando] = useState(false);
  const [gps, setGps] = useState<'pendiente' | 'activo' | 'denegado'>('pendiente');
  const insets = useSafeAreaInsets();
  const envio = datos?.envio;
  const enCamino = envio?.estado === 'en_camino';

  useEffect(() => {
    if (envio?.estado !== 'recogido') return;
    void cliente.iniciarRuta(envio.id).catch(() => undefined);
  }, [envio?.estado, envio?.id]);

  useSimulador({ envioId: envio?.id ?? '', activo: simulando && enCamino });

  useEffect(() => {
    if (!enCamino || simulando || !envio) return;
    let vivo = true;
    let sub: Location.LocationSubscription | undefined;
    void (async () => {
      const permiso = await Location.requestForegroundPermissionsAsync();
      if (!vivo) return;
      if (!permiso.granted) {
        setGps('denegado');
        return;
      }
      setGps('activo');
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 4000, distanceInterval: 15 },
        (ubicacion) => {
          if (!id) return;
          void cliente.enviarPosicion({
            envioId: id,
            lat: ubicacion.coords.latitude,
            lng: ubicacion.coords.longitude,
            rumbo: ubicacion.coords.heading ?? 0,
            velocidad: ubicacion.coords.speed ?? 0,
          });
        },
      );
    })();
    return () => {
      vivo = false;
      sub?.remove();
    };
  }, [enCamino, simulando, id]);

  if (estado === 'cargando' && !envio) {
    return (
      <View style={estilos.cargando}>
        <EstadoCargando mensaje="Estoy abriendo el mapa." />
      </View>
    );
  }
  if (!envio || estado === 'error') {
    return (
      <View style={estilos.cargando}>
        <EstadoError titulo="No encontré esa entrega" detalle={error ?? 'Vuelve a la lista.'} onReintentar={() => void recargar()} />
      </View>
    );
  }
  if (envio.estado !== 'en_camino' && envio.estado !== 'recogido') {
    return (
      <View style={[estilos.cargando, { paddingTop: insets.top }]}>
        <Volver />
        <EstadoVacio
          titulo="Todavía no vas en camino"
          detalle="La ruta se abre después de la foto de recogida. No hay forma de saltarse ese paso."
        />
      </View>
    );
  }

  const ruta = puntosDe(envio.id);
  const posicion = datos?.posicion;
  const indice = ruta && posicion ? indiceCercano(ruta, posicion) : 0;
  const centro = posicion ?? { lat: envio.recogida.lat, lng: envio.recogida.lng };
  const falta = ruta && posicion ? formatoDistancia(metrosDesde(ruta, indice)) : 'Compartiendo tu ubicación';

  return (
    <View style={estilos.pantalla}>
      <Mapa
        centro={centro}
        zoom={posicion ? 15 : 13}
        ruta={ruta ?? undefined}
        recorrido={ruta && posicion ? ruta.slice(0, indice + 1) : undefined}
        marcador={posicion ? { lat: posicion.lat, lng: posicion.lng, rumbo: posicion.rumbo } : undefined}
        origen={{ lat: envio.recogida.lat, lng: envio.recogida.lng }}
        destino={{ lat: envio.entrega.lat, lng: envio.entrega.lng }}
      />
      <View style={[estilos.volver, { top: insets.top + 8 }]}>
        <Volver />
      </View>
      <View style={[estilos.hoja, { paddingBottom: Math.max(insets.bottom, espacio.lg) }]}>
        <Text style={tipo.seccion}>Vas para {envio.entrega.barrio}</Text>
        <Text style={tipo.cuerpo}>{envio.entrega.direccion}</Text>
        <Text style={tipo.secundario}>{envio.destinatario.nombre} te espera</Text>
        <Text style={estilos.ubicacion}>
          {simulando ? 'Recorriendo la ruta de demostración' : gps === 'denegado' ? 'No tengo el GPS de este teléfono' : falta}
        </Text>
        <Boton etiqueta="Compartir por WhatsApp" variante="secundario" onPress={() => void compartirWhatsApp(envio)} />
        <Boton
          etiqueta={simulando ? 'Pausar simulación' : 'Simular el recorrido'}
          variante="texto"
          onPress={() => setSimulando((valor) => !valor)}
        />
        <Boton etiqueta="Ya llegué" onPress={() => router.push({ pathname: '/repartidor/entregar/[id]', params: { id: envio.id } })} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.rubor },
  cargando: { flex: 1, backgroundColor: colores.rubor, padding: espacio.xl },
  volver: {
    position: 'absolute',
    left: espacio.md,
    backgroundColor: colores.blanco,
    borderRadius: radio.control,
  },
  hoja: {
    backgroundColor: colores.blanco,
    borderTopLeftRadius: radio.hoja,
    borderTopRightRadius: radio.hoja,
    paddingHorizontal: espacio.xl,
    paddingTop: espacio.lg,
    gap: espacio.sm,
  },
  ubicacion: { ...tipo.cuerpo, color: colores.jadeTexto, marginBottom: espacio.sm },
});
