import type { ExpoConfig } from 'expo/config';

/**
 * Claves públicas, nunca secretos. Sin clave la app sigue en Expo Go
 * con el proveedor de mapas del sistema (y teselas en la web).
 * Nombres alineados con docs/api-keys-setup.md.
 */
const claveMapas = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? '';
const claveAndroid = process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY?.trim() || claveMapas;
const claveIos = process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY?.trim() || claveMapas;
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
  [
    'expo-camera',
    {
      cameraPermission: 'Yvo usa la cámara para fotografiar el paquete al recogerlo y al entregarlo.',
      microphonePermission: false,
      recordAudioAndroid: false,
      barcodeScannerEnabled: false,
    },
  ],
  [
    'expo-image-picker',
    {
      photosPermission: 'Yvo usa una foto de tu galería si prefieres no tomar una nueva.',
      cameraPermission: 'Yvo usa la cámara para fotografiar el paquete al recogerlo y al entregarlo.',
      microphonePermission: false,
    },
  ],
  [
    'expo-location',
    {
      locationWhenInUsePermission:
        'Yvo comparte tu ubicación mientras vas en camino, para que quien recibe pueda seguir el envío.',
    },
  ],
];

if (claveAndroid || claveIos) {
  plugins.push([
    'react-native-maps',
    {
      androidGoogleMapsApiKey: claveAndroid,
      iosGoogleMapsApiKey: claveIos,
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
    ...(claveIos ? { config: { googleMapsApiKey: claveIos } } : {}),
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
    ...(claveAndroid ? { config: { googleMaps: { apiKey: claveAndroid } } } : {}),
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
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000',
    useMocks: process.env.EXPO_PUBLIC_USE_MOCKS ?? 'true',
    googleMapsApiKey: claveMapas,
    googleMapsAndroidKey: claveAndroid,
    googleMapsIosKey: claveIos,
    googleMapsMapId: idMapa,
  },
};

export default { expo: config };
