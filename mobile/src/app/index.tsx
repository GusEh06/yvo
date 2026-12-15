import { Boton } from '@/componentes/Boton';
import { Icono } from '@/componentes/Icono';
import { Marca } from '@/componentes/Marca';
import { Pantalla } from '@/componentes/Pantalla';
import { cliente, ErrorYvo, usarMocks, type Rol } from '@/datos';
import { colores, espacio, fuente, radio, TARIFA_FIJA, tipo } from '@/tema/tokens';

import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const opciones: { rol: Rol; ruta: Href; titulo: string; detalle: string; quien: string }[] = [
  {
    rol: 'repartidor',
    ruta: '/repartidor',
    titulo: 'Repartidor',
    detalle: 'Llevas paquetes por la ciudad',
    quien: 'Ricardo Vega',
  },
  {
    rol: 'persona',
    ruta: '/persona',
    titulo: 'Persona',
    detalle: 'Mandas o recibes un envío',
    quien: 'María Delgado',
  },
  {
    rol: 'negocio',
    ruta: '/negocio',
    titulo: 'Negocio',
    detalle: 'Despachas pedidos de tu local',
    quien: 'Ana Pérez',
  },
];

const rutas: Partial<Record<Rol, Href>> = {
  persona: '/persona',
  negocio: '/negocio',
  repartidor: '/repartidor',
};

export default function ElegirRol() {
  const conApi = !usarMocks();
  const [entrando, setEntrando] = useState<Rol | null>(null);
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [fallo, setFallo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Con el API real, abre la sesión que quedó guardada en el aparato.
  useEffect(() => {
    if (!conApi) return;
    let vivo = true;
    void cliente
      .restaurar()
      .then((guardada) => {
        const ruta = guardada ? rutas[guardada.rol] : undefined;
        if (vivo && ruta) router.replace(ruta);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [conApi]);

  async function entrarConClave() {
    if (enviando) return;
    setEnviando(true);
    setFallo(null);
    try {
      const sesion = await cliente.entrar({ correo, contrasena });
      const ruta = rutas[sesion.rol];
      if (!ruta) {
        setFallo('Esa cuenta no entra por esta app.');
        await cliente.salir();
        return;
      }
      router.push(ruta);
    } catch (error) {
      setFallo(error instanceof ErrorYvo ? error.message : 'No pude entrar. Inténtalo otra vez.');
    } finally {
      setEnviando(false);
    }
  }

  async function elegir(rol: Rol, ruta: Href) {
    if (entrando) return;
    setEntrando(rol);
    try {
      await cliente.entrar(rol);
      router.push(ruta);
    } finally {
      setEntrando(null);
    }
  }

  return (
    <Pantalla>
      <View style={estilos.cuerpo}>
        <Marca />
        <Text style={[tipo.titulo, estilos.pregunta]}>
          {conApi ? 'Entra con tu correo' : '¿Cómo vas a usar Yvo hoy?'}
        </Text>
        <Text style={[tipo.secundario, estilos.apoyo]}>Envíos por la ciudad, a tarifa fija.</Text>
        {conApi ? (
          <View style={estilos.lista}>
            <TextInput
              value={correo}
              onChangeText={setCorreo}
              placeholder="Correo"
              placeholderTextColor={colores.tintaSuave}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              style={estilos.campo}
            />
            <TextInput
              value={contrasena}
              onChangeText={setContrasena}
              placeholder="Contraseña"
              placeholderTextColor={colores.tintaSuave}
              secureTextEntry
              style={estilos.campo}
            />
            {fallo ? <Text style={estilos.fallo}>{fallo}</Text> : null}
            <Boton etiqueta="Entrar" onPress={() => void entrarConClave()} cargando={enviando} />
            <Boton etiqueta="Crear mi cuenta" variante="texto" onPress={() => router.push('/registro')} />
          </View>
        ) : null}
        {!conApi ? (
          <View style={estilos.lista}>
            {opciones.map((opcion) => {
              const activo = entrando === opcion.rol;
              return (
                <Pressable
                  key={opcion.rol}
                  accessibilityRole="button"
                  accessibilityLabel={`${opcion.titulo}. Entras como ${opcion.quien}`}
                  disabled={entrando !== null}
                  onPress={() => void elegir(opcion.rol, opcion.ruta)}
                  style={({ pressed }) => [estilos.fila, (pressed || activo) && estilos.filaPresionada]}
                >
                  <View style={estilos.textos}>
                    <Text style={tipo.cuerpoFuerte}>{opcion.titulo}</Text>
                    <Text style={[tipo.secundario, estilos.detalle]}>{opcion.detalle}</Text>
                    <Text style={[tipo.secundario, estilos.quien]}>Entras como {opcion.quien}</Text>
                  </View>
                  <Icono nombre="adelante" color={colores.tintaSuave} />
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <Text style={[tipo.secundario, estilos.tarifa]}>Tarifa fija de {TARIFA_FIJA}, dentro de la ciudad.</Text>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  cuerpo: {
    flex: 1,
    paddingHorizontal: espacio.xl,
    paddingTop: espacio.xxxl,
  },
  pregunta: {
    marginTop: espacio.xxl,
  },
  apoyo: {
    marginTop: espacio.sm,
  },
  lista: {
    marginTop: espacio.xxl,
    gap: espacio.md,
  },
  fila: {
    minHeight: 104,
    borderRadius: radio.fila,
    backgroundColor: colores.blanco,
    borderWidth: 1,
    borderColor: colores.linea,
    paddingHorizontal: espacio.lg,
    paddingVertical: espacio.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacio.md,
  },
  filaPresionada: {
    backgroundColor: colores.magentaSuave,
  },
  textos: {
    flex: 1,
    gap: 2,
  },
  detalle: {
    marginTop: 2,
  },
  quien: {
    marginTop: espacio.sm,
    color: colores.berenjena,
    fontFamily: tipo.cuerpoFuerte.fontFamily,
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
  fallo: {
    ...tipo.secundario,
    color: colores.magenta,
  },
  tarifa: {
    marginTop: 'auto',
    paddingTop: espacio.xxl,
    paddingBottom: espacio.sm,
  },
});
