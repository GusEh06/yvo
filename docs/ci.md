# CI

GitHub Actions corre [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) en cada pull request hacia `main` y en cada push a `main`. Es el único workflow de CI del monorepo: no agregues otro para `backend/`, `web/` o `mobile/`.

Si todavía existe `.github/workflows/backend.yml`, el job `Cambios` emite un `::warning::` pidiendo borrarlo y sigue. No falla el workflow, así el orden en que se fusionen este CI y el scaffold del backend no pone en rojo los demás pull requests.

## Cuándo corre cada paquete

Un job mira los archivos del push o del PR. El paquete entra en la corrida si cambió su carpeta o si cambió `.github/workflows/**` o `.github/scripts/**` (un cambio de CI vuelve a evaluar los tres).

| Job | Se ejecuta si cambió | Qué hace cuando el paquete existe |
| --- | --- | --- |
| `backend` | `backend/**`, `.github/workflows/**` o `.github/scripts/**` | `go vet ./...`, golangci-lint v2.16.0, `go build ./...`, `go test ./...` |
| `web` | `web/**`, `.github/workflows/**` o `.github/scripts/**` | `lint`, `typecheck`, `test` y `build` |
| `mobile` | `mobile/**`, `.github/workflows/**` o `.github/scripts/**` | `lint`, `typecheck` y `test` |
| `e2e` | `backend/**`, `web/**`, `docker-compose.yml`, `scripts/demo.*`, `scripts/e2e.*`, `tests/e2e/**`, `.github/workflows/**` o `.github/scripts/**` | levanta la demo con Docker Compose y corre `scripts/e2e.sh` ([abajo](#prueba-e2e-del-flujo-completo)) |

Si no cambió ni la carpeta del paquete ni esos archivos de CI, ese job ni arranca. Cambiar solo `docs/` o el README no corre los paquetes.

## Si el paquete todavía no existe

El job correspondiente no corre y el workflow queda en verde. El job `Cambios` deja un aviso (`::notice::`) en estos casos:

- no existe la carpeta;
- `backend/go.mod` no existe;
- `web/package.json` o `mobile/package.json` no existe.

Cuando `package.json` sí existe, un script que falta también se omite con aviso. El placeholder que deja `npm init` (`echo "Error: no test specified" && exit 1`) cuenta como script ausente. Si el script existe y sale distinto de cero, el job falla.

`typecheck` tiene un respaldo: si no hay script pero sí `tsconfig.json` y `typescript` está instalado, corre `tsc --noEmit`. Si `tsc` reporta errores, el job falla. Si no está instalado, se omite con aviso.

## Backend

Go **1.25** (la misma versión que el scaffold Goravel). Hace falta `backend/go.mod`. `backend/go.sum` activa la caché de módulos; sin ese archivo los comandos igual corren.

Comandos, en este orden, con directorio `backend/`:

```bash
go vet ./...
golangci-lint run --timeout=5m
go build ./...
go test ./...
```

`backend/.golangci.yml` es opcional. Si no está, golangci-lint usa sus linters por defecto. Si está y el código no pasa, el job falla.

Los tests corren con Postgres 16 (`postgres:16-alpine`) ya levantado. No hay que crear la base en el script. GitHub Actions define `CI=true`; el test de salud exige `database: up` en ese caso. Variables que lee la app:

| Variable | Valor en CI |
| --- | --- |
| `APP_NAME` | `Yvo` |
| `APP_ENV` | `testing` |
| `APP_KEY` | `0123456789abcdef0123456789abcdef` |
| `DB_CONNECTION` | `postgres` |
| `DB_HOST` | `127.0.0.1` |
| `DB_PORT` | `5432` |
| `DB_DATABASE` | `yvo` |
| `DB_USERNAME` | `yvo` |
| `DB_PASSWORD` | `yvo` |
| `DB_SSLMODE` | `disable` |

`APP_KEY` y la contraseña `yvo` solo viven en el contenedor efímero de CI. La config tiene que tomar estos valores del entorno (`config.Env` en Goravel no los pisa con `.env`). El servidor de CI no usa SSL.

## Prueba e2e del flujo completo

[`tests/e2e/flujo-completo.mjs`](../tests/e2e/flujo-completo.mjs) recorre el producto como en la demo contra la API real, el WebSocket, el simulador y la web servida. Es un script de Node 22 o más, sin dependencias, y todo va en mock (`MAPS_PROVIDER=mock`, `PAYMENTS_PROVIDER=mock`, `EMAIL_PROVIDER=log`): no necesita claves.

Qué comprueba, en orden:

1. La API está sana y la base arriba.
2. Ana (negocio) cotiza Obarrio → Casco Antiguo, crea el envío y lo confirma. Recibe el PIN una sola vez y el enlace `/r/{token}`; el `GET` posterior no lo trae.
3. El rastreo público (`GET /rastreo/{token}`) está en `buscando`, sin monto, PIN, teléfono ni contenido. Un token que no existe da 404. La web sirve `/r/{token}`.
4. Permisos: Ana no puede asignar (403) y José no ve un envío que no es suyo (404).
5. WebSocket público con `token_rastreo`: `conexion.lista`, queda suscrito a `rastreo.{token}` y rechaza `envio.{id}` con `PROHIBIDO`.
6. Soporte (Carla) asigna a José en modo manual y el socket publica `envio.estado` `asignado`.
7. El admin arranca el simulador (`intervalo_ms` 150, hasta `en_camino`). Llegan `envio.ubicacion` por el socket con posiciones distintas y sin campos privados. Al terminar la ruta el rastreo queda `en_camino` (fase `en_camino` o `cerca`), con ruta, posición y nombre del repartidor, sin su id.
8. José entrega: un PIN equivocado da `422 PIN_INVALIDO` con 4 intentos restantes; el PIN bueno deja el envío `entregado`.
9. El rastreo (HTTP y socket) queda `entregado`, y Ana ve la línea de tiempo del envío y no puede cancelarlo (409).

Cómo correrla:

```bash
./scripts/e2e.sh          # Linux, macOS o Git Bash
./scripts/e2e.ps1         # Windows
```

El script levanta el [docker-compose.yml](../docker-compose.yml) de la demo (#60) en un proyecto aparte (`yvo-e2e`, API en :3100 y web en :5273, para no chocar con la demo en :3000/:5173), corre la prueba y borra el stack con sus datos. Opciones: `--dejar` / `-Dejar` lo deja arriba; `--actual` / `-Actual` prueba la demo que ya está en :3000 y :5173 sin levantar nada.

La prueba usa a José, el repartidor simulado: lo asigna y lo deja con su envío entregado, así que vuelve a quedar disponible y se puede repetir contra el mismo stack. Si una corrida se corta a medias, José queda ocupado con ese envío y la siguiente falla al asignar (422 «Ese repartidor no está disponible»); por eso `scripts/e2e.sh` parte de un stack nuevo. Para limpiar la demo local: `./scripts/demo.sh --reset` y luego `./scripts/e2e.sh --actual`.

Variables para correr solo el script contra un stack ya arriba: `node tests/e2e/flujo-completo.mjs` con `E2E_API_URL` (por defecto `http://localhost:3000`), `E2E_WEB_URL` (`http://localhost:5173`) y `E2E_CLAVE` (`clave-demo-123`).

Los scripts salen con el código de la prueba (0 si pasa, distinto de 0 si falla), también después de apagar el stack. Para comprobarlo hay `E2E_FORZAR_FALLA=1`, que hace fallar el primer paso a propósito (`E2E_FORZAR_FALLA=1 ./scripts/e2e.sh; echo $?` debe imprimir un número distinto de 0).

No abre un navegador: comprueba lo que `/r/{token}` consume (la API pública y el socket) y que la web sirve esa ruta, pero no el dibujo del mapa.

En CI es el job `e2e`: corre si cambió `backend/**`, `web/**`, `docker-compose.yml`, `scripts/demo.*`, `scripts/e2e.*`, `tests/e2e/**` o los workflows, y ejecuta `./scripts/e2e.sh` (construye las imágenes de la API y la web, así que tarda unos minutos más que los otros jobs).

## Web y mobile

Cada uno es un paquete Node en la raíz de su carpeta, con `package.json`.

El gestor sale del lockfile. Si hay más de uno, gana el primero de esta lista y queda un aviso:

1. `pnpm-lock.yaml` → `pnpm install --frozen-lockfile`
2. `yarn.lock` → `yarn install --immutable` (Berry, lockfile con `__metadata`) o `--frozen-lockfile` (Yarn classic)
3. `bun.lock` o `bun.lockb` → `bun install --frozen-lockfile`
4. `package-lock.json` → `npm ci`
5. Sin lockfile → aviso y `npm install`

Para fijar la versión, declara `packageManager` en `package.json` (`pnpm@10.x`, `yarn@4.x`, `bun@1.x`, `npm@10.x`). Sin ese campo, pnpm queda en la 10, Yarn Berry en la 4 y Yarn classic en 1.22.22.

Node sale de `.nvmrc` o `.node-version`. Si no hay ninguno, es Node 24.

Scripts que debe exponer `web`:

| Script | Si falta | Ejemplo |
| --- | --- | --- |
| `lint` | se omite | `eslint .` |
| `typecheck` | `tsc --noEmit` si hay `tsconfig.json` | `tsc --noEmit` |
| `test` | se omite | `vitest run` |
| `build` | se omite | `vite build` |

`mobile` usa los tres primeros. No corre `build` (un export de Expo no entra en este CI).

`test` y `build` tienen que terminar solos. En Actions `CI=true`, así que un `vitest` o `jest` en modo watch se queda colgado: el script debe ser `vitest run` (o el equivalente que no observa el sistema de archivos).

Hay caché del store de npm, pnpm y Yarn, de la caché de Bun y de los módulos de Go.

## Ejemplo mínimo de `web/package.json`

```json
{
  "scripts": {
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "build": "vite build"
  },
  "packageManager": "pnpm@10.0.0"
}
```

`mobile` es igual, sin `build`.
