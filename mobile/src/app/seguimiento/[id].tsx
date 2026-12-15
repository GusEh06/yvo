import { EstadoCargando, EstadoError } from '@/componentes/Estados';
import { Marca } from '@/componentes/Marca';
import { Pantalla } from '@/componentes/Pantalla';
import { Volver } from '@/componentes/Volver';
import { useSeguimiento } from '@/datos/hooks';
import { fraseEstado } from '@/lib/envio';
import { colores, espacio, TARIFA_FIJA, tipo } from '@/tema/tokens';

import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export default function Seguimiento() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { datos, estado, error, recargar } = useSeguimiento(typeof id === 'string' ? id : undefined);

  if (estado === 'cargando' && !datos) {
    return (
      <Pantalla>
        <View style={estilos.cuerpo}>
          <EstadoCargando mensaje="Estoy buscando tu envío." />
        </View>
      </Pantalla>
    );
  }
  if (!datos || estado === 'error') {
    return (
      <Pantalla>
        <View style={estilos.cuerpo}>
          <Volver />
          <Marca tamano={32} />
          <EstadoError
            titulo="No encontramos ese envío"
            detalle={error ?? 'Revisa el enlace que te mandaron.'}
            onReintentar={() => void recargar()}
          />
        </View>
      </Pantalla>
    );
  }

  const { envio } = datos;
  const tarifa = envio.monto_total ? `B/. ${envio.monto_total}` : TARIFA_FIJA;

  return (
    <Pantalla scroll>
      <View style={estilos.cuerpo}>
        <Volver />
        <Marca tamano={32} />
        <Text style={[tipo.titulo, estilos.titulo]}>{envio.estado_texto}</Text>
        <Text style={tipo.cuerpo}>{envio.destino.direccion}</Text>
        <Text style={tipo.secundario}>
          {envio.destinatario_nombre} · {fraseEstado(envio.estado)}
        </Text>
        <Text style={tipo.cuerpoFuerte}>{tarifa}</Text>
        <Text style={tipo.secundario}>{envio.codigo}</Text>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  cuerpo: {
    paddingHorizontal: espacio.xl,
    paddingBottom: espacio.xl,
    gap: espacio.md,
    backgroundColor: colores.rubor,
  },
  titulo: {
    marginTop: espacio.lg,
  },
});
