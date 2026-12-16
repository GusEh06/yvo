/** Claves públicas. Vacías: mapa del sistema en nativo y teselas en la web. */
export function claveMapas() {
  return process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? '';
}

export function claveMapasAndroid() {
  return process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY?.trim() || claveMapas();
}

export function claveMapasIos() {
  return process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY?.trim() || claveMapas();
}

export function idMapa() {
  return process.env.EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID?.trim() ?? '';
}

/**
 * Google Maps solo con la clave de la plataforma (la de Android y la de iOS son del Maps SDK,
 * otra distinta de la clave web). Sin clave, en Expo Go o en la web queda el mapa de respaldo.
 */
export function usarGoogle(plataforma: string, enExpoGo: boolean) {
  if (enExpoGo || plataforma === 'web') return false;
  const clave = plataforma === 'ios' ? claveMapasIos() : claveMapasAndroid();
  return clave !== '';
}
