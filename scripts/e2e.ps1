<#
.SYNOPSIS
  Prueba e2e del flujo completo (issue #62): levanta la demo en un proyecto de Compose aparte,
  corre tests/e2e/flujo-completo.mjs y la apaga. Maps, pagos y correo van en mock: sin claves.
.EXAMPLE
  ./scripts/e2e.ps1            # levanta el stack (proyecto yvo-e2e, API :3100, web :5273), prueba y lo borra
  ./scripts/e2e.ps1 -Dejar     # igual, pero deja el stack arriba al terminar
  ./scripts/e2e.ps1 -Actual    # no levanta nada: prueba la demo que ya está en :3000 y :5173 (gasta a José: para repetir, demo.ps1 -Reset)
#>
param(
  [switch]$Dejar,
  [switch]$Actual
)

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

function Falla($texto) { Write-Host "x $texto" -ForegroundColor Red; exit 1 }

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Falla 'No encuentro Node. Hace falta Node 22 o más.' }
if ([int](node -p "process.versions.node.split('.')[0]") -lt 22) { Falla "Hace falta Node 22 o más (tienes $(node -v))." }

$proyecto = if ($env:E2E_PROYECTO) { $env:E2E_PROYECTO } else { 'yvo-e2e' }
if ($Actual) {
  $apiPuerto = '3000'; $webPuerto = '5173'
} else {
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Falla 'No encuentro Docker.' }
  docker info 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { Falla 'Docker no responde. Abre Docker Desktop y vuelve a correr.' }
  $apiPuerto = if ($env:E2E_API_PORT) { $env:E2E_API_PORT } else { '3100' }
  $webPuerto = if ($env:E2E_WEB_PORT) { $env:E2E_WEB_PORT } else { '5273' }
  $env:DEMO_API_PORT = $apiPuerto; $env:DEMO_WEB_PORT = $webPuerto; $env:DEMO_API_URL = "http://localhost:$apiPuerto"
  docker compose -p $proyecto down -v 2>&1 | Out-Null
  Write-Host "Levantando el stack de la demo ($proyecto)..." -ForegroundColor Cyan
  docker compose -p $proyecto up -d --build --wait --wait-timeout 900
  if ($LASTEXITCODE -ne 0) {
    docker compose -p $proyecto logs --tail 60 api
    Falla 'El stack no levantó.'
  }
}

$env:E2E_API_URL = "http://localhost:$apiPuerto"; $env:E2E_WEB_URL = "http://localhost:$webPuerto"
node tests/e2e/flujo-completo.mjs
$codigo = $LASTEXITCODE
if ($codigo -ne 0 -and -not $Actual) { docker compose -p $proyecto logs --tail 80 api }

if (-not $Actual) {
  if ($Dejar) {
    Write-Host "Stack e2e arriba: API http://localhost:$apiPuerto, web http://localhost:$webPuerto. Apagar: docker compose -p $proyecto down -v"
  } else {
    docker compose -p $proyecto down -v 2>&1 | Out-Null
  }
}
exit $codigo
