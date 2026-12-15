import { colores, radio, tipo } from '@/tema/tokens';

import { ActivityIndicator, Pressable, StyleSheet, Text, type TextStyle, type ViewStyle } from 'react-native';

type Variante = 'primario' | 'secundario' | 'texto';

type Props = {
  etiqueta: string;
  onPress: () => void;
  variante?: Variante;
  deshabilitado?: boolean;
  cargando?: boolean;
};

export function Boton({
  etiqueta,
  onPress,
  variante = 'primario',
  deshabilitado = false,
  cargando = false,
}: Props) {
  const inactivo = deshabilitado || cargando;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      disabled={inactivo}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.base,
        fondo[variante],
        pressed && !inactivo ? presionado[variante] : null,
        inactivo ? estilos.inactivo : null,
      ]}
    >
      {cargando ? (
        <ActivityIndicator color={variante === 'primario' ? colores.blanco : colores.magenta} />
      ) : (
        <Text style={[tipo.boton, tinta[variante]]}>{etiqueta}</Text>
      )}
    </Pressable>
  );
}

const fondo: Record<Variante, ViewStyle> = {
  primario: { backgroundColor: colores.magenta },
  secundario: {
    backgroundColor: colores.blanco,
    borderWidth: 1.5,
    borderColor: colores.linea,
  },
  texto: { minHeight: 48, backgroundColor: 'transparent' },
};

const presionado: Record<Variante, ViewStyle> = {
  primario: { backgroundColor: colores.magentaPresionado },
  secundario: { backgroundColor: colores.magentaSuave },
  texto: { opacity: 0.65 },
};

const tinta: Record<Variante, TextStyle> = {
  primario: { color: colores.blanco },
  secundario: { color: colores.berenjena },
  texto: { color: colores.magenta },
};

const estilos = StyleSheet.create({
  base: {
    minHeight: 56,
    borderRadius: radio.control,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  inactivo: {
    opacity: 0.4,
  },
});
