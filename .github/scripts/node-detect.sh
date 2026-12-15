#!/usr/bin/env bash
# Detecta gestor, versión de Node y lockfile de un paquete. Escribe
# salidas para actions. No instala nada.
set -euo pipefail

PKG="${1:?falta el nombre del paquete}"

if [[ ! "$PKG" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "nombre de paquete inválido: $PKG" >&2
  exit 1
fi

notice() {
  echo "::notice title=CI ${PKG}::$1"
}

ready=false
manager=
node_version=24
cache=
cache_dependency_path=
package_json="${PKG}/package.json"
pm_version=
yarn_spec=

read_version_file() {
  local file="$1"
  local value
  value="$(tr -d '[:space:]' <"$file")"
  if [[ -z "$value" ]]; then
    return
  fi
  if [[ ! "$value" =~ ^[vV]?[A-Za-z0-9._/-]+$ ]]; then
    notice "Versión de Node ilegible en ${file}; se usa Node ${node_version}."
    return
  fi
  node_version="$value"
}

if [[ -d "$PKG" && -f "$PKG/package.json" ]]; then
  ready=true

  if [[ -f "$PKG/.nvmrc" ]]; then
    read_version_file "$PKG/.nvmrc"
  elif [[ -f "$PKG/.node-version" ]]; then
    read_version_file "$PKG/.node-version"
  fi

  lock_count=0
  [[ -f "$PKG/pnpm-lock.yaml" ]] && lock_count=$((lock_count + 1))
  [[ -f "$PKG/yarn.lock" ]] && lock_count=$((lock_count + 1))
  if [[ -f "$PKG/bun.lock" || -f "$PKG/bun.lockb" ]]; then
    lock_count=$((lock_count + 1))
  fi
  [[ -f "$PKG/package-lock.json" ]] && lock_count=$((lock_count + 1))

  if [[ -f "$PKG/pnpm-lock.yaml" ]]; then
    manager=pnpm
  elif [[ -f "$PKG/yarn.lock" ]]; then
    manager=yarn
  elif [[ -f "$PKG/bun.lock" || -f "$PKG/bun.lockb" ]]; then
    manager=bun
  elif [[ -f "$PKG/package-lock.json" ]]; then
    manager=npm
  else
    manager=npm
    notice "No hay lockfile; se usará npm install en lugar de npm ci."
  fi

  if [[ "$lock_count" -gt 1 ]]; then
    notice "Hay varios lockfiles; se usa ${manager}."
  fi

  case "$manager" in
    npm)
      if [[ -f "$PKG/package-lock.json" ]]; then
        cache=npm
        cache_dependency_path="${PKG}/package-lock.json"
      fi
      ;;
    pnpm)
      cache=pnpm
      cache_dependency_path="${PKG}/pnpm-lock.yaml"
      if ! grep -Eq '"packageManager"[[:space:]]*:[[:space:]]*"pnpm@' "$PKG/package.json"; then
        pm_version=10
      fi
      ;;
    yarn)
      cache_dependency_path="${PKG}/yarn.lock"
      if grep -Eq '"packageManager"[[:space:]]*:[[:space:]]*"yarn@' "$PKG/package.json"; then
        yarn_spec=packageManager
      elif grep -q '^__metadata:' "$PKG/yarn.lock"; then
        yarn_spec=yarn@4
      else
        yarn_spec=yarn@1.22.22
      fi
      ;;
    bun)
      if [[ -f "$PKG/bun.lock" ]]; then
        cache_dependency_path="${PKG}/bun.lock"
      else
        cache_dependency_path="${PKG}/bun.lockb"
      fi
      pm_version=latest
      if grep -Eq '"packageManager"[[:space:]]*:[[:space:]]*"bun@' "$PKG/package.json"; then
        spec="$(sed -n 's/.*"packageManager"[[:space:]]*:[[:space:]]*"bun@\([^"]*\)".*/\1/p' "$PKG/package.json" | head -1)"
        spec="${spec%%+*}"
        if [[ "$spec" =~ ^[A-Za-z0-9._-]+$ ]]; then
          pm_version="$spec"
        fi
      fi
      ;;
  esac
fi

{
  printf 'ready=%s\n' "$ready"
  printf 'manager=%s\n' "$manager"
  printf 'node_version=%s\n' "$node_version"
  printf 'cache=%s\n' "$cache"
  printf 'cache_dependency_path=%s\n' "$cache_dependency_path"
  printf 'package_json=%s\n' "$package_json"
  printf 'pm_version=%s\n' "$pm_version"
  printf 'yarn_spec=%s\n' "$yarn_spec"
} >>"${GITHUB_OUTPUT:?GITHUB_OUTPUT no está definido}"
