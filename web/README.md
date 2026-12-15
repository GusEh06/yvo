# Yvo web

Aplicación de envíos a tarifa fija dentro de Ciudad de Panamá. Corre sola, con datos de muestra, sin llaves.

## Cómo correrlo

```bash
cd web
npm install
npm run dev
```

Abre `http://localhost:5173`.

```bash
npm run lint
npm run build
```

`web/.env.example` lo trae la guía de claves (PR #30). Cópialo a `web/.env.local` solo si vas a cambiar el modo. Sin ese archivo, `VITE_USE_MOCKS` se toma como `true`.

## Variables

Son las de esa guía.

| Variable | Uso |
| --- | --- |
| `VITE_API_URL` | Base del backend. Por defecto `http://localhost:3000` |
| `VITE_USE_MOCKS` | `true` (por defecto) usa datos locales. `false` llama al API |
| `VITE_GOOGLE_MAPS_API_KEY` | Junto con el Map ID, el mapa usa Google Maps |
| `VITE_GOOGLE_MAPS_MAP_ID` | Map ID de Google Maps |
| `VITE_STRIPE_PUBLISHABLE_KEY` | Clave publicable de Stripe, cuando haya pago |

Si no hay llave de mapas, el mapa es Leaflet con teselas de CARTO / OpenStreetMap. El WebSocket del seguimiento real sale de `VITE_API_URL`: cambia el protocolo (`http` a `ws`, `https` a `wss`) y conserva la ruta base, así que `https://host/yvo` habla con `wss://host/yvo`. El módulo del mock solo se carga si `VITE_USE_MOCKS` no es `false`.

Los colores son una copia de `branding/tokens/yvo-tokens.css` en `src/brand/yvo-tokens.css`. El avatar es la copia de `branding/avatar/YvoAvatar.tsx`. El contrato está en `specs/api.md`. No hay `web/.env.example` en esta rama: las variables públicas están en la tabla de abajo.

La tarifa de muestra es B/. 3.50, la misma cifra que la app móvil. El tamaño no la cambia. Un recargo por desvío (ruta mayor a 1.4 veces la línea recta) está descrito en la guía de claves y queda para cuando exista `specs/api.md`.

Para volver a la semilla del mock, borra la clave `yvo.mock.v1` de `localStorage`.

## Supuestos del contrato

`specs/api.md` todavía no está en main. El cliente HTTP asume el prefijo `/api/v1`, el mismo del health del backend:

- `GET /api/v1/rates`
- `GET /api/v1/places?q=`
- `POST /api/v1/places/resolve` con `{ lat, lng }`
- `POST /api/v1/quotes`
- `GET /api/v1/shipments` y `POST /api/v1/shipments`
- `GET /api/v1/tracking/:code`
- `GET /api/v1/couriers`
- `POST /api/v1/shipments/:id/assign` con `{ courierId }`
- `GET /api/v1/business/summary`
- `GET /api/v1/tickets` y `POST /api/v1/tickets`
- WebSocket `{origen de VITE_API_URL}/api/v1/tracking?code=YVO-1048`

El cliente móvil anota las mismas ideas en `/v1`, sin `/api`. Cuando llegue el spec, se ajustan `src/api/http/paths.ts` y `src/api/types.ts`.

Mensajes del socket: `{ type: "snapshot", shipment }`, `{ type: "status", shipment }`, `{ type: "location", lat, lng, progress }` o `{ type: "error", message }`.

El dinero es un número con `currency: "PAB"`. El código público es `YVO-` y cuatro dígitos. El enlace profundo previsto, alineado con la app, es `yvo://tracking/{id}` y la página web `/seguimiento`.

El reloj del mock comprime un recorrido a cerca de un minuto y medio para que se vea el movimiento.
