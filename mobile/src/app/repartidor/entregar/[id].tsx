import { Boton } from '@/componentes/Boton';
import { CampoPin } from '@/componentes/CampoPin';
import { EstadoCargando, EstadoError, EstadoVacio } from '@/componentes/Estados';
import { Mapa } from '@/componentes/Mapa';
import { FotoCaptura } from '@/componentes/FotoCaptura';
import { Pantalla } from '@/componentes/Pantalla';
import { Volver } from '@/componentes/Volver';
import { cliente, ErrorYvo, useEnvio } from '@/datos';
import { entregaDeshabilitada, pinBloqueado } from '@/lib/pin';
import { puntoParaFoto } from '@/lib/punto';
import { useUbicacionRepartidor } from '@/mapa/gps';
import { useRuta } from '@/mapa/usarRuta';
import { espacio, radio, tipo } from '@/tema/tokens';

import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function Entregar() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { envio, estado, error, recargar } = useEnvio(id);
  useUbicacionRepartidor(typeof id === 'string' ? id : undefined, envio?.estado);
  const ruta = useRuta(envio);
  const [pin, setPin] = useState('');
  const [foto, setFoto] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [listo, setListo] = useState(false);
  const [bloqueado, setBloqueado] = useState(false);

  if (listo && envio) {
    return (
      <Pantalla pie={<Boton etiqueta="Volver a tus entregas" onPress={() => router.replace('/repartidor')} />}>
        <View style={estilos.margen}>
          <Text style={tipo.titulo}>Listo, {envio.destinatario_nombre.split(' ')[0]} ya recibió el paquete.</Text>
          <Text style={[tipo.secundario, estilos.apoyo]}>La entrega quedó registrada con foto.</Text>
        </View>
      </Pantalla>
    );
  }

  if (estado === 'cargando' && !envio) {
    return (
      <Pantalla>
        <View style={estilos.margen}><Volver /><EstadoCargando mensaje="Estoy abriendo la entrega." /></View>
      </Pantalla>
    );
  }
  if (!envio || estado === 'error') {
    return (
      <Pantalla>
        <View style={estilos.margen}>
          <Volver />
          <EstadoError titulo="No encontré esa entrega" detalle={error ?? 'Vuelve a la lista.'} onReintentar={() => void recargar()} />
        </View>
      </Pantalla>
    );
  }
  if (envio.estado !== 'en_camino') {
    return (
      <Pantalla>
        <View style={estilos.margen}>
          <Volver />
          <EstadoVacio titulo="Todavía no vas en camino" detalle="Primero recoge el paquete con foto y sal a la ruta. El código se pide al final." />
        </View>
      </Pantalla>
    );
  }

  const actual = envio;
  // El GET del envío trae pin_bloqueado: al reabrir uno bloqueado el botón ya queda apagado.
  const sinIntentos = pinBloqueado(actual, bloqueado);

  async function confirmar() {
    if (!foto || pin.length !== 4 || pinBloqueado(envio, bloqueado)) return;
    setOcupado(true);
    setFallo(null);
    try {
      await cliente.confirmarEntrega(actual.id, pin, foto, await puntoParaFoto());
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setListo(true);
    } catch (causa) {
      if (causa instanceof ErrorYvo && causa.bloqueado) setBloqueado(true);
      setFallo(causa instanceof Error ? causa.message : 'No se pudo entregar.');
      setOcupado(false);
    }
  }

  const nombre = envio.destinatario_nombre.split(' ')[0];

  return (
    <Pantalla
      scroll
      pie={
        <View style={estilos.pie}>
          {fallo ? <Text style={tipo.cuerpo}>{fallo}</Text> : null}
          {sinIntentos && !fallo ? (
            <Text style={tipo.cuerpo}>Se acabaron los intentos. Pide a soporte que regenere el código.</Text>
          ) : null}
          <Boton
            etiqueta={sinIntentos ? 'El código quedó bloqueado' : 'Confirmar entrega'}
            onPress={() => void confirmar()}
            deshabilitado={entregaDeshabilitada({ pin, foto, bloqueado: sinIntentos })}
            cargando={ocupado}
          />
        </View>
      }
    >
      <View style={estilos.margen}>
        <Volver />
        <View style={estilos.mapa}>
          <Mapa
            centro={{ lat: envio.destino.lat, lng: envio.destino.lng }}
            zoom={15}
            ruta={ruta ?? undefined}
            marcador={envio.ubicacion_actual ? { lat: envio.ubicacion_actual.lat, lng: envio.ubicacion_actual.lng, rumbo: envio.ubicacion_actual.rumbo } : undefined}
            origen={{ lat: envio.origen.lat, lng: envio.origen.lng }}
            destino={{ lat: envio.destino.lat, lng: envio.destino.lng }}
            seguir={false}
            interactivo={false}
          />
        </View>
        <Text style={tipo.titulo}>Código de {nombre}</Text>
        <Text style={[tipo.secundario, estilos.apoyo]}>Pídele los 4 dígitos a quien recibe.</Text>
        <View style={estilos.pin}>
          <CampoPin valor={pin} onChange={setPin} />
        </View>
        <FotoCaptura
          uri={foto}
          onChange={setFoto}
          titulo="Foto de la entrega"
          detalle={`Una foto de cómo quedó el paquete con ${nombre}.`}
        />
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  margen: { paddingHorizontal: espacio.xl, paddingBottom: espacio.xxl, gap: espacio.md },
  apoyo: { marginTop: espacio.sm },
  pin: { marginVertical: espacio.lg },
  pie: { gap: espacio.sm },
  mapa: { height: 180, borderRadius: radio.control, overflow: 'hidden' },
});
