import * as Linking from 'expo-linking';

export function enlaceHttps(token: string) {
  return `https://yvo.pa/r/${token}`;
}

export function enlaceEsquema(token: string) {
  return `yvo://rastreo/${token}`;
}

export function enlaceActual(id: string) {
  return Linking.createURL(`seguimiento/${id}`);
}
