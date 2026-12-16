<#
.SYNOPSIS
  Levanta toda la demo de Yvo con un comando: Postgres, API (migra y siembra) y web.
.EXAMPLE
  ./scripts/demo.ps1             # levanta todo y dice las URLs
  ./scripts/demo.ps1 -Movil      # opcional, sin verificar: intenta abrir Expo contra la API local (la demo normal no incluye la app móvil)
  ./scripts/demo.ps1 -WebMocks   # la web usa los mocks en vez de la API
  ./scripts/demo.ps1 -MapsMock   # rutas en mock aunque backend/.env tenga GOOGLE_MAPS_SERVER_KEY
  ./scripts/demo.ps1 -Abajo      # apaga todo (conserva los datos)
  ./scripts/demo.ps1 -Reset      # apaga todo y borra la base
#>
param(
  [switch]$Movil,
  [switch]$WebMocks,
  [switch]$MapsMock,
  [switch]$Abajo,
  [switch]$Reset
)

# Con 'Stop', Windows PowerShell 5.1 trata el texto de progreso de docker (stderr) como error.
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

function Falla($texto) { Write-Host "x $texto" -ForegroundColor Red; exit 1 }

# LeerEnv devuelve el valor de una variable de un archivo .env, o '' si no está. Nunca lo imprime.
function LeerEnv($archivo, $nombre) {
  if (-not (Test-Path $archivo)) { return '' }
  foreach ($linea in Get-Content $archivo) {
    if ($linea -match "^\s*$nombre\s*=(.*)$") { return $Matches[1].Trim().Trim('"').Trim("'") }
  }
  return ''
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Falla 'No encuentro Docker. Instala Docker Desktop y vuelve a correr este script.' }
docker info 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { Falla 'Docker está instalado pero no responde. Abre Docker Desktop, espera a que arranque y vuelve a correr.' }

if ($Abajo -or $Reset) {
  if ($Reset) { docker compose down -v } else { docker compose down }
  if ($LASTEXITCODE -ne 0) { Falla 'No se pudo apagar la demo.' }
  Write-Host 'Demo apagada.' -ForegroundColor Green
  exit 0
}

if ($WebMocks) { $env:DEMO_WEB_MOCKS = 'true' }

# Mapas: con GOOGLE_MAPS_SERVER_KEY en backend/.env la API pide rutas reales (Routes API); si no, mock.
$claveMaps = LeerEnv (Join-Path $raiz 'backend/.env') 'GOOGLE_MAPS_SERVER_KEY'
if ($claveMaps -and -not $MapsMock) {
  $env:MAPS_PROVIDER = 'google'
  $env:GOOGLE_MAPS_SERVER_KEY = $claveMaps
  $modoMapas = 'Google (clave de backend/.env)'
}
else {
  $env:MAPS_PROVIDER = 'mock'
  Remove-Item Env:GOOGLE_MAPS_SERVER_KEY -ErrorAction SilentlyContinue
  $modoMapas = 'mock (sin clave)'
}
$claveMaps = $null
# El mapa de Google: web/.env no entra a la imagen, así que la llave y el Map ID se pasan como build args.
# Se leen de web/.env.local o web/.env si no vienen ya en el entorno. Los valores nunca se imprimen.
function LeerVariableWeb($nombre) {
  foreach ($archivo in @('web/.env.local', 'web/.env')) {
    if (-not (Test-Path $archivo)) { continue }
    $linea = Get-Content $archivo -Encoding UTF8 | Where-Object { $_ -match "^\s*$nombre\s*=" } | Select-Object -Last 1
    if ($linea) { return ($linea -replace "^\s*$nombre\s*=\s*", '').Trim().Trim('"').Trim("'") }
  }
  return ''
}
foreach ($nombre in @('VITE_GOOGLE_MAPS_API_KEY', 'VITE_GOOGLE_MAPS_MAP_ID', 'VITE_GOOGLE_MAPS_ESTILO_LISTO')) {
  if (-not [Environment]::GetEnvironmentVariable($nombre)) {
    $valor = LeerVariableWeb $nombre
    if ($valor) { Set-Item -Path "Env:$nombre" -Value $valor }
  }
}
$mapa = if ($env:VITE_GOOGLE_MAPS_API_KEY -and $env:VITE_GOOGLE_MAPS_MAP_ID) { 'Google Maps' } else { 'OpenStreetMap (falta VITE_GOOGLE_MAPS_API_KEY o VITE_GOOGLE_MAPS_MAP_ID en web/.env)' }

Write-Host 'Levantando Postgres, la API y la web. Tarda unos 10 minutos o más la primera vez y unos 6 con la caché caliente...' -ForegroundColor Cyan
docker compose up -d --build --wait --wait-timeout 600
if ($LASTEXITCODE -ne 0) {
  docker compose logs --tail 40 api
  Falla 'La demo no levantó. Arriba están las últimas líneas de la API.'
}

$modoWeb = if ($WebMocks) { 'datos de ejemplo (mocks)' } else { 'API sembrada' }
Write-Host ''
Write-Host 'Demo lista' -ForegroundColor Green
Write-Host '  API    http://localhost:3000/api/v1/health'
Write-Host "  Web    http://localhost:5173  ($modoWeb)"
Write-Host "  Rutas  $modoMapas"
Write-Host "  Mapa   $mapa"
Write-Host '  Seguimiento público: http://localhost:5173/r/<token>'
Write-Host ''
Write-Host 'Cuentas de demo (contraseña clave-demo-123):'
Write-Host '  persona     maria@ejemplo.pa'
Write-Host '  negocio     ana@ferreteriaelpuente.pa'
Write-Host '  repartidor  ricardo.vega@yvo.pa  (lleva YVO-4K7M)'
Write-Host '  repartidor  jose.mendoza@yvo.pa  (libre, para el simulador)'
Write-Host '  soporte     carla@yvo.pa'
Write-Host '  admin       admin@yvo.pa'
Write-Host 'Envío de demo YVO-4K7M: en camino con Ricardo Vega, PIN 4821.'

if ($Movil) {
  if (-not (Get-Command npx -ErrorAction SilentlyContinue)) { Falla 'Para -Movil hace falta Node.js (npx).' }
  $ip = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' -and $_.PrefixOrigin -ne 'WellKnown' } |
    Select-Object -First 1 -ExpandProperty IPAddress)
  if (-not $ip) { $ip = 'localhost' }
  Write-Host ''
  Write-Host "-Movil es opcional y no está verificado. Intentando abrir Expo contra la API local (http://${ip}:3000); hace falta un celular en la misma red o un emulador." -ForegroundColor Cyan
  $cmd = "`$env:EXPO_PUBLIC_USE_MOCKS='false'; `$env:EXPO_PUBLIC_API_URL='http://${ip}:3000'; if (-not (Test-Path node_modules)) { npm install }; npx expo start"
  Start-Process -FilePath (Get-Process -Id $PID).Path -WorkingDirectory (Join-Path $raiz 'mobile') -ArgumentList '-NoExit', '-Command', $cmd
}
else {
  Write-Host ''
  Write-Host 'La demo levanta la API y la web; la app móvil no está incluida. (-Movil es opcional y no está verificado.)'
}
Write-Host 'Para apagar: ./scripts/demo.ps1 -Abajo'
