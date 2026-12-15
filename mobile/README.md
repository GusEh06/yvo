# Yvo móvil

App de envíos a tarifa fija para Ciudad de Panamá. Este paquete es el scaffold (Expo SDK 58, TypeScript, Expo Router): paleta, tipografía, entrada por rol y capa de datos en memoria.

## Correr

```bash
cd mobile
npm install
npx expo start
```

En la web: `npx expo start --web`.

Al abrir, eliges repartidor (Luis González), persona (Andrea Vargas) o negocio (Panadería Donde Chela). No hay contraseña: es el ingreso de la demo.

## Datos

`src/datos/contrato.ts` define la interfaz. `src/datos/mock.ts` la implementa con fixtures de Obarrio, El Cangrejo, Punta Pacífica y Costa del Este. Cuando exista `specs/api.md`, el cambio es un cliente HTTP con la misma interfaz.

## Mapas

Copia `.env.example` a `.env` y completa, sin commitear `.env`:

```bash
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=
EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID=
```

Sin esas variables la app igual abre. En Expo Go usa el proveedor de mapas del sistema. En un development build, la clave se inyecta con el plugin de `react-native-maps` y el Map ID se pasa a `googleMapId`.
