# Yvo API

Backend de Yvo (Goravel 1.18, Go 1.25, PostgreSQL 16). Implementa el contrato de `specs/api.md`: salud, auth, tarifa, envíos, asignación, flujo del repartidor, rastreo, WebSocket, tickets, simulador y negocio. El mapa del código está en [ARCHITECTURE.md](../ARCHITECTURE.md) y las variables de entorno en el [README de la raíz](../README.md#variables-de-entorno).

## Requisitos

- Go 1.25 o superior
- Docker, si vas a levantar PostgreSQL con Compose

## Arranque local

```bash
cd backend
cp .env.example .env
go run . artisan key:generate
make docker-up
```

`APP_KEY` tiene que medir 32 caracteres. `key:generate` lo escribe en `.env`.

Compose publica la API en `http://localhost:3000` y Postgres en `localhost:5432`. Usuario, base y contraseña locales son `yvo`. Esos valores solo sirven para la máquina de desarrollo; no son credenciales de ningún entorno desplegado. La clave `APP_KEY` del servicio `api` en `docker-compose.yml` también es local y hay que sustituirla fuera de Compose.

Con Postgres ya corriendo y el `.env` apuntando a `127.0.0.1`:

```bash
make run
```

## Salud

```bash
curl -sS http://localhost:3000/api/v1/health
```

Con la base alcanzable responde `200`:

```json
{"status":"ok","service":"yvo-api","database":"up"}
```

Si el chequeo falla responde `503` y `"database":"down"`. El cuerpo de salud no usa el sobre `datos`.

## Auth

El contrato vive en `specs/api.md`. Estas rutas usan el sobre `{"datos": ...}` o `{"error": {"codigo", "mensaje", "detalles"}}`.

| Método | Ruta |
| --- | --- |
| POST | `/api/v1/auth/registro` |
| POST | `/api/v1/auth/login` |
| POST | `/api/v1/auth/refresh` |
| POST | `/api/v1/auth/logout` |
| GET | `/api/v1/auth/yo` |
| POST | `/api/v1/auth/olvide-contrasena` |
| POST | `/api/v1/auth/restablecer-contrasena` |

`persona` y `negocio` quedan `activo`. El registro de `negocio` crea el negocio y la sucursal principal. `repartidor` queda `pendiente` y aun así recibe tokens; las rutas que montan `RequireActive` responden `403` `CUENTA_PENDIENTE`. `sucursal`, `soporte` y `admin` no se autoregistran.

El acceso es un JWT (`Authorization: Bearer`) firmado con `JWT_SECRET`, HS256, emisor `yvo-api`, `sub` el id del usuario. Dura `JWT_TTL` minutos (`expira_en` va en segundos). Si `JWT_SECRET` está vacío y `APP_ENV` es `local` o `testing`, se usa la clave de desarrollo `0123456789abcdef0123456789abcdef` (la misma idea que el `APP_KEY` de Compose; no sirve en producción). El token de actualización es opaco: solo se guarda su hash en `sesiones_actualizacion`. Logout revoca ese opaco. El acceso sigue válido hasta que vence.

Usuarios de demo, una cuenta por rol. Contraseña `clave-demo-123` (o `SEED_USER_PASSWORD`). No es un secreto de producción.

| Rol | Correo |
| --- | --- |
| persona | `maria@ejemplo.pa` |
| negocio | `ana@ferreteriaelpuente.pa` |
| sucursal | `luis@ferreteriaelpuente.pa` |
| repartidor | `jose.mendoza@yvo.pa` |
| soporte | `carla@yvo.pa` |
| admin | `admin@yvo.pa` |

```bash
make migrate
make seed
```

`make seed` no corre si `APP_ENV=production`.

Las rutas que vengan después pueden montar `middleware.Authenticate()`, `middleware.RequireRoles(...)` y `middleware.RequireActive()`.

## Envíos (#9)

Contrato en `specs/api.md`, estados y permisos en `specs/business-rules.md`. Todas montan `Authenticate` y `RequireActive`.

| Método | Ruta | Quién |
| --- | --- | --- |
| POST | `/api/v1/envios` | persona, negocio, sucursal, soporte, admin. Acepta `Idempotency-Key` |
| GET | `/api/v1/envios` | según visibilidad. `estado`, `sucursal_id`, `desde`, `hasta`, `q`, `pagina`, `por_pagina`, `orden`, `dir` |
| GET | `/api/v1/envios/{envio_id}` | participantes, soporte, admin. Los demás reciben `404` |
| PATCH | `/api/v1/envios/{envio_id}` | creador |
| POST | `/api/v1/envios/{envio_id}/cotizar` | creador |
| POST | `/api/v1/envios/{envio_id}/confirmar` | creador, dueño del negocio, sucursal del envío, admin. Devuelve el PIN una vez |
| POST | `/api/v1/envios/{envio_id}/cancelar` | según la matriz |
| GET | `/api/v1/envios/{envio_id}/linea-de-tiempo` | participantes, soporte, admin |
| POST | `/api/v1/envios/{envio_id}/asignar` | soporte, admin. `manual` o `automatico` (ver más abajo) |
| GET | `/api/v1/admin/envios` | soporte, admin |
| POST | `/api/v1/geo/geocodificar` | persona, negocio, sucursal, soporte, admin. Con `MAPS_PROVIDER=mock` (el defecto) solo resuelve las cuatro direcciones de la demo y el resto es `503`. Con `google` llama a Geocoding con `GOOGLE_MAPS_SERVER_KEY` |
| GET | `/api/v1/negocios/mio` | negocio, sucursal |
| GET | `/api/v1/negocios/mio/resumen?mes=AAAA-MM` | negocio (todo el negocio), sucursal (solo las suyas), soporte y admin (no tienen negocio: `404`). Suma `monto_total` de `confirmado_en` del mes en hora de Panamá, sin cancelados |

Cada cambio de estado bloquea la fila (`SELECT ... FOR UPDATE`) y hace un `UPDATE ... WHERE estado = ?`, así dos solicitudes no pueden mover el mismo envío dos veces. `shipments.Escuchar` recibe cada cambio ya confirmado: ahí se conectan el WebSocket y el rastreo.

`make seed` corre `UserSeeder`, `RepartoSeeder` y `ShipmentSeeder`, en ese orden. Se puede repetir sin duplicar y se niega con `APP_ENV=production`. Deja:

| Código | Estado | Monto | De quién | Repartidor |
| --- | --- | --- | --- | --- |
| `YVO-4K7M` | en camino (PIN de demo `4821`) | B/. 8.25 | Ana, Obarrio | Ricardo Vega |
| `YVO-2B9Q` | cotizado | B/. 3.50 | María | |
| `YVO-8H2C` | entregado | B/. 4.75 | Ana, Obarrio | José Mendoza |
| `YVO-7R3D` | confirmado, sin repartidor (PIN de demo `3917`) | de la tarifa | María | |
| `YVO-5N8W` | cotizado | de la tarifa | Ana, San Francisco | |
| `YVO-3T6P` | cancelado | de la tarifa | Ana, Obarrio | |

José, el repartidor simulado, queda `disponible` y sin envío activo en Obarrio, para el simulador de ruta (`POST /api/v1/demo/simulador/iniciar` sobre `YVO-7R3D`). `YVO-4K7M` va con Ricardo, que no es simulado; Pedro Castillo queda `disponible` para asignar a mano. Los tres últimos son del mes y no cambian el resumen mensual (B/. 13.00, 2 envíos). Las cotizaciones de los envíos que siguen cotizados se reabren 24 horas en cada corrida, para poder confirmarlos en la demo. Una base sembrada antes de #55 se corrige sola al correr `make seed`.


## Asignación y repartidor (#10, #11)

Contrato en `specs/api.md`. El estado cambia solo en las transiciones que permite `business-rules.md`.

| Método | Ruta | Quién |
| --- | --- | --- |
| POST | `/api/v1/envios/{envio_id}/asignar` | soporte, admin. `modo`: `manual` (con `repartidor_id`) o `automatico`; `409` `SIN_REPARTIDOR` si no hay nadie |
| GET | `/api/v1/admin/repartidores/disponibles` | soporte, admin. `lat` y `lng` ordenan por cercanía |
| POST | `/api/v1/envios/{envio_id}/pin/regenerar` | soporte, admin |
| POST | `/api/v1/envios/{envio_id}/incidencia` | repartidor, soporte, admin |
| POST | `/api/v1/envios/{envio_id}/incidencia/resolver` | soporte, admin |
| GET | `/api/v1/repartidor/yo` | repartidor |
| PATCH | `/api/v1/repartidor/disponibilidad` | repartidor activo |
| GET | `/api/v1/repartidor/ofertas` | repartidor activo |
| POST | `/api/v1/repartidor/ofertas/{envio_id}/aceptar` y `/rechazar` | repartidor activo |
| GET | `/api/v1/repartidor/envio-activo` | repartidor activo |
| POST | `/api/v1/envios/{envio_id}/recogida` | repartidor asignado. `multipart` con `foto`, `lat` y `lng` |
| POST | `/api/v1/envios/{envio_id}/en-camino` | repartidor asignado |
| POST | `/api/v1/envios/{envio_id}/ubicacion` | repartidor asignado. Guarda cada 4 s como mínimo |
| POST | `/api/v1/envios/{envio_id}/entrega` | repartidor asignado. `multipart` con `foto`, `lat`, `lng` y `pin`; `422` `PIN_INVALIDO` y `423` `PIN_BLOQUEADO` al quinto fallo |
| GET | `/api/v1/archivos/fotos/{nombre}` | público. Sirve las fotos de `ARCHIVOS_DIR` |

Una oferta dura `OFERTA_SEGUNDOS` (180) y un barrido cada `OFERTAS_BARRIDO_SEGUNDOS` (5) la vence y devuelve el envío a `confirmado`.

## Rastreo público y WebSocket (#12)

| Método | Ruta | Quién |
| --- | --- | --- |
| GET | `/api/v1/rastreo/{token}` | público, sin JWT. Recorte sin monto, PIN ni teléfonos; `404` si el token no existe |
| GET | `/api/v1/ws` | `?access_token=<jwt>` o `?token_rastreo=<token>`. Canales, mensajes y eventos en `specs/api.md` |

El hub vive en el proceso de la API: hay que correr una sola instancia. Sin `{"accion":"ping"}` durante `WS_PING_SEGUNDOS` (60) el socket se cierra con `4001`.

## Tickets de ayuda (#19)

Todas montan `Authenticate` y `RequireActive`.

| Método | Ruta | Quién |
| --- | --- | --- |
| POST | `/api/v1/envios/{envio_id}/ayuda` | quien participa del envío (creador, negocio, sucursal, repartidor asignado). Soporte y admin no abren tickets: los atienden |
| GET | `/api/v1/tickets` y `/api/v1/tickets/{ticket_id}` | cada rol ve los de sus envíos; soporte y admin ven todos |
| POST | `/api/v1/tickets/{ticket_id}/mensajes` | participantes del ticket, soporte, admin |
| PATCH | `/api/v1/tickets/{ticket_id}` | soporte, admin: mover el ticket (estado, prioridad, asignación) |

## Tarifa y demo

| Método | Ruta | Quién |
| --- | --- | --- |
| GET | `/api/v1/config/publica` | público |
| POST | `/api/v1/geo/ruta` | persona, negocio, sucursal, soporte, admin |
| POST | `/api/v1/cotizaciones` y GET `/cotizaciones/{cotizacion_id}` | quien cotiza |
| GET | `/api/v1/admin/tarifas` y `/admin/tarifas/vigente` | soporte, admin |
| POST | `/api/v1/admin/tarifas` | solo admin: publica una versión nueva |
| GET | `/api/v1/demo/ruta-ciudad-de-panama` | cuenta activa |
| POST | `/api/v1/demo/simulador/iniciar` y `/detener`, GET `/demo/simulador/{envio_id}` | admin |

El simulador mueve al repartidor simulado (José) por la ruta de la demo; ver `specs/api.md`, sección Demo. Lo que el contrato describe y todavía no está en el backend: pagos con Stripe (#20), facturas y correo con Resend (#21), sucursales y miembros por API (#18) y usuarios del admin (#54).

## Pruebas y migraciones

```bash
make test
make build
make migrate
```

`make test` ejecuta `go test ./...`. Las pruebas de `tests/feature/` necesitan Postgres (receta abajo). En GitHub Actions hay Postgres y `CI=true` hace que fallen si falta.

### Cómo correr las pruebas

Las pruebas de `tests/feature/` usan PostgreSQL de verdad: migran la base, siembran la demo y llaman a la API por HTTP. Sin base se saltan solas; con `CI=true` fallan, como en GitHub Actions.

1. Levanta Postgres: `docker compose up -d postgres` (base, usuario y clave `yvo`, puerto 5432).
2. Exporta lo mismo que CI (`.github/workflows/ci.yml`):

```bash
export APP_ENV=testing APP_KEY=0123456789abcdef0123456789abcdef \
  DB_CONNECTION=postgres DB_HOST=127.0.0.1 DB_PORT=5432 \
  DB_DATABASE=yvo DB_USERNAME=yvo DB_PASSWORD=yvo DB_SSLMODE=disable
```

3. Corre todo con `make test`, una suite con `go test ./tests/feature -run TestShipmentSuite -count=1`, o todo con cobertura con `make test-cover`. Imprime el porcentaje total de `app/` y deja `coverage/cover.out` para `go tool cover -html=coverage/cover.out`.

Sin Go instalado se corre en Docker, con Postgres en la misma red. Hay que montar el repo y apuntar `DB_HOST` al contenedor:

```bash
docker network create yvo-test
docker run -d --name yvo-test-pg --network yvo-test -e POSTGRES_DB=yvo -e POSTGRES_USER=yvo -e POSTGRES_PASSWORD=yvo postgres:16-alpine
docker run --rm --network yvo-test -v "$PWD/..:/src" -w /src/backend -e CI=true \
  -e APP_ENV=testing -e APP_KEY=0123456789abcdef0123456789abcdef -e DB_CONNECTION=postgres \
  -e DB_HOST=yvo-test-pg -e DB_PORT=5432 -e DB_DATABASE=yvo -e DB_USERNAME=yvo -e DB_PASSWORD=yvo -e DB_SSLMODE=disable \
  golang:1.25 sh -c "go vet ./... && go test ./... -count=1"
```

Qué suite prueba qué criterio de `specs/acceptance-criteria.md`:

| Historia | Criterios | Dónde |
| --- | --- | --- |
| HU-06 Crear y confirmar | AC-19 a AC-24 | `shipment_test.go` y `permisos_test.go` (AC-20, AC-24). AC-22 (`402` con Stripe) espera al issue #20 |
| HU-07 Asignación | AC-25 a AC-29 | `courier_test.go`, `shipment_test.go` |
| HU-08 Recoger, ir y entregar | AC-30 a AC-35 | `courier_test.go` |
| HU-09 Línea de tiempo y enlace | AC-36 a AC-39 | `tracking_test.go`, `seeder_test.go`, `shipment_test.go` |
| HU-10 Tiempo real | AC-40 a AC-42 | `tracking_ws_test.go` |
| HU-15 Permisos | AC-54 a AC-56 | `shipment_test.go`, `tariff_test.go`, `permisos_test.go`. La matriz de `business-rules.md` está en `permisos_test.go` |

Otras suites: `auth_test.go`, `health_test.go`, `tariff_test.go`, `ticket_test.go` (#19), `demo_test.go` (simulador, #52), `negocio_geo_test.go` (#77) y `seeder_test.go` (datos de demo). La prueba de punta a punta contra la demo no está aquí: es `tests/e2e/` y se corre con `./scripts/e2e.sh` (ver [docs/ci.md](../docs/ci.md#prueba-e2e-del-flujo-completo)).

`make migrate` aplica todas las migraciones de `database/migrations/` (auth, tarifa, envíos, repartidor, simulador y tickets).

## Pendiente

Lo que el contrato describe y todavía no está en el backend:

| Qué | Issue |
| --- | --- |
| Sucursales y miembros por API (`/negocios/mio/sucursales`, `/miembros`) | #18 |
| Pagos con Stripe en modo prueba y seguro ficticio (`/pagos/*`, `/webhooks/stripe`; hoy con `PAYMENTS_PROVIDER=mock` el pago nace pagado) | #20 |
| Facturas mensuales y correo con Resend (`/facturas/generar`; hoy `EMAIL_PROVIDER=log` es una bandeja simulada) | #21 |
| Usuarios del admin: alta de soporte y activación de repartidores (`/admin/usuarios`, `/admin/repartidores/{usuario_id}`) | #54 |
| Prueba de Routes y Geocoding con clave real | #53 |
