import { Boton } from '@/componentes/Boton';
import { EstadoCargando, EstadoError, EstadoVacio } from '@/componentes/Estados';
import { FotoCaptura } from '@/componentes/FotoCaptura';
import { Pantalla } from '@/componentes/Pantalla';
import { Volver } from '@/componentes/Volver';
import { accionSiguiente, cliente, useEnvio } from '@/datos';
import { puntoParaFoto } from '@/lib/punto';
import { useUbicacionRepartidor } from '@/mapa/gps';
import { espacio, tipo } from '@/tema/tokens';

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function Recoger() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { envio, estado, error, recargar } = useEnvio(id);
  useUbicacionRepartidor(typeof id === 'string' ? id : undefined, envio?.estado);
  const [foto, setFoto] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  if (estado === 'cargando' && !envio) {
    return (
      <Pantalla>
        <View style={estilos.margen}><Volver /><EstadoCargando mensaje="Estoy abriendo la recogida." /></View>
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

  if (accionSiguiente(envio.estado) !== 'recoger') {
    return (
      <Pantalla>
        <View style={estilos.margen}>
          <Volver />
          <EstadoVacio titulo="Esta entrega no está para recoger" detalle="Sigue el paso que toca. No se puede saltar la foto." />
        </View>
      </Pantalla>
    );
  }

  const actual = envio;

  async function confirmar() {
    if (!foto) return;
    setOcupado(true);
    setFallo(null);
    try {
      await cliente.confirmarRecogida(actual.id, foto, await puntoParaFoto());
      try {
        await cliente.iniciarRuta(actual.id);
      } catch {
        // La pantalla de la ruta vuelve a salir si el envío sigue recogido.
      }
      router.replace({ pathname: '/repartidor/ruta/[id]', params: { id: actual.id } });
    } catch (causa) {
      setFallo(causa instanceof Error ? causa.message : 'No pude confirmar la recogida.');
      setOcupado(false);
    }
  }

  return (
    <Pantalla
      scroll
      pie={
        <View style={estilos.pie}>
          {fallo ? <Text style={tipo.secundario}>{fallo}</Text> : null}
          <Boton etiqueta="Confirmar recogida" onPress={() => void confirmar()} deshabilitado={!foto} cargando={ocupado} />
        </View>
      }
    >
      <View style={estilos.margen}>
        <Volver />
        <View style={estilos.foto}>
          <FotoCaptura
            uri={foto}
            onChange={setFoto}
            titulo="Foto de la recogida"
            detalle={`Toma una foto del paquete en ${envio.origen.direccion}. Así quien lo envía sabe que ya salió.`}
          />
        </View>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  margen: { paddingHorizontal: espacio.xl, paddingBottom: espacio.xl, gap: espacio.md },
  foto: { marginTop: espacio.md },
  pie: { gap: espacio.sm },
});
