import * as Linking from 'expo-linking';

export function enlaceHttps(id: string) {
  return `https://yvo.pa/seguimiento/${id}`;
}

export function enlaceEsquema(id: string) {
  return `yvo://seguimiento/${id}`;
}

export function enlaceActual(id: string) {
  return Linking.createURL(`seguimiento/${id}`);
}
