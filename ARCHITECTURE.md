# ARCHITECTURE.md — Mapa del código

La arquitectura normativa (diagrama original, qué cambió, flujos, integraciones y decisiones cerradas) está en [specs/architecture.md](specs/architecture.md). El contrato HTTP y WebSocket está en [specs/api.md](specs/api.md) y las tablas en [specs/data-model.md](specs/data-model.md). Este archivo es el mapa práctico: qué hay hoy en cada carpeta de `main` y qué falta.

## Vista general

![Arquitectura final de Yvo](docs/architecture/arquitectura-yvo-final.png)

Fuente editable: [arquitectura-yvo-final.drawio](docs/architecture/arquitectura-yvo-final.drawio). El diagrama aprobado antes del prototipo se conserva sin cambios en [docs/architecture/](docs/architecture/README.md).

```
 Web (React + Vite + shadcn/ui)        App (Expo, Expo Router)
 persona · negocio · soporte · admin   persona · negocio · repartidor (GPS)
 /r/:token público                     yvo://rastreo/{token}
            \                              /
             \  REST /api/v1  +  WS /api/v1/ws
              \                          /
            API Go 1.25 + Goravel 1.18 (un solo proceso)
            auth JWT · tarifa H3 · envíos · asignación · fotos · PIN
            tickets · simulador de ruta · WebSockets
                         |
                   PostgreSQL 16
  Proveedores (con interruptor y modo simulado):
  Google Routes / Geocoding (listos) · Stripe y Resend (pendientes, #20 y #21)
```

## Backend (`backend/`)

| Ruta | Qué hay |
| --- | --- |
| `routes/api.go` | Todas las rutas bajo `/api/v1`: `/health`, `/config/publica`, `/auth/*`, `/geo/ruta`, `/geo/geocodificar`, `/cotizaciones`, `/admin/tarifas*`, `/envios*` (crear, listar, cotizar, confirmar, cancelar, línea de tiempo, ayuda, asignar, PIN, recogida, en camino, ubicación, entrega, incidencia), `/admin/envios`, `/admin/repartidores/disponibles`, `/repartidor/*`, `/tickets*`, `/rastreo/{token}`, `/ws`, `/demo/*`, `/negocios/mio` y su `/resumen`, `/archivos/fotos/{nombre}` |
| `app/http/controllers/` | `auth`, `demo`, `geo`, `health`, `negocio`, `quote`, `repartidor`, `shipment`, `ticket`, `tracking` |
| `app/http/middleware/` | `Authenticate` (JWT), `RequireActive` (cuenta activa), `RequireRoles` (roles permitidos) y `Access` |
| `app/http/respond/` | Sobre `{"datos": …}` / `{"error": {"codigo","mensaje","detalles"}}` |
| `app/domain/` | Roles, cuenta, celdas H3 y distancia, estados y transiciones del envío (`TransitionAllowed`) |
| `app/services/auth/` | Registro, login, refresh atómico, restablecer contraseña, límite de intentos |
| `app/services/tariff/` | Motor de tarifa H3 (anillos, desvío, tamaño, seguro, redondeo, versión), cotizaciones, geocodificación y proveedores de ruta `mock` / `google` |
| `app/services/shipments/` | Envíos: crear, cotizar, confirmar (PIN), cancelar, listar, línea de tiempo, rastreo público y eventos de cambio |
| `app/services/assignment/` | Asignación manual y automática, ofertas con vencimiento y barrido |
| `app/services/courier/` | Flujo del repartidor: recoger con foto, ubicación, entregar con PIN y foto, incidencias |
| `app/services/tickets/` | Tickets de ayuda por envío |
| `app/services/negocios/` | Mi negocio y resumen mensual |
| `app/services/tracking/` | Hub de WebSockets (`/ws`), canales, difusión y recorte público |
| `app/services/simulator/` | Simulador de ruta: mueve al repartidor simulado por la polilínea de la demo |
| `app/services/correo/` | Bandeja simulada de `EMAIL_PROVIDER=log` |
| `app/models/`, `app/repositories/tariffstore/` | Modelos ORM y almacén de tarifas |
| `database/migrations/` | Auth, tarifa, envíos, repartidor, `ubicaciones.recibido_en`, `sesiones_simulador` y tickets |
| `database/seeders/` | `UserSeeder`, `RepartoSeeder` y `ShipmentSeeder` (datos de demo repetibles) |
| `tests/feature/` | Pruebas contra Postgres: auth, health, tarifa, envíos, repartidor, rastreo y WebSocket, tickets, demo, negocio y geo, permisos |
| `docker-compose.yml` | Postgres 16 + API en `:3000` (solo el backend; la demo completa está en el compose de la raíz) |

