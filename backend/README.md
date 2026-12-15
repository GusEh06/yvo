# Yvo API

Backend de Yvo (Goravel 1.18, Go 1.25, PostgreSQL). Esta rama cubre la salud y la autenticación del contrato en `specs/api.md`.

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

El contrato vive en `specs/api.md` (PR #34, todavía no fusionado). Estas rutas usan el sobre `{"datos": ...}` o `{"error": {"codigo", "mensaje", "detalles"}}`.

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

## Pruebas y migraciones

```bash
make test
make build
make migrate
```

`make test` ejecuta `go test ./...`. Sin Postgres el test de salud acepta `database: down`; los de auth necesitan la base. En GitHub Actions hay Postgres y el de salud exige `200`.

`make migrate` aplica las migraciones. Además de `jobs` crea `usuarios` y las tablas que el registro necesita (`negocios`, `sucursales`, `miembros_sucursal`, `repartidores`, `sesiones_actualizacion`).

## Lo que sigue en F1

Auth ya está montado. El resto no.

| Paquete | Issue |
| --- | --- |
| `app/domain` | Roles (#7) y estados del envío (#9) |
| `app/services/tariff` | Celdas H3 res 9 y anillos (#8). Los montos no van hardcodeados |
| `app/services/shipments` | Cotización, envío y línea de tiempo (#9) |
| `app/services/assignment` | Asignación (#10) |
| `app/services/courier` | Flujo del repartidor (#11) |
| `app/services/tracking` | WebSocket y tracking público (#12) |
