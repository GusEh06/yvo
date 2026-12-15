# Yvo

Delivery a tarifa fija, con seguimiento en vivo, para negocios que no quieren un precio que cambie como en Uber, y también para personas.

El precio sale de la distancia. No sube de noche, ni con el tráfico, ni en temporada. Quien envía ve el monto antes de confirmar. Quien espera el paquete abre un enlace: si tiene la app, se abre la app; si no, el navegador. Ahí se ve al repartidor hasta la entrega.

Proyecto final de Tópicos Especiales II, Universidad Tecnológica de Panamá, grupo 1GS-241. Estudiante: Gus. Profesor: Regis Rivera. La entrega en Teams es el miércoles 16 de diciembre de 2026, a las 5:30 p. m. (hora de Panamá). La exposición es el mismo día, de 6:30 p. m. a 8:30 p. m., salón 3-320.

[![CI](https://github.com/GusEh06/yvo/actions/workflows/ci.yml/badge.svg)](https://github.com/GusEh06/yvo/actions/workflows/ci.yml)

El contrato de lint, typecheck y tests está en [docs/ci.md](docs/ci.md).

## Estado

El prototipo corre completo en local, con todo en mock y sin claves (`./scripts/demo.sh`).

| Parte | Qué funciona |
| --- | --- |
| Backend | Auth con JWT y roles, tarifa H3 versionada, envíos (crear, cotizar, confirmar con PIN, cancelar), asignación manual y automática con ofertas, flujo del repartidor con foto y PIN, WebSocket y rastreo público por token, tickets de ayuda, simulador de ruta, geocodificación, mi negocio con resumen mensual y datos de demo |
| Web | Entrar y registro, crear envío con cotización fija, panel del negocio, mesa de soporte, admin, seguimiento público `/r/:token` y tickets, con mocks o contra la API real |
| Móvil | Persona, negocio y repartidor con GPS, fotos y PIN, con mocks o contra la API real |
| Demo | Un comando levanta Postgres, la API y la web |
| Pruebas | Backend (contra Postgres), web, móvil y una prueba e2e del flujo completo, todas en CI |

Lo que falta, con su issue: pagos con Stripe en prueba (#20), facturas y correo con Resend (#21), sucursales y miembros por API (#18), usuarios y activación de repartidores del admin (#54; la pantalla `/admin` de la web ya existe, pero esas rutas no están en el backend), prueba de Routes con clave real (#53), Google Maps real (#59), la presentación (#63) y la entrega (#27). El orden está en la épica [#64](https://github.com/GusEh06/yvo/issues/64).

## Cómo está armado

Gus dirige. Desde el 15 de diciembre de 2026 el desarrollo sigue en local con su suite de agentes de Orca, sin agentes en la nube. Cómo trabaja cualquier agente: [AGENTS.md](AGENTS.md) y [WORKFLOW.md](WORKFLOW.md). Lo que falta y en qué orden: la épica [#64](https://github.com/GusEh06/yvo/issues/64).

```
backend/        API Go + Goravel (Postgres 16)
web/            React + Vite + shadcn/ui
mobile/         Expo. Persona, negocio y repartidor
specs/          Contrato, reglas, modelo y criterios
docs/           Diagramas de arquitectura, mocks, guía de claves y CI
branding/       Logo, avatar, tokens y guía de marca
scripts/        demo.sh/.ps1 (la demo) y e2e.sh/.ps1 (la prueba e2e)
tests/e2e/      Prueba del flujo completo
docker-compose.yml   La demo: Postgres, API y web
```

| Qué | Dónde |
| --- | --- |
| Producto, roles, flujos y demo (resumen) | [PRODUCT.md](PRODUCT.md) |
| Marca y reglas de UI | [DESIGN.md](DESIGN.md) |
| Mapa del código | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Diagrama de arquitectura final | [docs/architecture/](docs/architecture/README.md) |
| Ramas, commits, PRs y CI | [WORKFLOW.md](WORKFLOW.md) |
| Problema y resultado | [specs/outcome.md](specs/outcome.md) |
| Arquitectura (original y la del prototipo) | [specs/architecture.md](specs/architecture.md) |
| Tarifa, estados, roles, PIN, tickets | [specs/business-rules.md](specs/business-rules.md) |
| API REST y WebSockets | [specs/api.md](specs/api.md) |
| Tablas | [specs/data-model.md](specs/data-model.md) |
| Criterios Given/When/Then | [specs/acceptance-criteria.md](specs/acceptance-criteria.md) |
| Bitácora de IA | [specs/ai-log.md](specs/ai-log.md) |
| Respuestas de ejemplo | [docs/mocks/](docs/mocks/README.md) |
| Claves de Maps, Stripe y Resend | [docs/api-keys-setup.md](docs/api-keys-setup.md) |
| Datos de demo, cuentas y envíos sembrados | [backend/README.md](backend/README.md) |
| Cómo correr las pruebas | [backend/README.md](backend/README.md#cómo-correr-las-pruebas) y [docs/ci.md](docs/ci.md) |
| CI y prueba e2e | [docs/ci.md](docs/ci.md) |

`specs/api.md` es el contrato. Web y móvil pueden construir hoy contra `docs/mocks/`.

## Datos simulados

No hace falta ninguna clave para desarrollar. Los interruptores y el paso a paso están en [docs/api-keys-setup.md](docs/api-keys-setup.md). Cada paquete trae su plantilla (`backend/.env.example`, `web/.env.example`, `mobile/.env.example`); los `.env` reales no se suben.

| Variable | Dónde | Defecto |
| --- | --- | --- |
| `MAPS_PROVIDER` | backend | `mock` |
| `PAYMENTS_PROVIDER` | backend | `mock` |
| `EMAIL_PROVIDER` | backend | `log` |
| `VITE_USE_MOCKS` | web | `true` |
| `EXPO_PUBLIC_USE_MOCKS` | móvil | `true` |

Con `VITE_USE_MOCKS` o `EXPO_PUBLIC_USE_MOCKS` en `true`, el cliente lee los JSON de `docs/mocks/` y no llama a la API.

### Variables de entorno

Lo de arriba son los interruptores. El resto, por paquete (valores de desarrollo; ninguno es un secreto):

| Variable | Dónde | Para qué | Defecto |
| --- | --- | --- | --- |
| `APP_KEY` | backend | Clave de 32 caracteres. `go run . artisan key:generate` la escribe en `.env` | vacío |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SSLMODE` | backend | Conexión a Postgres | `127.0.0.1`, `5432`, `yvo`, `yvo`, `yvo`, `disable` |
| `JWT_SECRET` | backend | Firma del acceso. Vacío con `APP_ENV` `local` o `testing` usa una clave de desarrollo; en producción hay que ponerla | vacío |
| `JWT_TTL`, `JWT_REFRESH_TTL` | backend | Minutos que duran el acceso y la renovación | `60`, `20160` |
| `URL_PUBLICA` | backend | Base del enlace de seguimiento `{URL_PUBLICA}/r/{token}` | `http://localhost:5173` |
| `SEED_USER_PASSWORD` | backend | Contraseña de las cuentas de `make seed` | `clave-demo-123` |
| `GOOGLE_MAPS_SERVER_KEY` | backend | Clave de servidor, solo con `MAPS_PROVIDER=google` | vacío |
| `MAPS_MOCK_DETOUR_FACTOR`, `TARIFA_VIGENCIA_MINUTOS`, `KM_CERCA` | backend | Ruta simulada y vigencia de la cotización. No son precio | `1.3`, `30`, `0.400` |
| `OFERTA_SEGUNDOS`, `OFERTAS_BARRIDO_SEGUNDOS` | backend | Duración de una oferta al repartidor y cada cuánto se vencen | `180`, `5` |
| `ARCHIVOS_DIR`, `WS_PING_SEGUNDOS` | backend | Carpeta de las fotos y espera del ping del WebSocket | `storage/app/public`, `60` |
| `VITE_API_URL` | web | Base del backend, con `VITE_USE_MOCKS=false` | `http://localhost:3000` |
| `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAPS_MAP_ID` | web | Mapa de Google. Sin ellas, Leaflet | vacías |
| `EXPO_PUBLIC_API_URL` | móvil | Base del backend, con `EXPO_PUBLIC_USE_MOCKS=false` | `http://localhost:3000` |
| `EXPO_PUBLIC_GOOGLE_MAPS_*` | móvil | Claves y Map ID del mapa | vacías |

Los valores `VITE_*` y `EXPO_PUBLIC_*` quedan públicos en el navegador y en la app: nunca llevan claves secretas. Las claves de Stripe y Resend de `backend/.env.example` (`STRIPE_*`, `RESEND_*`) esperan a #20 y #21.

## Correr la demo

Un comando levanta Postgres, la API (migra y siembra al arrancar) y la web. Hace falta Docker. No hace falta ninguna clave: Maps, pagos y correo van en mock (`MAPS_PROVIDER=mock`, `PAYMENTS_PROVIDER=mock`, `EMAIL_PROVIDER=log`, que es la bandeja simulada).

```powershell
# Windows
./scripts/demo.ps1
```

```bash
# macOS / Linux / Git Bash
./scripts/demo.sh
```

Tarda unos 10 minutos o más la primera vez (compila la API y la web, y baja los módulos de Go) y unos 6 minutos con la caché de Docker caliente. Al terminar quedan:

| Qué | URL |
| --- | --- |
| API | http://localhost:3000/api/v1/health |
| Web | http://localhost:5173 |

Las cuentas de demo (una por rol, contraseña `clave-demo-123`) y el envío `YVO-4K7M` con PIN `4821` salen impresos al final y están en [backend/README.md](backend/README.md).

| Opción (ps1 / sh) | Qué hace |
| --- | --- |
| `-Movil` / `--movil` | Opcional y **no verificado**: intenta abrir Expo contra la API local, con `EXPO_PUBLIC_USE_MOCKS=false` y la IP de tu equipo (hace falta un celular en la misma red o un emulador). El comando normal no levanta la app móvil |
| `-WebMocks` / `--web-mocks` | La web usa los datos de `docs/mocks/` en vez de la API |
| `-Abajo` / `--abajo` | Apaga todo y conserva los datos |
| `-Reset` / `--reset` | Apaga todo y borra la base |

La demo usa su propio proyecto de Compose (`yvo-demo`) y no publica el puerto 5432, así que no choca con el Postgres de `backend/docker-compose.yml`. Las variables opcionales (`DEMO_API_URL`, `DEMO_API_PORT`, `DEMO_WEB_PORT`, `DEMO_WEB_MOCKS`, `DEMO_POSTGRES_PORT`) se pasan como variables de entorno al comando.

### Prueba e2e

`./scripts/e2e.sh` (o `./scripts/e2e.ps1` en Windows) levanta la demo en un proyecto aparte, recorre el flujo completo (Ana cotiza y confirma, soporte asigna a José, el simulador mueve al repartidor, el rastreo público lo ve y José entrega con el PIN) y apaga todo. Todo en mock, sin claves. Qué prueba y sus opciones: [docs/ci.md](docs/ci.md#prueba-e2e-del-flujo-completo).

## Cómo correr cada parte

### API

Go 1.25, Goravel 1.18, PostgreSQL 16, puerto 3000. Hace falta Go y Docker (para Postgres). El detalle del arranque, las rutas y los datos de demo están en [backend/README.md](backend/README.md).

```bash
cd backend
cp .env.example .env
go run . artisan key:generate
docker compose up -d postgres
make migrate
make seed
make run
```

En otra terminal:

```bash
curl -sS http://localhost:3000/api/v1/health
```

Con Postgres arriba responde `200`:

```json
{"status":"ok","service":"yvo-api","database":"up"}
```

Si la base no responde, `503` y `"database":"down"`. No lleva token y el cuerpo no va dentro de `datos`. El detalle está en [specs/api.md](specs/api.md).

Las variables de Maps, Stripe y Resend se copian desde la guía al `backend/.env`. En mock no hace falta.

### Web

La web está en `web/`: entrar y registro, crear envío, panel del negocio, mesa de soporte, admin, tickets y seguimiento público `/r/:token`. Detalle, variables y cómo entra cada rol en [web/README.md](web/README.md).

```bash
cd web
npm install
npm run dev
```

Arranca con `VITE_USE_MOCKS=true` (sin API) y Vite suele usar `http://localhost:5173`. Contra el backend local (con la API en `:3000`):

```bash
VITE_USE_MOCKS=false VITE_API_URL=http://localhost:3000 npm run dev
```

En PowerShell: `$env:VITE_USE_MOCKS='false'; $env:VITE_API_URL='http://localhost:3000'; npm run dev`.

### Móvil

La app está en `mobile/`: persona, negocio y repartidor, con mocks o contra la API real (#58). Detalle en [mobile/README.md](mobile/README.md).

```bash
cd mobile
npm install
npx expo start
```

Arranca con `EXPO_PUBLIC_USE_MOCKS=true`. Para usar la API real pon `EXPO_PUBLIC_USE_MOCKS=false` y `EXPO_PUBLIC_API_URL` con la IP de tu PC (en un celular físico no sirve `localhost`). El recorrido de demostración está en [docs/mocks/ruta-simulador-panama.json](docs/mocks/ruta-simulador-panama.json): Obarrio a Casco Antiguo.

### Pruebas

| Qué | Comando | Necesita |
| --- | --- | --- |
| Backend | `cd backend && make test` (o `make test-cover` con cobertura) | Postgres 16 con las variables de CI. Receta completa con Docker y qué suite prueba qué criterio: [backend/README.md](backend/README.md#cómo-correr-las-pruebas) |
| Web | `cd web && npm run lint && npm run typecheck && npm test && npm run build` | Node |
| Móvil | `cd mobile && npm run lint && npm run typecheck && npm test` | Node |
| Flujo completo (e2e) | `./scripts/e2e.sh` o `./scripts/e2e.ps1` | Docker y Node 22 o más. Todo en mock. Detalle en [docs/ci.md](docs/ci.md#prueba-e2e-del-flujo-completo) |

### CI

En cada pull request hacia `main` corre el workflow [CI](https://github.com/GusEh06/yvo/actions/workflows/ci.yml). El job `Cambios` decide qué paquetes entran: `backend`, `web`, `mobile` y `e2e`. El contrato está en [docs/ci.md](docs/ci.md).

## Marca

La gota magenta con ojos es el logo D, en `branding/logo/yvo-d-*`. El avatar vivo está en `branding/avatar/YvoAvatar.tsx`. Tokens: `branding/tokens/yvo-tokens.css`.

Magenta `#E8317F`. Naranja `#FF9A3D`, solo para secciones. Jade `#14B8A6`. Rubor `#FFF4F7`. Berenjena `#2A1230`. Modo oscuro azul noche `#0B1224`.

La interfaz va en español de Panamá, de tú. Sin etiquetas chiquitas en las esquinas y sin pastillas de «En vivo».

## Entrega del curso

| Lo que pide la guía | Dónde está | Estado |
| --- | --- | --- |
| Repositorio con ramas, issues, commits y PRs | [AGENTS.md](AGENTS.md), [WORKFLOW.md](WORKFLOW.md) y el historial de [PRs](https://github.com/GusEh06/yvo/pulls?q=is%3Apr) | Listo |
| Specs (outcome, architecture, business-rules, api, acceptance, ai-log) | [specs/](specs/outcome.md) | Listas. `specs/ai-log.md` todavía no tiene las entradas de F1 y F2 |
| Modelo de datos | [specs/data-model.md](specs/data-model.md) | Escrito. Describe `facturas` y `lineas_factura`, que aún no tienen migración (#21), y no trae `tokens_restablecimiento` ni `idempotencia`, que sí existen |
| Diagrama de arquitectura | Final: [docs/architecture/arquitectura-yvo-final.png](docs/architecture/arquitectura-yvo-final.png) (fuente [.drawio](docs/architecture/arquitectura-yvo-final.drawio)). Original: [docs/architecture/](docs/architecture/README.md). Texto: [specs/architecture.md](specs/architecture.md) | Listo |
| README y changelog | este archivo y [CHANGELOG.md](CHANGELOG.md) | Listos |
| Pruebas automatizadas y unitarias | [backend/tests/feature/](backend/tests/feature/permisos_test.go), pruebas de paquete en `backend/app`, vitest en `web/`, jest en `mobile/` y [tests/e2e/](tests/e2e/flujo-completo.mjs). Cómo correrlas arriba y en [docs/ci.md](docs/ci.md) | Listas y en CI |
| Aplicación | `backend/`, `web/`, `mobile/` y la demo con `./scripts/demo.sh` | Funciona de punta a punta en mock. Falta Stripe (#20), facturas y Resend (#21), el admin de usuarios (#54) y Google Maps real (#59) |
| Bitácora de IA | [specs/ai-log.md](specs/ai-log.md) | Con F0 y el paso a desarrollo local |
| Presentación y video | Guion, notas y preguntas en [docs/presentacion/](docs/presentacion/README.md). Video de respaldo: (enlace pendiente) | Guion listo. Láminas y video pendientes (#63) |
| Entrega en Teams | — | Pendiente (#27) |
