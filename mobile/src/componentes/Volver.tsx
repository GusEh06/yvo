import { Icono } from '@/componentes/Icono';
import { colores } from '@/tema/tokens';

import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

export function Volver({ claro = false }: { claro?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Volver"
      hitSlop={8}
      onPress={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/');
      }}
      style={estilos.hit}
    >
      <Icono nombre="atras" color={claro ? colores.blanco : colores.berenjena} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  hit: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export function EspacioVolver() {
  return <View style={estilos.hit} />;
}
