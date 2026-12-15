import type { ExpoConfig } from 'expo/config';

/**
 * La clave de Google Maps y el Map ID no viven en el repo.
 * Cuando existan, se leen de EXPO_PUBLIC_GOOGLE_MAPS_API_KEY y
 * EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID. Sin ellas la app sigue en Expo Go
 * con el proveedor de mapas por defecto (y teselas en la web).
 */
const claveMapas = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? '';
const idMapa = process.env.EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID?.trim() ?? '';

const plugins: ExpoConfig['plugins'] = [
  'expo-router',
  'expo-font',
  'expo-status-bar',
  [
    'expo-splash-screen',
    {
      backgroundColor: '#FFF4F7',
      image: './assets/splash-icon.png',
      imageWidth: 160,
    },
  ],
];

if (claveMapas) {
  plugins.push([
    'react-native-maps',
    {
      androidGoogleMapsApiKey: claveMapas,
      iosGoogleMapsApiKey: claveMapas,
    },
  ]);
}

const config: ExpoConfig = {
  name: 'Yvo',
  slug: 'yvo',
  scheme: 'yvo',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  backgroundColor: '#FFF4F7',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'pa.yvo.app',
    associatedDomains: ['applinks:yvo.pa'],
    infoPlist: {
      NSCameraUsageDescription:
        'Yvo usa la cámara para fotografiar el paquete al recogerlo y al entregarlo.',
      NSPhotoLibraryUsageDescription:
        'Yvo usa una foto de tu galería si prefieres no tomar una nueva.',
      NSLocationWhenInUseUsageDescription:
        'Yvo comparte tu ubicación mientras vas en camino, para que quien recibe pueda seguir el envío.',
    },
  },
  android: {
    package: 'pa.yvo.app',
    predictiveBackGestureEnabled: false,
    adaptiveIcon: {
      backgroundColor: '#E8317F',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'CAMERA'],
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [
          {
            scheme: 'https',
            host: 'yvo.pa',
            pathPrefix: '/seguimiento',
          },
        ],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  web: {
    favicon: './assets/favicon.png',
    bundler: 'metro',
    output: 'single',
  },
  plugins,
  experiments: {
    typedRoutes: true,
  },
  extra: {
    googleMapsApiKey: claveMapas,
    googleMapsMapId: idMapa,
  },
};

export default { expo: config };
