import { colores, fuente } from '@/tema/tokens';

import { Text, type TextStyle } from 'react-native';

type Props = {
  tamano?: number;
  color?: string;
};

export function Marca({ tamano = 42, color = colores.magenta }: Props) {
  const estilo: TextStyle = {
    fontFamily: fuente.negrita,
    fontSize: tamano,
    lineHeight: tamano + 6,
    letterSpacing: tamano * -0.035,
    color,
  };
  return <Text style={estilo}>yvo</Text>;
}
