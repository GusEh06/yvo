import { Boton } from '@/componentes/Boton';
import { Mapa } from '@/componentes/Mapa';
import { Pantalla } from '@/componentes/Pantalla';
import { Volver } from '@/componentes/Volver';
import { useEnvios, useSeguimiento, usarMocks } from '@/datos';
import { indiceCercano } from '@/mapa/geometria';
import { RUTA_DEMO_ID, rutaDemo } from '@/mapa/ruta';
import { useSimulador } from '@/mapa/usarSimulador';
import { colores, espacio, tipo } from '@/tema/tokens';

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function Simulador() {
  const conMocks = usarMocks();
  const { envio: envioParam } = useLocalSearchParams<{ envio?: string }>();
  const { envios } = useEnvios();
  // Con el API real el servidor simula un envío confirmado: el que llega por parámetro o el primero que haya.
  const sinRepartidor = envios.find((item) => item.estado === 'confirmado' || item.estado === 'asignado');
  const envioId = conMocks ? RUTA_DEMO_ID : (envioParam ?? sinRepartidor?.id ?? RUTA_DEMO_ID);
  const { datos } = useSeguimiento(envioId);
  const enCamino = datos?.envio.estado === 'en_camino';
  const puedeSimular = conMocks ? enCamino : Boolean(envioParam ?? sinRepartidor);
  const [activo, setActivo] = useState(false);
  const [rapido, setRapido] = useState(true);
  const { indice, total, terminado, fallo } = useSimulador({ envioId, activo: activo && puedeSimular, rapido });
  const posicion = datos?.posicion;
  const centro = posicion ?? rutaDemo.puntos[0];
  const recorrido = posicion ? rutaDemo.puntos.slice(0, indiceCercano(rutaDemo.puntos, posicion) + 1) : undefined;

  return (
    <Pantalla scroll>
      <View style={estilos.margen}>
        <Volver />
        <Text style={tipo.titulo}>Simulación</Text>
        <Text style={[tipo.secundario, estilos.texto]}>
          El recorrido de demostración sale de Obarrio, baja por El Cangrejo y Bella Vista, y llega al Casco Antiguo.
        </Text>
        <View style={estilos.mapa}>
          <Mapa
            centro={centro}
            zoom={posicion ? 14 : 12}
            ruta={rutaDemo.puntos}
            recorrido={recorrido}
            marcador={posicion ? { lat: posicion.lat, lng: posicion.lng, rumbo: posicion.rumbo } : { ...rutaDemo.puntos[0], rumbo: 0 }}
            origen={rutaDemo.puntos[0]}
            destino={rutaDemo.puntos[rutaDemo.puntos.length - 1]}
          />
        </View>
        {!conMocks ? (
          <Text style={fallo ? estilos.fallo : tipo.cuerpo}>
            {fallo ??
              (puedeSimular
                ? activo
                  ? 'El servidor ya está moviendo al repartidor. Mira el seguimiento.'
                  : 'El servidor acepta el envío, sube la foto de recogida y manda cada punto de la ruta.'
                : 'Confirma un envío desde una cuenta de persona o negocio y vuelve aquí.')}
          </Text>
        ) : enCamino ? (
          <Text style={tipo.secundario}>
            {terminado ? 'Llegó al Casco Antiguo.' : activo ? `Va por el punto ${indice + 1} de ${total}.` : 'Lista para caminar la ruta.'}
          </Text>
        ) : (
          <Text style={tipo.cuerpo}>
            Primero acepta la entrega de Ana, toma la foto de recogida y sal con el paquete. El simulador solo manda posiciones cuando el envío ya va en camino.
          </Text>
        )}
        <Boton
          etiqueta={activo ? 'Pausar' : 'Empezar simulación'}
          onPress={() => setActivo((valor) => !valor)}
          deshabilitado={!puedeSimular}
        />
        {conMocks ? (
          <Boton etiqueta={rapido ? 'Ir a ritmo de calle' : 'Ir más rápido'} variante="texto" onPress={() => setRapido((valor) => !valor)} />
        ) : null}
        <Boton etiqueta="Abrir el seguimiento" variante="secundario" onPress={() => router.push({ pathname: '/seguimiento/[id]', params: { id: envioId } })} />
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  margen: { paddingHorizontal: espacio.xl, paddingBottom: espacio.xxl, gap: espacio.md },
  texto: { marginTop: espacio.sm },
  fallo: { ...tipo.secundario, color: colores.magenta },
  mapa: { height: 320, borderRadius: 18, overflow: 'hidden', marginTop: espacio.md },
});
