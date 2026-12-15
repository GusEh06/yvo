#!/usr/bin/env bash
# Prueba e2e del flujo completo (issue #62): levanta la demo en un proyecto de Compose aparte,
# corre tests/e2e/flujo-completo.mjs y la apaga. Maps, pagos y correo van en mock: sin claves.
#   ./scripts/e2e.sh            levanta el stack (proyecto yvo-e2e, API :3100, web :5273), prueba y lo borra
#   ./scripts/e2e.sh --dejar    igual, pero deja el stack arriba al terminar (para mirar la web)
#   ./scripts/e2e.sh --actual   no levanta nada: prueba la demo que ya está en :3000 y :5173
#                               (gasta a José: para repetir hay que correr ./scripts/demo.sh --reset)
# Hace falta Docker (menos con --actual) y Node 22 o más.
set -euo pipefail

cd "$(dirname "$0")/.."

dejar=0; actual=0
for arg in "$@"; do
  case "$arg" in
    --dejar) dejar=1 ;;
    --actual) actual=1 ;;
    -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
    *) echo "x Opción desconocida: $arg" >&2; exit 1 ;;
  esac
done

command -v node >/dev/null 2>&1 || { echo "x No encuentro Node. Hace falta Node 22 o más." >&2; exit 1; }
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || { echo "x Hace falta Node 22 o más (tienes $(node -v))." >&2; exit 1; }

if [ "$actual" -eq 1 ]; then
  api_puerto=3000; web_puerto=5173
else
  command -v docker >/dev/null 2>&1 || { echo "x No encuentro Docker." >&2; exit 1; }
  proyecto="${E2E_PROYECTO:-yvo-e2e}"
  api_puerto="${E2E_API_PORT:-3100}"; web_puerto="${E2E_WEB_PORT:-5273}"
  export DEMO_API_PORT="$api_puerto" DEMO_WEB_PORT="$web_puerto" DEMO_API_URL="http://localhost:$api_puerto"
  compose() { docker compose -p "$proyecto" "$@"; }
  apagar() {
    if [ "$dejar" -eq 1 ]; then
      echo "Stack e2e arriba: API http://localhost:$api_puerto, web http://localhost:$web_puerto. Apagar: docker compose -p $proyecto down -v"
    else
      compose down -v >/dev/null 2>&1 || true
    fi
  }
  compose down -v >/dev/null 2>&1 || true
  trap apagar EXIT
  echo "Levantando el stack de la demo ($proyecto)..."
  compose up -d --build --wait --wait-timeout 900 || { compose logs --tail 60 api; echo "x El stack no levantó." >&2; exit 1; }
fi

export E2E_API_URL="http://localhost:$api_puerto" E2E_WEB_URL="http://localhost:$web_puerto"
# Se guarda el código de salida de la prueba y se sale con él después de apagar el stack (trap EXIT).
# Con "if ! node ...; then codigo=$?" el código siempre sería 0: "!" invierte el estado.
set +e
node tests/e2e/flujo-completo.mjs
codigo=$?
set -e
if [ "$codigo" -ne 0 ] && [ "$actual" -eq 0 ]; then compose logs --tail 80 api || true; fi
exit "$codigo"
