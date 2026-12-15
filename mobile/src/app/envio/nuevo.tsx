import { Boton } from '@/componentes/Boton';
import { Pantalla } from '@/componentes/Pantalla';
import { Volver } from '@/componentes/Volver';
import { cliente, ErrorYvo } from '@/datos';
import { useSesion } from '@/datos/hooks';
import { validarAlta } from '@/lib/envio';
import { colores, espacio, fuente, radio, TARIFA_FIJA, tipo } from '@/tema/tokens';

import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

export default function NuevoEnvio() {
  const sesion = useSesion();
  const [nombre, setNombre] = useState('');
  const [celular, setCelular] = useState('');
  const [direccion, setDireccion] = useState('');
  const [fallo, setFallo] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  if (!sesion || (sesion.rol !== 'persona' && sesion.rol !== 'negocio')) {
    return <Redirect href="/" />;
  }

  async function crear() {
    const alta = validarAlta({ nombre, celular, direccion });
    if (!alta.ok) {
      setFallo(alta.mensaje);
      return;
    }
    setCargando(true);
    setFallo(null);
    try {
      const envio = await cliente.crearEnvio(alta.envio);
      router.replace({ pathname: '/seguimiento/[id]', params: { id: envio.id } });
    } catch (error) {
      setFallo(error instanceof ErrorYvo ? error.message : 'No pude crear el envío. Inténtalo otra vez.');
      setCargando(false);
    }
  }

  return (
    <Pantalla
      scroll
      pie={
        <View style={estilos.pie}>
          {fallo ? <Text style={estilos.fallo}>{fallo}</Text> : null}
          <Boton etiqueta="Crear envío" onPress={() => void crear()} cargando={cargando} />
        </View>
      }
    >
      <View style={estilos.cuerpo}>
        <Volver />
        <Text style={[tipo.titulo, estilos.titulo]}>Nuevo envío</Text>
        <Text style={tipo.secundario}>La tarifa queda fija. No hay recargo después.</Text>
        <Text style={estilos.tarifa}>{TARIFA_FIJA}</Text>
        <TextInput
          value={nombre}
          onChangeText={setNombre}
          placeholder="Quién recibe"
          placeholderTextColor={colores.tintaSuave}
          autoCapitalize="words"
          style={estilos.campo}
        />
        <TextInput
          value={celular}
          onChangeText={setCelular}
          placeholder="Celular"
          placeholderTextColor={colores.tintaSuave}
          keyboardType="phone-pad"
          style={estilos.campo}
        />
        <TextInput
          value={direccion}
          onChangeText={setDireccion}
          placeholder="Dirección"
          placeholderTextColor={colores.tintaSuave}
          style={estilos.campo}
        />
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  cuerpo: {
    paddingHorizontal: espacio.xl,
    paddingBottom: espacio.lg,
    gap: espacio.md,
  },
  titulo: {
    marginTop: espacio.md,
  },
  tarifa: {
    fontFamily: fuente.negrita,
    fontSize: 32,
    lineHeight: 38,
    color: colores.berenjena,
  },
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
  pie: {
    gap: espacio.sm,
  },
  fallo: {
    ...tipo.secundario,
    color: colores.magenta,
  },
});
