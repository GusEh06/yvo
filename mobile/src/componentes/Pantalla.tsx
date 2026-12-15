import { colores, espacio } from '@/tema/tokens';

import type { ReactElement, ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  children: ReactNode;
  pie?: ReactNode;
  scroll?: boolean;
  fondo?: string;
  contenidoStyle?: ViewStyle;
  alRefrescar?: ReactElement;
};

export function Pantalla({ children, pie, scroll = false, fondo = colores.rubor, contenidoStyle, alRefrescar }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[estilos.base, { backgroundColor: fondo, paddingTop: insets.top }]}>
      {scroll ? (
        <ScrollView
          style={estilos.flex}
          contentContainerStyle={[
            estilos.contenido,
            { paddingBottom: pie ? espacio.xl : Math.max(insets.bottom, espacio.xl) },
            contenidoStyle,
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={alRefrescar}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[estilos.flex, { paddingBottom: pie ? 0 : insets.bottom }, contenidoStyle]}>{children}</View>
      )}
      {pie ? (
        <View style={[estilos.pie, { paddingBottom: Math.max(insets.bottom, espacio.lg) }]}>{pie}</View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  base: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  contenido: {
    flexGrow: 1,
  },
  pie: {
    paddingHorizontal: espacio.xl,
    paddingTop: espacio.md,
    backgroundColor: colores.blanco,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colores.linea,
    gap: espacio.sm,
  },
});
