import * as Location from 'expo-location';

import { puntoParaFoto } from './punto';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const permiso = Location.requestForegroundPermissionsAsync as jest.Mock;
const posicion = Location.getCurrentPositionAsync as jest.Mock;

describe('punto de la foto', () => {
  const original = process.env.EXPO_PUBLIC_USE_MOCKS;

  afterEach(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_USE_MOCKS;
    else process.env.EXPO_PUBLIC_USE_MOCKS = original;
    permiso.mockReset();
    posicion.mockReset();
  });

  it('no pide GPS cuando la demo usa mocks', async () => {
    delete process.env.EXPO_PUBLIC_USE_MOCKS;
    await expect(puntoParaFoto()).resolves.toBeUndefined();
    expect(permiso).not.toHaveBeenCalled();
  });

  it('bloquea la foto si niegas el permiso y no inventa coordenadas', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = 'false';
    permiso.mockResolvedValue({ granted: false });
    await expect(puntoParaFoto()).rejects.toThrow('Necesito el GPS de tu celular');
    expect(posicion).not.toHaveBeenCalled();
  });

  it('bloquea la foto si el GPS falla', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = 'false';
    permiso.mockResolvedValue({ granted: true });
    posicion.mockRejectedValue(new Error('timeout'));
    await expect(puntoParaFoto()).rejects.toThrow('No pude leer tu ubicación');
  });

  it('devuelve la lectura real del celular', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = 'false';
    permiso.mockResolvedValue({ granted: true });
    posicion.mockResolvedValue({ coords: { latitude: 8.98, longitude: -79.52 } });
    await expect(puntoParaFoto()).resolves.toEqual({ lat: 8.98, lng: -79.52 });
  });
});
