# Yvo API

Backend de Yvo (Goravel 1.18, Go 1.25, PostgreSQL). El único endpoint de esta fase es `GET /api/v1/health`.

No hay `specs/api.md` en `main` todavía. La ruta de salud sale del criterio de la issue #4. El resto del contrato queda pendiente de `specs/`.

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

Si el chequeo falla responde `503` y `"database":"down"`.

## Pruebas y migraciones

```bash
make test
make build
make migrate
```

`make test` ejecuta `go test ./...`. Sin Postgres el feature test acepta `database: down`. En GitHub Actions hay un servicio Postgres y el mismo test exige `200`.

`make migrate` aplica las migraciones de Goravel. Hoy solo está la tabla `jobs` del framework. Las tablas de dominio llegan con F1.

## Layout preparado para F1

Nada de esto está implementado ni montado en el router.

| Paquete | Issue |
| --- | --- |
| `app/domain` | Roles (#7) y estados del envío (#9) |
| `app/services/auth`, `app/http/middleware` | JWT y roles (#7) |
| `app/services/tariff` | Celdas H3 res 9 y anillos (#8). Los montos no van hardcodeados |
| `app/services/shipments`, `app/models` | Cotización, envío y línea de tiempo (#9) |
| `app/services/assignment` | Asignación (#10) |
| `app/services/courier` | Flujo del repartidor (#11) |
| `app/services/tracking` | WebSocket y tracking público (#12) |

El guard JWT de Goravel ya está en `config/auth.go` y `config/jwt.go`. `JWT_SECRET` se genera con `go run . artisan jwt:secret` cuando se implemente el login.
