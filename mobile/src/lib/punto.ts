import { usarMocks } from '@/datos';

import * as Location from 'expo-location';

const SIN_PERMISO = 'Necesito el GPS de tu celular para registrar la foto. Actívalo y vuelve a intentar.';
const SIN_LECTURA = 'No pude leer tu ubicación. Espera un momento y vuelve a intentar.';

/**
 * En la demo con mocks no hace falta GPS. Contra el API, la foto exige una
 * lectura real: si no hay permiso o el GPS falla, la acción se detiene.
 */
export async function puntoParaFoto(): Promise<{ lat: number; lng: number } | undefined> {
  if (usarMocks()) return undefined;
  const permiso = await Location.requestForegroundPermissionsAsync();
  if (!permiso.granted) throw new Error(SIN_PERMISO);
  try {
    const aqui = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const { latitude, longitude } = aqui.coords;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error(SIN_LECTURA);
    return { lat: latitude, lng: longitude };
  } catch (error) {
    if (error instanceof Error && (error.message === SIN_PERMISO || error.message === SIN_LECTURA)) throw error;
    throw new Error(SIN_LECTURA);
  }
}