Lo que el contrato describe y el backend todavía no tiene: pagos con Stripe (#20), facturas y correo con Resend (#21), altas de sucursales y miembros por API (#18) y usuarios del admin (#54).

## Web (`web/`)

| Ruta | Qué hay |
| --- | --- |
| `src/App.tsx` | Rutas: `/entrar`, `/registro`, `/enviar`, `/envios/:envioId`, `/r/:token` (también `/seguimiento/:token`), `/negocio`, `/soporte`, `/admin` y `/repartidor` |
| `src/pages/` | Una página por ruta (`EntrarPage`, `EnviarPage`, `NegocioPage`, `SoportePage`, `AdminPage`, `SeguimientoPage`…) |
| `src/api/` | Cliente con dos adaptadores detrás de la misma interfaz (`YvoApi`): `mock/` (datos de `docs/mocks/`) y `http/` (API real, rutas en `http/paths.ts`) |
| `src/session/` | Sesión en `sessionStorage`, registro, renovación del token y qué rol entra a qué ruta (`roles.ts`) |
| `src/contrato/` | Tipos y validación de los cuerpos del contrato |
| `src/components/map/` | `CityMap` elige `GoogleCityMap` (con clave y Map ID) o `LeafletCityMap` |
| `src/negocio/`, `src/tickets/`, `src/admin/` | Reglas del panel del negocio, de los tickets y del equipo del admin |
| `src/brand/` | Copia de tokens y del avatar |

## Móvil (`mobile/`)

| Ruta | Qué hay |
| --- | --- |
| `src/app/` | Expo Router: `index` (elige rol), `registro`, `persona/`, `negocio/`, `envio/nuevo`, `repartidor/` (tarea, recoger, ruta, entregar), `seguimiento/[id]`, `rastreo/[token]`, `simulador` |
| `src/datos/` | `mock.ts` y `http.ts` detrás de la misma interfaz, máquina de estados y almacén de la sesión |
| `src/mapa/` | GPS, geometría y simulador local de la ruta |
| `src/componentes/` | Componentes de UI de marca |
| `src/tema/tokens.ts` | Tokens de marca |

## Demo y pruebas de punta a punta

| Ruta | Qué hay |
| --- | --- |
| `docker-compose.yml` | Demo completa: Postgres, API (migra y siembra al arrancar) y web servida por nginx. Todo en mock |
| `scripts/demo.sh`, `scripts/demo.ps1` | Levantan, apagan o reinician la demo |
| `tests/e2e/flujo-completo.mjs` | Prueba e2e del flujo completo contra la demo |
| `scripts/e2e.sh`, `scripts/e2e.ps1` | Levantan un stack aparte, corren la prueba y lo apagan. Detalle en [docs/ci.md](docs/ci.md#prueba-e2e-del-flujo-completo) |

## Datos simulados e interruptores

| Variable | Dónde | Defecto | Real |
| --- | --- | --- | --- |
| `MAPS_PROVIDER` | backend | `mock` | `google` |
| `PAYMENTS_PROVIDER` | backend | `mock` | `stripe` (solo prueba; todavía sin implementar, #20) |
| `EMAIL_PROVIDER` | backend | `log` | `resend` (todavía sin implementar, #21) |
| `VITE_USE_MOCKS` | web | `true` | `false` |
| `EXPO_PUBLIC_USE_MOCKS` | móvil | `true` | `false` |

Las claves y cómo sacarlas: [docs/api-keys-setup.md](docs/api-keys-setup.md). Los `.env` locales están en `.gitignore` y nunca se suben.

## Reglas que no se rompen

- Todo vive bajo `/api/v1`; el WebSocket es `GET /api/v1/ws`.
- `GET /api/v1/health` responde un JSON plano, sin `datos`.
- El precio se congela al confirmar y se copia de la cotización.
- Si un cliente necesita otro JSON, primero se cambia `specs/api.md` en un PR solo de contrato.
- Ninguna integración mete tráfico ni hora en el precio.
- El hub de WebSockets y el simulador viven en el proceso de la API: una sola instancia.
