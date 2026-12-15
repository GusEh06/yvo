#!/usr/bin/env bash
# Decide qué paquetes tienen código listo para CI. Un paquete ausente
# termina en aviso y no se marca como listo; no es un fallo.
set -euo pipefail

notice() {
  echo "::notice title=CI::$1"
}

ready_backend=false
ready_web=false
ready_mobile=false

if [[ "${FILTER_BACKEND:-}" == "true" ]]; then
  if [[ ! -d backend ]]; then
    notice "La carpeta backend/ no existe; se omite vet, lint, build y tests."
  elif [[ ! -f backend/go.mod ]]; then
    notice "backend/go.mod no existe; se omite vet, lint, build y tests."
  else
    ready_backend=true
  fi
fi

consider_node() {
  local name="$1"
  local result_var="$2"
  if [[ ! -d "$name" ]]; then
    notice "La carpeta ${name}/ no existe; se omite lint, typecheck y tests."
    return
  fi
  if [[ ! -f "$name/package.json" ]]; then
    notice "${name}/package.json no existe; se omite lint, typecheck y tests."
    return
  fi
  printf -v "$result_var" '%s' true
}

if [[ "${FILTER_WEB:-}" == "true" ]]; then
  consider_node web ready_web
fi

if [[ "${FILTER_MOBILE:-}" == "true" ]]; then
  consider_node mobile ready_mobile
fi

if [[ -f .github/workflows/backend.yml ]]; then
  echo "::warning::.github/workflows/backend.yml duplica ci.yml y hay que borrarlo. El job sigue: el orden de fusión con ese workflow no debe poner otros PR en rojo."
fi

{
  printf 'backend=%s\n' "$ready_backend"
  printf 'web=%s\n' "$ready_web"
  printf 'mobile=%s\n' "$ready_mobile"
} >>"${GITHUB_OUTPUT:?GITHUB_OUTPUT no está definido}"
