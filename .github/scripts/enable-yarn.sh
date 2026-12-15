#!/usr/bin/env bash
# Activa Yarn con Corepack antes de instalar. SPEC es "packageManager"
# para respetar el campo de package.json, o un rango tipo yarn@4.
set -euo pipefail

PKG="${1:?falta el paquete}"
SPEC="${2:?falta la especificación de Yarn}"

if [[ ! "$PKG" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "nombre de paquete inválido: $PKG" >&2
  exit 1
fi

cd "$PKG"
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
corepack enable
if [[ "$SPEC" == "packageManager" ]]; then
  corepack install
else
  corepack prepare "$SPEC" --activate
fi
