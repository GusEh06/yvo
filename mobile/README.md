# Yvo móvil

App de envíos a tarifa fija para Ciudad de Panamá. Este paquete es el scaffold (Expo SDK 58, TypeScript, Expo Router): paleta, tipografía, entrada por rol y capa de datos en memoria.

## Correr

```bash
cd mobile
npm install
npm test
npx expo start
```

En la web: `npx expo start --web`.

Al abrir, eliges repartidor (Luis González), persona (Andrea Vargas) o negocio (Panadería Donde Chela). No hay contraseña: es el ingreso de la demo.

## Datos

`EXPO_PUBLIC_USE_MOCKS=true` (el valor de `.env.example`, y también si la variable no está) usa los fixtures de `src/datos/mock.ts`. `false` usa `src/datos/http.ts` contra `EXPO_PUBLIC_API_URL` (por defecto `http://localhost:3000`). La interfaz es la misma. Los estados del envío siguen el vocabulario del backend: `creado`, `asignado`, `aceptado`, `recogido`, `en_camino`, `entregado`, `cancelado`.

Copia `.env.example` a `.env`. No subas `.env`.

## Mapas

```bash
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=
EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY=
EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY=
EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID=
```

Sin clave la app abre igual. En Expo Go usa el proveedor de mapas del sistema. En un development build, la clave de Android o iOS (o la clave única) se inyecta con el plugin de `react-native-maps` y el Map ID se pasa a `googleMapId`.

## Repartidor y simulador

Entra como Luis. La entrega de Ana (YVO-1048, PIN 4821) se acepta, se recoge con foto y solo entonces pasa a en camino. El botón «Simular el recorrido» y la pantalla de simulación (mantén pulsada la marca yvo) mandan posiciones por el mismo camino que el GPS. No se puede saltar la foto ni el PIN.

Deep links: `yvo://seguimiento/env_ana` y `https://yvo.pa/seguimiento/env_ana`. En Expo Go el mensaje de WhatsApp también incluye el enlace que abre la sesión actual.

```bash
npm run comprobar:simulador
npm run simular -- --pasos 5 --intervalo 0
```

`npm run simular` camina la ruta Obarrio → Costa del Este e imprime cada posición. Con `YVO_POSICION_URL` hace POST de ese JSON.
