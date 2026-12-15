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
