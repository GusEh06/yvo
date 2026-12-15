import { colores, espacio, tipo } from '@/tema/tokens';

import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Boton } from './Boton';
import { Marca } from './Marca';

export function EstadoCargando({ mensaje }: { mensaje: string }) {
  return (
    <View style={estilos.bloque}>
      <Marca tamano={40} />
      <ActivityIndicator color={colores.magenta} size="small" />
      <Text style={[tipo.cuerpo, estilos.mensaje]}>{mensaje}</Text>
    </View>
  );
}

export function EstadoVacio({ titulo, detalle }: { titulo: string; detalle: string }) {
  return (
    <View style={estilos.bloque}>
      <Marca tamano={40} />
      <Text style={tipo.seccion}>{titulo}</Text>
      <Text style={[tipo.secundario, estilos.detalle]}>{detalle}</Text>
    </View>
  );
}

export function EstadoError({
  titulo,
  detalle,
  onReintentar,
}: {
  titulo: string;
  detalle: string;
  onReintentar?: () => void;
}) {
  return (
    <View style={estilos.bloque}>
      <Marca tamano={40} />
      <Text style={tipo.seccion}>{titulo}</Text>
      <Text style={[tipo.secundario, estilos.detalle]}>{detalle}</Text>
      {onReintentar ? <Boton etiqueta="Intentar de nuevo" onPress={onReintentar} variante="secundario" /> : null}
    </View>
  );
}

export function Acento({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <View style={estilos.acento}>
      <View style={estilos.barra} />
      <Text style={tipo.seccion}>{titulo}</Text>
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloque: {
    gap: espacio.md,
    alignItems: 'flex-start',
  },
  mensaje: {
    color: colores.tintaSuave,
  },
  detalle: {
    maxWidth: 320,
  },
  acento: {
    gap: espacio.sm,
  },
  barra: {
    width: 28,
    height: 3,
    borderRadius: 2,
    backgroundColor: colores.naranja,
    marginBottom: espacio.xs,
  },
});
