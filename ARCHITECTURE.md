# ARCHITECTURE.md — Mapa del código

La arquitectura normativa (diagrama original, qué cambió, flujos, integraciones y decisiones cerradas) está en [specs/architecture.md](specs/architecture.md). El contrato HTTP y WebSocket está en [specs/api.md](specs/api.md) y las tablas en [specs/data-model.md](specs/data-model.md). Este archivo es el mapa práctico: qué hay hoy en cada carpeta y dónde se agrega lo que falta.

## Vista general

```
 Web (React + Vite + shadcn/ui)        App (Expo, Expo Router)
 persona · negocio · soporte · admin   persona · negocio · repartidor (GPS)
 /r/:token público                     yvo://rastreo/{token}
            \                              /
             \  REST /api/v1  +  WS /api/v1/ws
              \                          /
            API Go 1.25 + Goravel 1.18 (un solo proceso)
            auth JWT · tarifa H3 · envíos · asignación · fotos · PIN
            tickets · pagos · facturas · simulador · WebSockets
                         |
                   PostgreSQL 16
  Proveedores (con interruptor y modo simulado):
  Google Routes / Geocoding / Places (New) / Maps con Map ID · Stripe (prueba) · Resend
```

Diagrama original aprobado: [docs/architecture/](docs/architecture/README.md). El diagrama final es parte de la issue #26.

## Backend (`backend/`)

| Ruta | Qué hay |
| --- | --- |
| `routes/api.go` | Rutas registradas. Hoy: `/health`, `/config/publica`, `/auth/*`, `/geo/ruta`, `/geo/geocodificar`, `/negocios/mio`, `/negocios/mio/resumen`, `/cotizaciones`, `/admin/tarifas*` |
| `app/http/controllers/` | `auth`, `health`, `quote`. Faltan envíos, repartidor, rastreo, tickets, pagos, facturas, demo y admin |
| `app/http/middleware/` | `Authenticate`, `Access` (roles y cuenta activa) |
| `app/http/respond/` | Sobre `{"datos": …}` / `{"error": {"codigo","mensaje","detalles"}}` |
| `app/domain/` | Roles, cuenta, H3, tipos de envío |
| `app/services/auth/` | Registro, login, refresh atómico, restablecer, rate limit |
| `app/services/tariff/` | Motor de tarifa H3 (anillos, desvío, tamaño, seguro, redondeo, versión) y proveedores de ruta `mock` / `google` (Routes `computeRoutes`) |
| `app/services/shipments/`, `assignment/`, `courier/`, `tracking/` | Solo `doc.go`. Aquí van #9, #10, #11 y #12 |
| `app/models/`, `app/repositories/` | Modelos ORM y almacén de tarifas |
| `database/migrations/` | Tablas de auth y de tarifa. Faltan las de envíos en adelante |
| `database/seeders/` | Una cuenta por rol (`UserSeeder`). Falta el de envíos (#55) |
| `tests/feature/` | Auth, health y tarifa |
| `docker-compose.yml` | Postgres 16 + API en `:3000` |

## Web (`web/`)

| Ruta | Qué hay |
| --- | --- |
| `src/App.tsx` | Rutas: `/`, `/enviar`, `/envios/:envioId`, `/r/:token`, `/negocio`, `/soporte` |
| `src/api/` | Cliente con dos adaptadores: `mock/` (lee los datos de `docs/mocks/`) y `http/`. `http/paths.ts` aún mezcla rutas viejas en inglés con las del contrato (#57) |
| `src/contrato/` | Tipos y validación de los cuerpos del contrato |
| `src/components/map/` | `CityMap` elige `GoogleCityMap` (con clave y Map ID) o `LeafletCityMap` |
| `src/brand/` | Copia de tokens y del avatar |
| `src/session/` | Sesión guardada. No hay pantalla de login todavía (#56) |

## Móvil (`mobile/`)

| Ruta | Qué hay |
| --- | --- |
| `src/app/` | Expo Router: `index` (elige rol), `persona/`, `negocio/`, `envio/nuevo`, `repartidor/` (tarea, recoger, ruta, entregar), `seguimiento/[id]`, `simulador` |
| `src/datos/` | `mock.ts` y `http.ts` detrás de la misma interfaz, máquina de estados, tarifa local de ejemplo |
| `src/mapa/` | GPS, geometría y el simulador local (será reemplazado por el del servidor, #52) |
| `src/componentes/` | Componentes de UI de marca |
| `src/tema/tokens.ts` | Tokens de marca |

## Datos simulados e interruptores

| Variable | Dónde | Defecto | Real |
| --- | --- | --- | --- |
| `MAPS_PROVIDER` | backend | `mock` | `google` |
| `PAYMENTS_PROVIDER` | backend | `mock` | `stripe` (solo prueba) |
| `EMAIL_PROVIDER` | backend | `log` | `resend` |
| `VITE_USE_MOCKS` | web | `true` | `false` |
| `EXPO_PUBLIC_USE_MOCKS` | móvil | `true` | `false` |

Las claves y cómo sacarlas: [docs/api-keys-setup.md](docs/api-keys-setup.md). Los `.env` locales están en `.gitignore` y nunca se suben.

## Reglas que no se rompen

- Todo vive bajo `/api/v1`; el WebSocket es `GET /api/v1/ws`.
- `GET /api/v1/health` responde un JSON plano, sin `datos`.
- El precio se congela al confirmar y se copia de la cotización.
- Si un cliente necesita otro JSON, primero se cambia `specs/api.md` en un PR solo de contrato.
- Ninguna integración mete tráfico ni hora en el precio.
