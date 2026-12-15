import { EstadoCargando, EstadoError, EstadoVacio } from '@/componentes/Estados';
import { Marca } from '@/componentes/Marca';
import { Pantalla } from '@/componentes/Pantalla';
import { cliente, useEnvios, useSesion, type Envio } from '@/datos';
import { esPendiente, fraseEstado, fraseLugar } from '@/lib/envio';
import { colores, espacio, radio, tipo } from '@/tema/tokens';

import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

export default function ListaRepartidor() {
  const sesion = useSesion();
  const { envios, estado, error, recargar } = useEnvios();
  const [filtro, setFiltro] = useState<'hacer' | 'hechas'>('hacer');

  if (!sesion || sesion.rol !== 'repartidor') return <Redirect href="/" />;

  const visibles = envios.filter((envio) => (filtro === 'hacer' ? esPendiente(envio.estado) : !esPendiente(envio.estado)));
  const cargando = estado === 'cargando' && envios.length === 0;

  return (
    <Pantalla
      scroll
      alRefrescar={<RefreshControl refreshing={estado === 'cargando' && envios.length > 0} onRefresh={() => void recargar()} tintColor={colores.magenta} />}
      contenidoStyle={{ paddingHorizontal: espacio.xl, paddingTop: espacio.lg }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Simulación de ruta"
        delayLongPress={500}
        onLongPress={() => router.push('/simulador')}
      >
        <Marca tamano={32} />
      </Pressable>
      <Text style={[tipo.titulo, estilos.saludo]}>Hola, {sesion.nombre.split(' ')[0]}</Text>
      <Text style={[tipo.secundario, estilos.apoyo]}>{sesion.detalle}</Text>

      <View style={estilos.filtros}>
        <Filtro activo={filtro === 'hacer'} etiqueta="Por hacer" onPress={() => setFiltro('hacer')} />
        <Filtro activo={filtro === 'hechas'} etiqueta="Hechas" onPress={() => setFiltro('hechas')} />
      </View>

      {cargando ? <EstadoCargando mensaje="Estoy mirando tus entregas." /> : null}
      {estado === 'error' && envios.length === 0 ? (
        <EstadoError titulo="No pude cargar tus entregas" detalle={error ?? 'Inténtalo otra vez.'} onReintentar={() => void recargar()} />
      ) : null}
      {estado !== 'cargando' && estado !== 'error' && visibles.length === 0 ? (
        <EstadoVacio
          titulo={filtro === 'hacer' ? 'No tienes entregas pendientes' : 'Todavía no cierras ninguna'}
          detalle={
            filtro === 'hacer'
              ? 'Cuando te asignen una, aparece en esta lista.'
              : 'Las que entregues quedan guardadas aquí.'
          }
        />
      ) : null}
      {visibles.length > 0 ? (
        <View style={estilos.lista}>
          {visibles.map((envio, indice) => (
            <Fila key={envio.id} envio={envio} ultima={indice === visibles.length - 1} />
          ))}
        </View>
      ) : null}
    </Pantalla>
  );
}

function Filtro({ activo, etiqueta, onPress }: { activo: boolean; etiqueta: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={estilos.filtro}>
      <Text style={activo ? tipo.cuerpoFuerte : tipo.secundario}>{etiqueta}</Text>
      <View style={[estilos.subrayado, activo && estilos.subrayadoActivo]} />
    </Pressable>
  );
}

function Fila({ envio, ultima }: { envio: Envio; ultima: boolean }) {
  const enCamino = envio.estado === 'en_camino';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/repartidor/tarea/[id]', params: { id: envio.id } })}
      style={[estilos.fila, !ultima && estilos.filaBorde]}
    >
      <View style={estilos.filaTexto}>
        <Text style={tipo.cuerpoFuerte}>{envio.destinatario.nombre}</Text>
        <Text style={tipo.secundario}>
          {envio.entrega.direccion.includes(envio.entrega.barrio) ? envio.entrega.direccion : fraseLugar(envio.entrega)}
        </Text>
        <View style={estilos.estado}>
          {enCamino ? <View style={estilos.punto} /> : null}
          <Text style={[tipo.cuerpo, enCamino && estilos.enCamino]}>{fraseEstado(envio.estado)}</Text>
        </View>
      </View>
      <Text style={tipo.secundario}>{envio.codigo}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  saludo: { marginTop: espacio.xxl },
  apoyo: { marginTop: espacio.sm },
  filtros: { flexDirection: 'row', gap: espacio.xl, marginTop: espacio.xxl },
  filtro: { paddingVertical: espacio.sm },
  subrayado: { height: 3, marginTop: espacio.sm, borderRadius: 2 },
  subrayadoActivo: { backgroundColor: colores.naranja },
  lista: {
    marginTop: espacio.lg,
    backgroundColor: colores.blanco,
    borderRadius: radio.fila,
    borderWidth: 1,
    borderColor: colores.linea,
    overflow: 'hidden',
  },
  fila: { flexDirection: 'row', gap: espacio.md, padding: espacio.lg, alignItems: 'flex-start' },
  filaBorde: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colores.linea },
  filaTexto: { flex: 1, gap: 4 },
  estado: { flexDirection: 'row', alignItems: 'center', gap: espacio.sm, marginTop: 2 },
  punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: colores.jade },
  enCamino: { color: colores.jadeTexto },
});
