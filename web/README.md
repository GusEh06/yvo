# Yvo web

Aplicación de envíos dentro de Ciudad de Panamá. Corre sola, con datos de muestra y sin llaves, o contra el backend real.

## Cómo correrlo

~~~bash
cd web
npm install
npm run dev
~~~

Abre `http://localhost:5173`.

~~~bash
npm test
npm run typecheck
npm run lint
npm run build
~~~

`web/.env.example` trae las variables. Cópialo a `web/.env.local` solo si vas a cambiar el modo. Sin ese archivo, `VITE_USE_MOCKS` se toma como `true`.

## Variables

| Variable | Uso |
| --- | --- |
| `VITE_USE_MOCKS` | `true` (por defecto) usa datos locales y no llama a nada. `false` llama al API |
| `VITE_API_URL` | Base del backend, por ejemplo `http://localhost:3000`. Hace falta con `VITE_USE_MOCKS=false` |
| `VITE_GOOGLE_MAPS_API_KEY` | Clave de navegador de Google Maps |
| `VITE_GOOGLE_MAPS_MAP_ID` | Map ID. Con la clave y el Map ID juntos, el mapa es Google Maps |
| `VITE_STRIPE_PUBLISHABLE_KEY` | Clave publicable de Stripe, cuando haya pago |

## Mocks y API real

Las dos implementaciones cumplen la misma interfaz (`YvoApi` en `src/api/types.ts`). El módulo del mock solo se carga si `VITE_USE_MOCKS` no es `false`, así que con el API real no se toca `localStorage` para datos de ejemplo.

Contra el backend local:

~~~bash
VITE_USE_MOCKS=false VITE_API_URL=http://localhost:3000 npm run dev
~~~

- Todas las rutas son de `specs/api.md` bajo `/api/v1` (`src/api/http/paths.ts`).
- El JWT vive en `sessionStorage` y va como `Bearer`. Un 401 con token borra la sesión y vuelve a la entrada con el aviso; un 401 sin token solo pide entrar.
- Los tickets usan las rutas reales de `specs/api.md` (`/envios/{id}/ayuda` y `/tickets`). Cada mensaje trae el rol de quien lo escribió (`persona`, `negocio`, `sucursal`, `repartidor`, `soporte` o `admin`) y la pantalla lo muestra así.
- Las listas se leen completas, de a 100 por página. Crear cotizaciones, envíos y pedidos de ayuda manda `Idempotency-Key`.
- Los errores del contrato llegan como `ApiError` con `codigo`, `estado` y `detalles`. El mensaje ya viene en español de Panamá. Si el servidor no responde, el mensaje es uno nuestro y el código es `SIN_CONEXION`.
- El seguimiento público usa el WebSocket `/api/v1/ws?token_rastreo=`: la base sale de `VITE_API_URL` cambiando `http` a `ws` y `https` a `wss`, y conserva la ruta base. Si se corta, reconecta con espera creciente y, al volver, pide el estado por REST.
- No hay geocodificación inversa en el API: un punto del mapa toma el lugar conocido a menos de 500 m. Escribir una dirección que no está en la lista llama a `POST /geo/geocodificar`.

## Mapa

Con `VITE_GOOGLE_MAPS_API_KEY` y `VITE_GOOGLE_MAPS_MAP_ID` el mapa es Google Maps (claro u oscuro según el tema). Sin ellos, o si Google rechaza la llave, es Leaflet con teselas de OpenStreetMap. El servidor público de OpenStreetMap no es para mucho tráfico: en producción conviene Google o un proveedor propio.

## Contrato

Los colores son una copia de `branding/tokens/yvo-tokens.css` en `src/brand/yvo-tokens.css`. El avatar es la copia de `branding/avatar/YvoAvatar.tsx`. El contrato está en `specs/api.md`; el mock de `src/contrato/` sigue sus formas.

Para volver a la semilla del mock, borra las claves `yvo.contrato.v2` y `yvo.contrato.tickets.v3` de `localStorage`.
