import { Boton } from '@/componentes/Boton';
import { Marca } from '@/componentes/Marca';
import { Pantalla } from '@/componentes/Pantalla';
import { espacio, tipo } from '@/tema/tokens';

import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export default function NoEncontrada() {
  return (
    <Pantalla>
      <View style={estilos.cuerpo}>
        <Marca tamano={32} />
        <Text style={[tipo.titulo, estilos.titulo]}>Esa pantalla no existe.</Text>
        <Text style={tipo.secundario}>El enlace no coincide con ninguna parte de Yvo.</Text>
        <View style={estilos.accion}>
          <Boton etiqueta="Volver al inicio" onPress={() => router.replace('/')} />
        </View>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  cuerpo: {
    flex: 1,
    paddingHorizontal: espacio.xl,
    paddingTop: espacio.xxxl,
    gap: espacio.md,
  },
  titulo: {
    marginTop: espacio.xl,
  },
  accion: {
    marginTop: espacio.xl,
  },
});
