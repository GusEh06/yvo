import { colores } from '@/tema/tokens';

import Svg, { Circle, Path } from 'react-native-svg';

type Nombre = 'atras' | 'adelante' | 'camara' | 'pin' | 'paquete' | 'check';

type Props = {
  nombre: Nombre;
  color?: string;
  tamano?: number;
};

export function Icono({ nombre, color = colores.berenjena, tamano = 24 }: Props) {
  const comunes = {
    width: tamano,
    height: tamano,
    viewBox: '0 0 24 24',
    fill: 'none' as const,
  };
  const trazo = {
    stroke: color,
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  if (nombre === 'atras') {
    return (
      <Svg {...comunes}>
        <Path d="M14.5 5.5 L8 12 l6.5 6.5" {...trazo} />
      </Svg>
    );
  }
  if (nombre === 'adelante') {
    return (
      <Svg {...comunes}>
        <Path d="M9.5 5.5 L16 12 l-6.5 6.5" {...trazo} />
      </Svg>
    );
  }
  if (nombre === 'camara') {
    return (
      <Svg {...comunes}>
        <Path d="M8 8.5 h1.2 l1.1-1.7 h3.4 l1.1 1.7 H16 a2 2 0 0 1 2 2 v6 a2 2 0 0 1-2 2 H8 a2 2 0 0 1-2-2 v-6 a2 2 0 0 1 2-2z" {...trazo} />
        <Circle cx="12" cy="13.2" r="2.4" {...trazo} />
      </Svg>
    );
  }
  if (nombre === 'pin') {
    return (
      <Svg {...comunes}>
        <Path d="M12 20.5 s6-5.1 6-9.2 a6 6 0 1 0-12 0 c0 4.1 6 9.2 6 9.2z" {...trazo} />
        <Circle cx="12" cy="11.2" r="1.8" {...trazo} />
      </Svg>
    );
  }
  if (nombre === 'paquete') {
    return (
      <Svg {...comunes}>
        <Path d="M4 8.2 l8-3.2 8 3.2-8 3.2-8-3.2z" {...trazo} />
        <Path d="M4 8.2 V16 l8 3.2 V11.4" {...trazo} />
        <Path d="M20 8.2 V16 l-8 3.2" {...trazo} />
        <Path d="M12 11.4 V5" {...trazo} />
      </Svg>
    );
  }
  return (
    <Svg {...comunes}>
      <Circle cx="12" cy="12" r="8" {...trazo} />
      <Path d="M8.2 12.2 l2.4 2.4 5.2-5.4" {...trazo} />
    </Svg>
  );
}
