import { usarGoogle } from './config';

const NOMBRES = [
  'EXPO_PUBLIC_GOOGLE_MAPS_API_KEY',
  'EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY',
  'EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY',
] as const;

describe('usarGoogle', () => {
  const previo: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const nombre of NOMBRES) {
      previo[nombre] = process.env[nombre];
      delete process.env[nombre];
    }
  });

  afterEach(() => {
    for (const nombre of NOMBRES) {
      if (previo[nombre] === undefined) delete process.env[nombre];
      else process.env[nombre] = previo[nombre];
    }
  });

  it('sin ninguna clave cae al mapa del sistema', () => {
    expect(usarGoogle('android', false)).toBe(false);
    expect(usarGoogle('ios', false)).toBe(false);
  });

  it('con la clave de cada plataforma usa Google', () => {
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY = 'clave-de-prueba-android';
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY = 'clave-de-prueba-ios';
    expect(usarGoogle('android', false)).toBe(true);
    expect(usarGoogle('ios', false)).toBe(true);
  });

  it('la clave de Android no vale para iOS ni al revés', () => {
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY = 'clave-de-prueba-android';
    expect(usarGoogle('android', false)).toBe(true);
    expect(usarGoogle('ios', false)).toBe(false);
  });

  it('la clave general sirve de respaldo para las dos', () => {
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY = 'clave-de-prueba';
    expect(usarGoogle('android', false)).toBe(true);
    expect(usarGoogle('ios', false)).toBe(true);
  });

  it('en Expo Go y en la web no se pide Google aunque haya clave', () => {
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY = 'clave-de-prueba';
    expect(usarGoogle('android', true)).toBe(false);
    expect(usarGoogle('web', false)).toBe(false);
  });
});
