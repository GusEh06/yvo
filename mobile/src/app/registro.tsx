import { Boton } from '@/componentes/Boton';
import { Marca } from '@/componentes/Marca';
import { Pantalla } from '@/componentes/Pantalla';
import { Volver } from '@/componentes/Volver';
import { cliente, ErrorYvo } from '@/datos';
import { colores, espacio, fuente, radio, tipo } from '@/tema/tokens';

import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

/** Cuenta de persona con `POST /api/v1/auth/registro`. Solo se usa con el API real. */
export default function Registro() {
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [correo, setCorreo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [fallo, setFallo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function crearCuenta() {
    if (enviando) return;
    if (!nombre.trim() || !apellido.trim() || !correo.trim() || !telefono.trim() || contrasena.length < 8) {
      setFallo('Completa todo. La contraseña lleva al menos 8 caracteres.');
      return;
    }
    setEnviando(true);
    setFallo(null);
    try {
      await cliente.registrar({ nombre, apellido, correo, telefono, contrasena });
      router.replace('/persona');
    } catch (error) {
      setFallo(error instanceof ErrorYvo ? error.message : 'No pude crear la cuenta. Inténtalo otra vez.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Pantalla scroll>
      <View style={estilos.cuerpo}>
        <Volver />
        <Marca />
        <Text style={[tipo.titulo, estilos.titulo]}>Crea tu cuenta</Text>
        <Text style={tipo.secundario}>Para mandar y recibir envíos por la ciudad.</Text>
        <View style={estilos.lista}>
          <TextInput value={nombre} onChangeText={setNombre} placeholder="Nombre" placeholderTextColor={colores.tintaSuave} autoCapitalize="words" style={estilos.campo} />
          <TextInput value={apellido} onChangeText={setApellido} placeholder="Apellido" placeholderTextColor={colores.tintaSuave} autoCapitalize="words" style={estilos.campo} />
          <TextInput value={correo} onChangeText={setCorreo} placeholder="Correo" placeholderTextColor={colores.tintaSuave} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" style={estilos.campo} />
          <TextInput value={telefono} onChangeText={setTelefono} placeholder="Celular, con +507" placeholderTextColor={colores.tintaSuave} keyboardType="phone-pad" style={estilos.campo} />
          <TextInput value={contrasena} onChangeText={setContrasena} placeholder="Contraseña" placeholderTextColor={colores.tintaSuave} secureTextEntry style={estilos.campo} />
          {fallo ? <Text style={estilos.fallo}>{fallo}</Text> : null}
          <Boton etiqueta="Crear cuenta" onPress={() => void crearCuenta()} cargando={enviando} />
        </View>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  cuerpo: { paddingHorizontal: espacio.xl, paddingTop: espacio.lg, paddingBottom: espacio.xxl, gap: espacio.sm },
  titulo: { marginTop: espacio.xl },
  lista: { marginTop: espacio.xl, gap: espacio.md },
  campo: {
    backgroundColor: colores.blanco,
    borderRadius: radio.control,
    borderWidth: 1,
    borderColor: colores.linea,
    paddingHorizontal: espacio.lg,
    paddingVertical: espacio.md,
    fontFamily: fuente.regular,
    fontSize: 17,
    color: colores.berenjena,
  },
  fallo: { ...tipo.secundario, color: colores.magenta },
});
