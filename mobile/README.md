# Móvil

Cliente de Asiscode 3. Todavía no hay aplicación en esta rama.

Stack, cuando se arme: Expo. Persona, negocio y repartidor. El botón del simulador llama a la API; el recorrido lo anima el servidor.

```bash
cd mobile
npm install
npx expo start
```

`EXPO_PUBLIC_USE_MOCKS=true` es el defecto: la app lee [docs/mocks/](../docs/mocks/README.md). La ruta de demostración es [ruta-simulador-panama.json](../docs/mocks/ruta-simulador-panama.json). Las claves están en [docs/api-keys-setup.md](../docs/api-keys-setup.md). El contrato es [specs/api.md](../specs/api.md).
