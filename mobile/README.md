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

### Con el API real

Pon `EXPO_PUBLIC_USE_MOCKS=false` y en `EXPO_PUBLIC_API_URL` la IP de tu PC (en un celular físico no sirve `localhost`). La app entra con correo y contraseña (`POST /api/v1/auth/login`) o crea una cuenta de persona (`/auth/registro`). El token de acceso y el de actualización quedan en el almacén seguro del aparato (`expo-secure-store`); al vencer el acceso se renueva solo con `/auth/refresh`. Los errores siguen el sobre `{ error: { codigo, mensaje } }` y los GET se reintentan con espera creciente.

- **Repartidor**: ofertas, aceptar, recoger con foto (multipart), salir, subir la ubicación cada 4 a 15 s y entregar con PIN y foto.
- **Persona y negocio**: cotizar, crear, confirmar (el PIN se muestra una vez) y seguir el envío por el WebSocket `/api/v1/ws`. Si se corta, reconecta con espera de 1 a 15 s y vuelve a pedir el estado por REST.
- **Simulador**: el botón llama a `POST /api/v1/demo/simulador/iniciar` sobre un envío confirmado.
- **Enlace**: `yvo://rastreo/{token}` abre el seguimiento público, sin sesión.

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

### Mapa de Google

Con `EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY` y `EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY` (claves del Maps SDK, distintas de la clave web) y, si quieres el estilo de marca, `EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID`, los mapas usan Google. `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` sirve de respaldo para las dos plataformas. La línea de la ruta viene del backend (`GET /rastreo/{token}`): para que sea la de Google corre el API con `MAPS_PROVIDER=google` y su propia `GOOGLE_MAPS_SERVER_KEY`. Google no funciona en Expo Go: hace falta un development build (`npx expo run:android` o `npx expo run:ios`). Sin clave, en Expo Go y en la web queda el mapa de respaldo, así que la app nunca se bloquea por la clave.
