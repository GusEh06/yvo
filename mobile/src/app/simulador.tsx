import { Boton } from '@/componentes/Boton';
import { Mapa } from '@/componentes/Mapa';
import { Pantalla } from '@/componentes/Pantalla';
import { Volver } from '@/componentes/Volver';
import { useSeguimiento } from '@/datos';
import { indiceCercano } from '@/mapa/geometria';
import { RUTA_DEMO_ID, rutaDemo } from '@/mapa/ruta';
import { useSimulador } from '@/mapa/usarSimulador';
import { espacio, tipo } from '@/tema/tokens';

import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function Simulador() {
  const { datos } = useSeguimiento(RUTA_DEMO_ID);
  const enCamino = datos?.envio.estado === 'en_camino';
  const [activo, setActivo] = useState(false);
  const [rapido, setRapido] = useState(true);
  const { indice, total, terminado } = useSimulador({ envioId: RUTA_DEMO_ID, activo: activo && enCamino, rapido });
  const posicion = datos?.posicion;
  const centro = posicion ?? rutaDemo.puntos[0];
  const recorrido = posicion ? rutaDemo.puntos.slice(0, indiceCercano(rutaDemo.puntos, posicion) + 1) : undefined;

  return (
    <Pantalla scroll>
      <View style={estilos.margen}>
        <Volver />
        <Text style={tipo.titulo}>Simulación</Text>
        <Text style={[tipo.secundario, estilos.texto]}>
          El recorrido de Ana sale por Avenida Central España, en Obarrio, baja por Calle Moisés Levy y toma el Corredor Sur hasta Town Center, en Costa del Este.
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
        {enCamino ? (
          <Text style={tipo.secundario}>
            {terminado ? 'Llegó a Costa del Este.' : activo ? `Va por el punto ${indice + 1} de ${total}.` : 'Lista para caminar la ruta.'}
          </Text>
        ) : (
          <Text style={tipo.cuerpo}>
            Primero acepta la entrega de Ana, toma la foto de recogida y sal con el paquete. El simulador solo manda posiciones cuando el envío ya va en camino.
          </Text>
        )}
        <Boton
          etiqueta={activo ? 'Pausar' : 'Empezar simulación'}
          onPress={() => setActivo((valor) => !valor)}
          deshabilitado={!enCamino}
        />
        <Boton etiqueta={rapido ? 'Ir a ritmo de calle' : 'Ir más rápido'} variante="texto" onPress={() => setRapido((valor) => !valor)} />
        <Boton etiqueta="Abrir el seguimiento" variante="secundario" onPress={() => router.push({ pathname: '/seguimiento/[id]', params: { id: RUTA_DEMO_ID } })} />
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  margen: { paddingHorizontal: espacio.xl, paddingBottom: espacio.xxl, gap: espacio.md },
  texto: { marginTop: espacio.sm },
  mapa: { height: 320, borderRadius: 18, overflow: 'hidden', marginTop: espacio.md },
});
