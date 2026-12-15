import { usarMocks } from '@/datos';

import * as Location from 'expo-location';

/** En la demo con mocks no hace falta GPS. Contra el API, la foto sale con lat y lng. */
export async function puntoParaFoto(respaldo: { lat: number; lng: number }) {
  if (usarMocks()) return undefined;
  try {
    const permiso = await Location.requestForegroundPermissionsAsync();
    if (!permiso.granted) return respaldo;
    const aqui = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: aqui.coords.latitude, lng: aqui.coords.longitude };
  } catch {
    return respaldo;
  }
}
