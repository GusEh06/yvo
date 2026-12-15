import { Icono } from '@/componentes/Icono';
import { colores, espacio, radio, tipo } from '@/tema/tokens';

import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Boton } from './Boton';

type Props = {
  uri: string | null;
  onChange: (uri: string) => void;
  titulo: string;
  detalle: string;
};

export function FotoCaptura({ uri, onChange, titulo, detalle }: Props) {
  const camara = useRef<CameraView>(null);
  const [permiso, pedir] = useCameraPermissions();
  const [abierta, setAbierta] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function abrir() {
    setAviso(null);
    if (!permiso?.granted) {
      const pedido = await pedir();
      if (!pedido.granted) {
        setAviso('Sin permiso de cámara. Puedes elegir una foto de la galería.');
        return;
      }
    }
    setAbierta(true);
  }

  async function disparar() {
    const foto = await camara.current?.takePictureAsync({ quality: 0.6 });
    if (foto?.uri) {
      onChange(foto.uri);
      setAbierta(false);
    }
  }

  async function galeria() {
    setAviso(null);
    const resultado = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (!resultado.canceled && resultado.assets[0]?.uri) onChange(resultado.assets[0].uri);
  }

  return (
    <View style={estilos.bloque}>
      <Text style={tipo.seccion}>{titulo}</Text>
      <Text style={tipo.secundario}>{detalle}</Text>
      {abierta ? (
        <View style={estilos.visor}>
          <CameraView ref={camara} style={estilos.camara} facing="back" />
          <Pressable accessibilityRole="button" accessibilityLabel="Tomar foto" onPress={() => void disparar()} style={estilos.obturador} />
        </View>
      ) : uri ? (
        <Image source={{ uri }} style={estilos.visor} />
      ) : (
        <View style={[estilos.visor, estilos.vacio]}>
          <Icono nombre="camara" tamano={36} color={colores.tintaSuave} />
        </View>
      )}
      {aviso ? <Text style={tipo.secundario}>{aviso}</Text> : null}
      <Boton etiqueta={uri ? 'Tomar otra' : 'Tomar foto'} onPress={() => void abrir()} />
      <Boton etiqueta="Elegir de la galería" variante="secundario" onPress={() => void galeria()} />
    </View>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espacio.md },
  visor: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: radio.hoja,
    overflow: 'hidden',
    backgroundColor: colores.oscuro,
  },
  camara: { flex: 1 },
  vacio: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3E6EC' },
  obturador: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 18,
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colores.blanco,
    borderWidth: 4,
    borderColor: colores.magenta,
  },
});
