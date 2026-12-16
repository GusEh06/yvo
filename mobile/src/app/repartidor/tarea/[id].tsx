import { Boton } from '@/componentes/Boton';
import { Mapa } from '@/componentes/Mapa';
import { Acento, EstadoCargando, EstadoError } from '@/componentes/Estados';
import { Pantalla } from '@/componentes/Pantalla';
import { Paradas } from '@/componentes/Paradas';
import { Volver } from '@/componentes/Volver';
import { accionSiguiente, cliente, useEnvio } from '@/datos';
import { compartirWhatsApp } from '@/lib/whatsapp';
import { useUbicacionRepartidor } from '@/mapa/gps';
import { useRuta } from '@/mapa/usarRuta';
import { espacio, radio, tipo } from '@/tema/tokens';

import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function DetalleTarea() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { envio, estado, error, recargar } = useEnvio(id);
  useUbicacionRepartidor(typeof id === 'string' ? id : undefined, envio?.estado);
  const ruta = useRuta(envio);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  if (estado === 'cargando' && !envio) {
    return (
      <Pantalla>
        <View style={estilos.margen}>
          <Volver />
          <EstadoCargando mensaje="Estoy abriendo la entrega." />
        </View>
      </Pantalla>
    );
  }
  if (estado === 'error' || !envio) {
    return (
      <Pantalla>
        <View style={estilos.margen}>
          <Volver />
          <EstadoError titulo="No encontré esa entrega" detalle={error ?? 'Vuelve a la lista.'} onReintentar={() => void recargar()} />
        </View>
      </Pantalla>
    );
  }

  const accion = accionSiguiente(envio.estado);

  const actual = envio;

  async function aceptar() {
    setOcupado(true);
    setFallo(null);
    try {
      await cliente.aceptarTarea(actual.id);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } catch (causa) {
      setFallo(causa instanceof Error ? causa.message : 'No se pudo aceptar.');
    } finally {
      setOcupado(false);
    }
  }

  async function salir() {
    setOcupado(true);
    setFallo(null);
    try {
      await cliente.iniciarRuta(actual.id);
      router.push({ pathname: '/repartidor/ruta/[id]', params: { id: actual.id } });
    } catch (causa) {
      setFallo(causa instanceof Error ? causa.message : 'No pude iniciar la ruta.');
    } finally {
      setOcupado(false);
    }
  }

  let etiqueta = '';
  let alPulsar: () => void = () => undefined;
  if (accion === 'aceptar') {
    etiqueta = 'Aceptar esta entrega';
    alPulsar = () => void aceptar();
  } else if (accion === 'recoger') {
    etiqueta = 'Recoger el paquete';
    alPulsar = () => router.push({ pathname: '/repartidor/recoger/[id]', params: { id: actual.id } });
  } else if (accion === 'salir') {
    etiqueta = 'Salir con el paquete';
    alPulsar = () => void salir();
  } else if (accion === 'entregar') {
    etiqueta = 'Ver el mapa';
    alPulsar = () => router.push({ pathname: '/repartidor/ruta/[id]', params: { id: actual.id } });
  }

  return (
    <Pantalla
      scroll
      pie={
        etiqueta ? (
          <View style={estilos.acciones}>
            {fallo ? <Text style={tipo.secundario}>{fallo}</Text> : null}
            <Boton etiqueta={etiqueta} onPress={alPulsar} cargando={ocupado} />
            {accion === 'entregar' ? (
              <Boton etiqueta="Compartir por WhatsApp" variante="secundario" onPress={() => void compartirWhatsApp(envio)} />
            ) : null}
          </View>
        ) : undefined
      }
    >
      <View style={estilos.margen}>
        <Volver />
        <Text style={[tipo.titulo, estilos.titulo]}>{envio.destinatario_nombre}</Text>
        <Text style={tipo.secundario}>{envio.codigo}</Text>
        <View style={estilos.bloque}>
          <Acento titulo={envio.estado_texto}>
            <Text style={tipo.cuerpo}>{envio.contenido}</Text>
            <Text style={tipo.secundario}>{envio.monto_total ? `B/. ${envio.monto_total}` : 'Tarifa por confirmar'}</Text>
          </Acento>
        </View>
        <View style={estilos.bloque}>
          <Paradas recogida={envio.origen} entrega={envio.destino} />
        </View>
        <View style={estilos.mapa}>
          <Mapa
            centro={{ lat: (envio.origen.lat + envio.destino.lat) / 2, lng: (envio.origen.lng + envio.destino.lng) / 2 }}
            zoom={13}
            ruta={ruta ?? undefined}
            origen={{ lat: envio.origen.lat, lng: envio.origen.lng }}
            destino={{ lat: envio.destino.lat, lng: envio.destino.lng }}
            interactivo={false}
          />
        </View>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  margen: { paddingHorizontal: espacio.xl, paddingBottom: espacio.xl },
  titulo: { marginTop: espacio.md },
  bloque: { marginTop: espacio.xxl },
  acciones: { gap: espacio.sm },
  mapa: { marginTop: espacio.lg, height: 200, borderRadius: radio.control, overflow: 'hidden' },
});
