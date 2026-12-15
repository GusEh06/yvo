#!/usr/bin/env bash
# Levanta toda la demo de Yvo con un comando: Postgres, API (migra y siembra) y web.
#   ./scripts/demo.sh             levanta todo y dice las URLs
#   ./scripts/demo.sh --movil     opcional, sin verificar: intenta abrir Expo contra la API local (la demo normal no incluye la app móvil)
#   ./scripts/demo.sh --web-mocks la web usa los mocks en vez de la API
#   ./scripts/demo.sh --abajo     apaga todo (conserva los datos)
#   ./scripts/demo.sh --reset     apaga todo y borra la base
set -euo pipefail

cd "$(dirname "$0")/.."

movil=0; reset=0; abajo=0
for arg in "$@"; do
  case "$arg" in
    --movil) movil=1 ;;
    --web-mocks) export DEMO_WEB_MOCKS=true ;;
    --abajo) abajo=1 ;;
    --reset) reset=1 ;;
    -h|--help) sed -n '2,7p' "$0"; exit 0 ;;
    *) echo "x Opción desconocida: $arg" >&2; exit 1 ;;
  esac
done

falla() { echo "x $1" >&2; exit 1; }

command -v docker >/dev/null 2>&1 || falla "No encuentro Docker. Instálalo y vuelve a correr este script."
docker info >/dev/null 2>&1 || falla "Docker está instalado pero no responde. Arráncalo y vuelve a correr."

if [ "$reset" = 1 ]; then docker compose down -v; echo "Demo apagada y base borrada."; exit 0; fi
if [ "$abajo" = 1 ]; then docker compose down; echo "Demo apagada."; exit 0; fi

echo "Levantando Postgres, la API y la web. Tarda unos 10 minutos o más la primera vez y unos 6 con la caché caliente..."
if ! docker compose up -d --build --wait --wait-timeout 600; then
  docker compose logs --tail 40 api || true
  falla "La demo no levantó. Arriba están las últimas líneas de la API."
fi

if [ "${DEMO_WEB_MOCKS:-false}" = true ]; then modo="datos de ejemplo (mocks)"; else modo="API sembrada"; fi
cat <<EOF

Demo lista
  API    http://localhost:3000/api/v1/health
  Web    http://localhost:5173  ($modo)
  Seguimiento público: http://localhost:5173/r/<token>

Cuentas de demo (contraseña clave-demo-123):
  persona     maria@ejemplo.pa
  negocio     ana@ferreteriaelpuente.pa
  repartidor  ricardo.vega@yvo.pa  (lleva YVO-4K7M)
  repartidor  jose.mendoza@yvo.pa  (libre, para el simulador)
  soporte     carla@yvo.pa
  admin       admin@yvo.pa
Envío de demo YVO-4K7M: en camino con Ricardo Vega, PIN 4821.
EOF

if [ "$movil" = 1 ]; then
  command -v npx >/dev/null 2>&1 || falla "Para --movil hace falta Node.js (npx)."
  ip="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
  [ -n "${ip:-}" ] || ip="$(ipconfig getifaddr en0 2>/dev/null || true)"
  [ -n "${ip:-}" ] || ip=localhost
  echo
  echo "--movil es opcional y no está verificado. Intentando abrir Expo contra la API local (http://$ip:3000); hace falta un celular en la misma red o un emulador."
  cd mobile
  [ -d node_modules ] || npm install
  EXPO_PUBLIC_USE_MOCKS=false EXPO_PUBLIC_API_URL="http://$ip:3000" exec npx expo start
else
  echo
  echo "La demo levanta la API y la web; la app móvil no está incluida. (--movil es opcional y no está verificado.)"
  echo "Para apagar: ./scripts/demo.sh --abajo"
fi
