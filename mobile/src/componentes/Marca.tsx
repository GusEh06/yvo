import { Image } from 'react-native';

type Props = {
  tamano?: number;
};

export function Marca({ tamano = 42 }: Props) {
  return (
    <Image
      accessibilityLabel="yvo"
      source={require('../../assets/marca/yvo-d.png')}
      style={{ width: tamano, height: tamano }}
    />
  );
}
