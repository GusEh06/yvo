import { Icono } from '@/componentes/Icono';
import { colores, espacio, radio, tipo } from '@/tema/tokens';

import * as ImagePicker from 'expo-image-picker';
import { Image, StyleSheet, Text, View } from 'react-native';

import { Boton } from './Boton';

type Props = {
  uri: string | null;
  onChange: (uri: string) => void;
  titulo: string;
  detalle: string;
};

export function FotoCaptura({ uri, onChange, titulo, detalle }: Props) {
  async function galeria() {
    const resultado = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (!resultado.canceled && resultado.assets[0]?.uri) onChange(resultado.assets[0].uri);
  }

  return (
    <View style={estilos.bloque}>
      <Text style={tipo.seccion}>{titulo}</Text>
      <Text style={tipo.secundario}>{detalle}</Text>
      {uri ? (
        <Image source={{ uri }} style={estilos.visor} />
      ) : (
        <View style={[estilos.visor, estilos.vacio]}>
          <Icono nombre="camara" tamano={36} color={colores.tintaSuave} />
          <Text style={[tipo.secundario, estilos.nota]}>En el teléfono se abre la cámara. Aquí eliges una foto.</Text>
        </View>
      )}
      <Boton etiqueta="Elegir una foto" onPress={() => void galeria()} />
    </View>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espacio.md },
  visor: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: radio.hoja,
    backgroundColor: '#F3E6EC',
  },
  vacio: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacio.xl, gap: espacio.md },
  nota: { textAlign: 'center' },
});
