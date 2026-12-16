import type { EstadoAvatar } from '@/mapa/avatar';
import { colores } from '@/tema/tokens';

import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

const nativo = Platform.OS !== 'web';

// La gota D de branding/avatar (yvo-avatar.svg), en su caja -8 -8 216 216.
const CUERPO = 'M173.5 26.5 L152.5 112.8 A54 54 0 1 1 87.2 47.5 Z';

const ASPECTO: Record<EstadoAvatar, { cuerpo: string; tinta: string; pulso: number; rebote: number; etiqueta: string }> = {
  enRoute: { cuerpo: colores.magenta, tinta: colores.berenjena, pulso: 2400, rebote: 520, etiqueta: 'Tu repartidor va en camino' },
  near: { cuerpo: colores.magenta, tinta: colores.berenjena, pulso: 1100, rebote: 340, etiqueta: 'Tu repartidor está llegando' },
  delivered: { cuerpo: colores.jade, tinta: '#0B1224', pulso: 1300, rebote: 0, etiqueta: 'Entregado' },
};

type Props = {
  estado: EstadoAvatar;
  /** Grados ya compensados (la punta mira al noreste). */
  giro?: number;
  tamano?: number;
  /** Sin animaciones en bucle (Reducir movimiento). */
  quieto?: boolean;
};

/**
 * El repartidor en el mapa: el avatar D que parpadea, rebota, tiene un anillo que late y gira
 * hacia donde va. Entregado cambia a jade y da un solo destello.
 */
export function AvatarRepartidor({ estado, giro = 0, tamano = 52, quieto = false }: Props) {
  const aspecto = ASPECTO[estado];
  const parpadeo = useState(() => new Animated.Value(1))[0];
  const rebote = useState(() => new Animated.Value(0))[0];
  const pulso = useState(() => new Animated.Value(0))[0];
  const giroAnimado = useState(() => new Animated.Value(giro))[0];

  useEffect(() => {
    Animated.timing(giroAnimado, { toValue: giro, duration: quieto ? 0 : 420, easing: Easing.out(Easing.cubic), useNativeDriver: nativo }).start();
  }, [giro, giroAnimado, quieto]);

  useEffect(() => {
    parpadeo.setValue(1);
    rebote.setValue(0);
    pulso.setValue(0);
    if (quieto) return;
    const bucles: Animated.CompositeAnimation[] = [];
    if (estado !== 'delivered') {
      bucles.push(
        Animated.loop(
          Animated.sequence([
            Animated.delay(2600),
            Animated.timing(parpadeo, { toValue: 0.1, duration: 90, useNativeDriver: nativo }),
            Animated.timing(parpadeo, { toValue: 1, duration: 120, useNativeDriver: nativo }),
          ]),
        ),
        Animated.loop(
          Animated.sequence([
            Animated.timing(rebote, { toValue: -tamano * 0.07, duration: aspecto.rebote, easing: Easing.out(Easing.quad), useNativeDriver: nativo }),
            Animated.timing(rebote, { toValue: 0, duration: aspecto.rebote, easing: Easing.in(Easing.quad), useNativeDriver: nativo }),
          ]),
        ),
        Animated.loop(Animated.timing(pulso, { toValue: 1, duration: aspecto.pulso, easing: Easing.out(Easing.cubic), useNativeDriver: nativo })),
      );
    } else {
      bucles.push(Animated.timing(pulso, { toValue: 1, duration: aspecto.pulso, easing: Easing.out(Easing.cubic), useNativeDriver: nativo }));
    }
    for (const bucle of bucles) bucle.start();
    return () => {
      for (const bucle of bucles) bucle.stop();
    };
  }, [aspecto.pulso, aspecto.rebote, estado, parpadeo, pulso, quieto, rebote, tamano]);

  const caja = tamano * 1.6;
  const rotar = giroAnimado.interpolate({ inputRange: [-3600, 3600], outputRange: ['-3600deg', '3600deg'] });
  const anillo = {
    width: tamano,
    height: tamano,
    borderRadius: tamano / 2,
    borderColor: aspecto.cuerpo,
    opacity: pulso.interpolate({ inputRange: [0, 1], outputRange: [quieto ? 0 : 0.55, 0] }),
    transform: [{ scale: pulso.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.6] }) }],
  };

  return (
    <View style={{ width: caja, height: caja, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="image" accessibilityLabel={aspecto.etiqueta}>
      <Animated.View pointerEvents="none" style={[estilos.anillo, anillo]} />
      <Animated.View style={{ width: tamano, height: tamano, transform: [{ translateY: rebote }, { rotate: rotar }] }}>
        <Svg width={tamano} height={tamano} viewBox="-8 -8 216 216">
          <Path d={CUERPO} fill={aspecto.cuerpo} stroke={aspecto.cuerpo} strokeWidth={16} strokeLinejoin="round" />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scaleY: parpadeo }] }]}>
          <Svg width={tamano} height={tamano} viewBox="-8 -8 216 216">
            {estado === 'delivered' ? (
              <>
                <Path d="M70.2 99.8 Q84.2 77.8 98.2 99.8" stroke={aspecto.tinta} strokeWidth={6} strokeLinecap="round" fill="none" />
                <Path d="M110.2 99.8 Q124.2 77.8 138.2 99.8" stroke={aspecto.tinta} strokeWidth={6} strokeLinecap="round" fill="none" />
              </>
            ) : (
              <>
                <Ellipse cx={84.24} cy={93.76} rx={15} ry={20} fill={colores.blanco} />
                <Ellipse cx={124.24} cy={93.76} rx={15} ry={20} fill={colores.blanco} />
                <Circle cx={86.24} cy={91.76} r={8.5} fill={aspecto.tinta} />
                <Circle cx={126.24} cy={91.76} r={8.5} fill={aspecto.tinta} />
                <Circle cx={83.44} cy={88.56} r={2.6} fill={colores.blanco} />
                <Circle cx={123.44} cy={88.56} r={2.6} fill={colores.blanco} />
              </>
            )}
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const estilos = StyleSheet.create({
  anillo: { position: 'absolute', borderWidth: 3 },
});
