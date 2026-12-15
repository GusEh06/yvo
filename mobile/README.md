# Yvo móvil

App de envíos a tarifa fija para Ciudad de Panamá. Expo SDK 58, TypeScript y Expo Router. Persona, negocio y repartidor.

## Correr

```bash
cd mobile
npm install
npm test
npx expo start
```

En la web: `npx expo start --web`.

Al abrir, eliges repartidor (Ricardo Vega), persona (María Delgado) o negocio (Ana Pérez). No hay contraseña: es el ingreso de la demo.

## Datos

`EXPO_PUBLIC_USE_MOCKS=true` (el defecto, también si la variable no está) usa los cuerpos de [docs/mocks/](../docs/mocks/README.md). `false` llama a `EXPO_PUBLIC_API_URL` (por defecto `http://localhost:3000`) con el prefijo `/api/v1`. El contrato es [specs/api.md](../specs/api.md). Las claves están en [docs/api-keys-setup.md](../docs/api-keys-setup.md). No subas `.env`.

La foto de recogida es obligatoria. La única secuencia del repartidor es `aceptado` → `recogido` → `en_camino` → `entregado` (PIN y foto). El envío de demostración que ya va en camino es `YVO-4K7M`; el PIN de esa demo, que no viaja en el JSON, es `4821`.

## Mapas

```bash
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=
EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY=
EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY=
EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID=
```

Sin Map ID el mapa dibuja la polilínea de [ruta-simulador-panama.json](../docs/mocks/ruta-simulador-panama.json). En Expo Go, sin clave, se usa el proveedor del sistema.

## Repartidor

Entra como Ricardo Vega, que lleva `YVO-4K7M` con el PIN `4821`. Acepta, toma la foto de recogida y solo entonces sales a la ruta. El botón «Simular el recorrido» manda posiciones por el mismo camino que el GPS. No se puede saltar la foto ni el PIN.

El seguimiento público es `yvo://rastreo/{token}` y `https://yvo.pa/r/{token}`.

```bash
npm run comprobar:simulador
npm run simular -- --pasos 5 --intervalo 0
```
