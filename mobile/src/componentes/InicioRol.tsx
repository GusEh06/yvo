import { Acento, EstadoCargando, EstadoError, EstadoVacio } from '@/componentes/Estados';
import { Boton } from '@/componentes/Boton';
import { Marca } from '@/componentes/Marca';
import { Pantalla } from '@/componentes/Pantalla';
import { cliente, type Rol, type Sesion } from '@/datos';
import { useEnvios, useSesion } from '@/datos/hooks';
import { espacio, tipo } from '@/tema/tokens';

import { Redirect, router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

type Props = {
  rol: Rol;
  saludo: (sesion: Sesion) => string;
  apoyo: (sesion: Sesion) => string;
  seccion: string;
  frase: (cantidad: number) => string;
  vacioTitulo: string;
  vacioDetalle: string;
};

export function InicioRol({ rol, saludo, apoyo, seccion, frase, vacioTitulo, vacioDetalle }: Props) {
  const sesion = useSesion();
  const { envios, estado, error, recargar } = useEnvios();

  if (!sesion || sesion.rol !== rol) {
    return <Redirect href="/" />;
  }

  async function cambiar() {
    await cliente.salir();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <Pantalla scroll>
      <View style={estilos.cuerpo}>
        <Marca tamano={32} />
        <Text style={[tipo.titulo, estilos.saludo]}>{saludo(sesion)}</Text>
        <Text style={[tipo.secundario, estilos.apoyo]}>{apoyo(sesion)}</Text>
        <View style={estilos.seccion}>
          <Acento titulo={seccion}>
            {estado === 'cargando' ? <EstadoCargando mensaje="Estoy mirando tus envíos." /> : null}
            {estado === 'error' ? (
              <EstadoError
                titulo="No pude cargarlos"
                detalle={error ?? 'Revisa la conexión e inténtalo otra vez.'}
                onReintentar={() => void recargar()}
              />
            ) : null}
            {estado === 'listo' && envios.length === 0 ? (
              <EstadoVacio titulo={vacioTitulo} detalle={vacioDetalle} />
            ) : null}
            {estado === 'listo' && envios.length > 0 ? <Text style={tipo.cuerpo}>{frase(envios.length)}</Text> : null}
          </Acento>
        </View>
        <View style={estilos.accion}>
          <Boton etiqueta="Cambiar de rol" variante="texto" onPress={() => void cambiar()} />
        </View>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  cuerpo: {
    flexGrow: 1,
    paddingHorizontal: espacio.xl,
    paddingTop: espacio.lg,
    paddingBottom: espacio.lg,
  },
  saludo: {
    marginTop: espacio.xxl,
  },
  apoyo: {
    marginTop: espacio.sm,
  },
  seccion: {
    marginTop: espacio.xxxl,
  },
  accion: {
    marginTop: espacio.xxxl,
  },
});
