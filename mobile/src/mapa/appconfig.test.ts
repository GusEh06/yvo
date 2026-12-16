type Cfg = {
  ios?: { config?: { googleMapsApiKey?: string } };
  android?: { config?: { googleMaps?: { apiKey?: string } } };
  plugins?: unknown[];
  extra?: { googleMapsMapId?: string };
};

const NOMBRES = [
  'EXPO_PUBLIC_GOOGLE_MAPS_API_KEY',
  'EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY',
  'EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY',
  'EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID',
];

function cargar(env: Record<string, string>): Cfg {
  const previo: Record<string, string | undefined> = {};
  for (const nombre of NOMBRES) {
    previo[nombre] = process.env[nombre];
    delete process.env[nombre];
  }
  Object.assign(process.env, env);
  let cfg: Cfg = {};
  try {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      cfg = require('../../app.config').default.expo as Cfg;
    });
  } finally {
    for (const nombre of NOMBRES) {
      if (previo[nombre] === undefined) delete process.env[nombre];
      else process.env[nombre] = previo[nombre];
    }
  }
  return cfg;
}

function pluginMapas(cfg: Cfg) {
  return (cfg.plugins ?? []).find((p) => Array.isArray(p) && p[0] === 'react-native-maps') as [string, Record<string, string>] | undefined;
}

describe('app.config: Google Maps', () => {
  it('pone la clave de cada plataforma en android.config y ios.config', () => {
    const cfg = cargar({
      EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY: 'prueba-android',
      EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY: 'prueba-ios',
      EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID: 'mapa-de-prueba',
    });
    expect(cfg.android?.config?.googleMaps?.apiKey).toBe('prueba-android');
    expect(cfg.ios?.config?.googleMapsApiKey).toBe('prueba-ios');
    expect(cfg.extra?.googleMapsMapId).toBe('mapa-de-prueba');
    expect(pluginMapas(cfg)?.[1]).toEqual({ androidGoogleMapsApiKey: 'prueba-android', iosGoogleMapsApiKey: 'prueba-ios' });
  });

  it('la clave general vale para las dos si no hay una por plataforma', () => {
    const cfg = cargar({ EXPO_PUBLIC_GOOGLE_MAPS_API_KEY: 'prueba-general' });
    expect(cfg.android?.config?.googleMaps?.apiKey).toBe('prueba-general');
    expect(cfg.ios?.config?.googleMapsApiKey).toBe('prueba-general');
  });

  it('sin claves no agrega el plugin ni la configuración de Google', () => {
    const cfg = cargar({});
    expect(cfg.android?.config).toBeUndefined();
    expect(cfg.ios?.config).toBeUndefined();
    expect(pluginMapas(cfg)).toBeUndefined();
  });
});
