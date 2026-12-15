import { Icono } from '@/componentes/Icono';
import { Marca } from '@/componentes/Marca';
import { Pantalla } from '@/componentes/Pantalla';
import { cliente, type Rol } from '@/datos';
import { colores, espacio, radio, TARIFA_FIJA, tipo } from '@/tema/tokens';

import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const opciones: { rol: Rol; ruta: Href; titulo: string; detalle: string; quien: string }[] = [
  {
    rol: 'repartidor',
    ruta: '/repartidor',
    titulo: 'Repartidor',
    detalle: 'Llevas paquetes por la ciudad',
    quien: 'Luis González',
  },
  {
    rol: 'persona',
    ruta: '/persona',
    titulo: 'Persona',
    detalle: 'Mandas o recibes un envío',
    quien: 'Andrea Vargas',
  },
  {
    rol: 'negocio',
    ruta: '/negocio',
    titulo: 'Negocio',
    detalle: 'Despachas pedidos de tu local',
    quien: 'Panadería Donde Chela',
  },
];

export default function ElegirRol() {
  const [entrando, setEntrando] = useState<Rol | null>(null);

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
        <Text style={[tipo.titulo, estilos.pregunta]}>¿Cómo vas a usar Yvo hoy?</Text>
        <Text style={[tipo.secundario, estilos.apoyo]}>Envíos por la ciudad, a tarifa fija.</Text>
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
  tarifa: {
    marginTop: 'auto',
    paddingTop: espacio.xxl,
    paddingBottom: espacio.sm,
  },
});
