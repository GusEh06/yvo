import { EstadoCargando, EstadoError } from '@/componentes/Estados';
import { Mapa } from '@/componentes/Mapa';
import { estadoAvatar, etaDe, fraseEta, rumboDe } from '@/mapa/avatar';
import { Marca } from '@/componentes/Marca';
import { useSeguimiento, usarMocks } from '@/datos';
import { Boton } from '@/componentes/Boton';
import { fraseEstado } from '@/lib/envio';
import { formatoDistancia, indiceCercano, metrosDesde } from '@/mapa/geometria';
import { useRuta } from '@/mapa/usarRuta';
import { colores, espacio, radio, tipo } from '@/tema/tokens';

import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function Seguimiento() {
  const { id, pin } = useLocalSearchParams<{ id: string; pin?: string }>();
  const { datos, estado, error, recargar } = useSeguimiento(id);
  const insets = useSafeAreaInsets();
  const ruta = useRuta(datos?.envio);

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

  const { envio, posicion } = datos;
  const repartidor = envio.repartidor;
  const indice = ruta && posicion ? indiceCercano(ruta, posicion) : 0;
  const centro = posicion ?? { lat: envio.destino.lat, lng: envio.destino.lng };
  const nombre = repartidor?.nombre.split(' ')[0];
  const eta = fraseEta({ eta: etaDe(posicion), estado: envio.estado, nombre });
  const frase =
    envio.estado === 'en_camino' && nombre
      ? `${nombre} va hacia ${envio.destino.barrio}`
      : envio.estado === 'entregado'
        ? 'Ya llegó'
        : 'Tu envío todavía no sale';

  return (
    <View style={estilos.pantalla}>
      <Mapa
        centro={centro}
        zoom={posicion ? 15 : 12}
        ruta={ruta ?? undefined}
        marcador={posicion ? { lat: posicion.lat, lng: posicion.lng, rumbo: rumboDe(posicion) } : undefined}
        estado={estadoAvatar(envio.estado, envio.fase_mapa, etaDe(posicion))}
        origen={{ lat: envio.origen.lat, lng: envio.origen.lng }}
        destino={{ lat: envio.destino.lat, lng: envio.destino.lng }}
      />
      <View style={[estilos.marca, { top: insets.top + 12 }]}>
        <Marca tamano={28} />
      </View>
      <View style={[estilos.hoja, { paddingBottom: Math.max(insets.bottom, espacio.lg) }]}>
        {pin ? (
          <View style={estilos.pin}>
            <Text style={tipo.secundario}>PIN de entrega. Díselo solo a quien recibe, no vuelve a mostrarse.</Text>
            <Text style={estilos.pinNumero}>{pin}</Text>
          </View>
        ) : null}
        <Text style={tipo.seccion}>{frase}</Text>
        <Text style={tipo.cuerpo}>{envio.destino.direccion}</Text>
        <Text style={tipo.secundario}>
          {envio.contenido} · {fraseEstado(envio.estado)}
        </Text>
        {eta ? <Text style={estilos.falta}>{eta}</Text> : null}
        {ruta && posicion ? <Text style={estilos.falta}>{formatoDistancia(metrosDesde(ruta, indice))}</Text> : null}
        {repartidor ? (
          <Text style={tipo.secundario}>
            {repartidor.nombre} · {repartidor.vehiculo}
          </Text>
        ) : null}
        {!usarMocks() && (envio.estado === 'confirmado' || envio.estado === 'asignado') ? (
          <Boton
            etiqueta="Simular el recorrido"
            variante="secundario"
            onPress={() => router.push({ pathname: '/simulador', params: { envio: envio.id } })}
          />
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
  falta: { ...tipo.cuerpoFuerte, color: colores.jadeTexto },
  pin: { gap: espacio.xs, paddingBottom: espacio.sm },
  pinNumero: { ...tipo.titulo, letterSpacing: 6, color: colores.berenjena },
});
