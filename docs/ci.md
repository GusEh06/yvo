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
