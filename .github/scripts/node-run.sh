#!/usr/bin/env bash
# Instala dependencias y corre lint, typecheck, test y, si RUN_BUILD=true, build.
# Un script ausente se omite con aviso. Un script presente que falla, falla el job.
set -euo pipefail

PKG="${1:?falta el paquete}"
MANAGER="${2:?falta el gestor}"

if [[ ! "$PKG" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "nombre de paquete inválido: $PKG" >&2
  exit 1
fi

case "$MANAGER" in
  npm | pnpm | yarn | bun) ;;
  *)
    echo "gestor no soportado: $MANAGER" >&2
    exit 1
    ;;
esac

cd "$PKG"

notice() {
  echo "::notice title=CI ${PKG}::$1"
}

has_script() {
  node -e '
    const fs = require("fs");
    const name = process.argv[1];
    let pkg;
    try {
      pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
    } catch (err) {
      console.error(err.message);
      process.exit(3);
    }
    const value = pkg.scripts && pkg.scripts[name];
    if (typeof value !== "string" || value.trim() === "") process.exit(1);
    if (name === "test" && value.includes("no test specified") && value.includes("exit 1")) {
      process.exit(2);
    }
    process.exit(0);
  ' "$1"
}

run_pm() {
  case "$MANAGER" in
    npm) npm run "$1" ;;
    pnpm) pnpm run "$1" ;;
    yarn) yarn run "$1" ;;
    bun) bun run "$1" ;;
  esac
}

run_if_present() {
  local name="$1"
  local code=0
  has_script "$name" || code=$?
  case "$code" in
    0)
      echo "::group::${PKG} ${name}"
      set +e
      run_pm "$name"
      local status=$?
      set -e
      echo "::endgroup::"
      if [[ "$status" -ne 0 ]]; then
        exit "$status"
      fi
      ;;
    1)
      notice "No hay script ${name}; se omite."
      ;;
    2)
      notice "El script ${name} es el placeholder de npm; se omite."
      ;;
    *)
      echo "No se pudo leer ${PKG}/package.json" >&2
      exit "$code"
      ;;
  esac
}

echo "::group::${PKG} install (${MANAGER})"
case "$MANAGER" in
  npm)
    if grep -Eq '"packageManager"[[:space:]]*:[[:space:]]*"npm@' package.json; then
      export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
      corepack enable
      corepack install
    fi
    if [[ -f package-lock.json ]]; then
      npm ci
    else
      npm install
    fi
    ;;
  pnpm)
    pnpm install --frozen-lockfile
    ;;
  yarn)
    if grep -q '^__metadata:' yarn.lock; then
      yarn install --immutable
    else
      yarn install --frozen-lockfile
    fi
    ;;
  bun)
    bun install --frozen-lockfile
    ;;
esac
echo "::endgroup::"

run_if_present lint

type_code=0
has_script typecheck || type_code=$?
if [[ "$type_code" -eq 0 ]]; then
  echo "::group::${PKG} typecheck"
  set +e
  run_pm typecheck
  type_status=$?
  set -e
  echo "::endgroup::"
  if [[ "$type_status" -ne 0 ]]; then
    exit "$type_status"
  fi
elif [[ "$type_code" -eq 3 ]]; then
  echo "No se pudo leer ${PKG}/package.json" >&2
  exit "$type_code"
elif [[ -f tsconfig.json && -f node_modules/typescript/bin/tsc ]]; then
  echo "::group::${PKG} tsc --noEmit"
  echo "No hay script typecheck; se ejecuta tsc --noEmit"
  set +e
  node node_modules/typescript/bin/tsc --noEmit
  type_status=$?
  set -e
  echo "::endgroup::"
  if [[ "$type_status" -ne 0 ]]; then
    exit "$type_status"
  fi
elif [[ -f tsconfig.json ]]; then
  notice "Hay tsconfig.json pero typescript no está instalado; se omite typecheck."
else
  notice "No hay script typecheck ni tsconfig.json; se omite typecheck."
fi

run_if_present test

if [[ "${RUN_BUILD:-false}" == "true" ]]; then
  run_if_present build
fi
