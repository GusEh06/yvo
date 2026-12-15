import { colores, espacio } from '@/tema/tokens';
import type { Lugar } from '@/datos';
import { tipo } from '@/tema/tokens';

import { StyleSheet, Text, View } from 'react-native';

export function Paradas({ recogida, entrega }: { recogida: Lugar; entrega: Lugar }) {
  return (
    <View style={estilos.bloque}>
      <Parada color={colores.magenta} titulo="Recoger" lugar={recogida} />
      <View style={estilos.linea} />
      <Parada color={colores.berenjena} titulo="Entregar" lugar={entrega} />
    </View>
  );
}

function Parada({ color, titulo, lugar }: { color: string; titulo: string; lugar: Lugar }) {
  return (
    <View style={estilos.parada}>
      <View style={[estilos.punto, { backgroundColor: color }]} />
      <View style={estilos.textos}>
        <Text style={tipo.secundario}>{titulo}</Text>
        <Text style={tipo.cuerpoFuerte}>{lugar.direccion}</Text>
        <Text style={tipo.secundario}>{lugar.referencia}</Text>
        <Text style={tipo.cuerpo}>{lugar.barrio}</Text>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: 0 },
  parada: { flexDirection: 'row', gap: espacio.md },
  punto: { width: 12, height: 12, borderRadius: 6, marginTop: 6 },
  textos: { flex: 1, gap: 2 },
  linea: {
    width: 2,
    height: 28,
    marginLeft: 5,
    backgroundColor: colores.linea,
  },
});
