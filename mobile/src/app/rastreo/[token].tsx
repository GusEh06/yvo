import { EstadoCargando, EstadoError } from '@/componentes/Estados';
import { Mapa } from '@/componentes/Mapa';
import { estadoAvatar, etaDe, fraseEta, rumboDe } from '@/mapa/avatar';
import { Marca } from '@/componentes/Marca';
import { useRastreo } from '@/datos';
import { fraseEstado } from '@/lib/envio';
import { colores, espacio, radio, tipo } from '@/tema/tokens';

import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Se abre con el enlace `yvo://rastreo/{token}`. No pide sesión. */
export default function Rastreo() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { datos, estado, error, recargar } = useRastreo(token);
  const insets = useSafeAreaInsets();

  if (estado === 'cargando' && !datos) {
    return (
      <View style={estilos.simple}>
        <EstadoCargando mensaje="Estoy buscando tu envío." />
      </View>
    );
  }
  if (!datos || estado === 'error') {
    return (
      <View style={estilos.simple}>
        <Marca tamano={32} />
        <EstadoError titulo="No encontramos ese envío" detalle={error ?? 'Revisa el enlace que te mandaron.'} onReintentar={() => void recargar()} />
      </View>
    );
  }

  const posicion = datos.ubicacion_actual;
  const centro = posicion ?? { lat: datos.destino.lat, lng: datos.destino.lng };
  const nombre = datos.repartidor?.nombre.split(' ')[0];
  const ruta = datos.ruta.length > 1 ? datos.ruta : undefined;
  const eta = fraseEta({ eta: datos.eta_segundos ?? etaDe(posicion), estado: datos.estado, nombre });

  return (
    <View style={estilos.pantalla}>
      <Mapa
        centro={centro}
        zoom={posicion ? 15 : 12}
        ruta={ruta}
        marcador={posicion ? { lat: posicion.lat, lng: posicion.lng, rumbo: rumboDe(posicion) } : undefined}
        estado={estadoAvatar(datos.estado, datos.fase_mapa, datos.eta_segundos ?? etaDe(posicion))}
        origen={{ lat: datos.origen.lat, lng: datos.origen.lng }}
        destino={{ lat: datos.destino.lat, lng: datos.destino.lng }}
      />
      <View style={[estilos.marca, { top: insets.top + 12 }]}>
        <Marca tamano={28} />
      </View>
      <View style={[estilos.hoja, { paddingBottom: Math.max(insets.bottom, espacio.lg) }]}>
        <Text style={tipo.seccion}>{datos.estado_texto}</Text>
        {eta ? <Text style={tipo.cuerpo}>{eta}</Text> : null}
        <Text style={tipo.cuerpo}>
          {datos.origen.barrio} → {datos.destino.barrio}
        </Text>
        <Text style={tipo.secundario}>
          {datos.codigo} · {fraseEstado(datos.estado)}
        </Text>
        {nombre && datos.repartidor ? (
          <Text style={tipo.secundario}>
            {datos.repartidor.nombre} · {datos.repartidor.vehiculo}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.rubor },
  simple: { flex: 1, backgroundColor: colores.rubor, padding: espacio.xl, paddingTop: 48, gap: espacio.lg },
  marca: {
    position: 'absolute',
    left: espacio.lg,
    backgroundColor: colores.blanco,
    borderRadius: radio.control,
    paddingHorizontal: espacio.md,
    paddingVertical: 2,
  },
  hoja: {
    backgroundColor: colores.blanco,
    borderTopLeftRadius: radio.hoja,
    borderTopRightRadius: radio.hoja,
    paddingHorizontal: espacio.xl,
    paddingTop: espacio.lg,
    gap: espacio.sm,
  },
});
