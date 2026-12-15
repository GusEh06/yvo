# Yvo

Delivery a tarifa fija, con seguimiento en vivo, para negocios que no quieren un precio que cambie como en Uber, y también para personas.

El precio sale de la distancia. No sube de noche, ni con el tráfico, ni en temporada. Quien envía ve el monto antes de confirmar. Quien espera el paquete abre un enlace: si tiene la app, se abre la app; si no, el navegador. Ahí se ve al repartidor hasta la entrega.

Proyecto final de Tópicos Especiales II, Universidad Tecnológica de Panamá, grupo 1GS-241. Estudiante: Gus. Profesor: Regis Rivera. La entrega en Teams es el miércoles 16 de diciembre de 2026, a las 5:30 p. m. (hora de Panamá). La exposición es el mismo día, de 6:30 p. m. a 8:30 p. m., salón 3-320.

[![CI](https://github.com/GusEh06/yvo/actions/workflows/ci.yml/badge.svg)](https://github.com/GusEh06/yvo/actions/workflows/ci.yml)

El contrato de lint, typecheck y tests está en [docs/ci.md](docs/ci.md).

## Cómo está armado

Gus dirige. Desde el 15 de diciembre de 2026 el desarrollo sigue en local con su suite de agentes de Orca, sin agentes en la nube. Cómo trabaja cualquier agente: [AGENTS.md](AGENTS.md) y [WORKFLOW.md](WORKFLOW.md). Lo que falta y en qué orden: la épica [#64](https://github.com/GusEh06/yvo/issues/64).

```
backend/     API Go + Goravel. Scaffold del PR #28
web/         React + Vite + shadcn/ui
mobile/      Expo. Persona, negocio y repartidor
specs/       Contrato, reglas, modelo y criterios
docs/        Diagrama original, mocks, guía de claves y CI
branding/    Logo, avatar, tokens y guía de marca
```

| Qué | Dónde |
| --- | --- |
| Producto, roles, flujos y demo (resumen) | [PRODUCT.md](PRODUCT.md) |
| Marca y reglas de UI | [DESIGN.md](DESIGN.md) |
| Mapa del código | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Ramas, commits, PRs y CI | [WORKFLOW.md](WORKFLOW.md) |
| Problema y resultado | [specs/outcome.md](specs/outcome.md) |
| Arquitectura (original y la del prototipo) | [specs/architecture.md](specs/architecture.md) |
| Tarifa, estados, roles, PIN, tickets | [specs/business-rules.md](specs/business-rules.md) |
| API REST y WebSockets | [specs/api.md](specs/api.md) |
| Tablas | [specs/data-model.md](specs/data-model.md) |
| Criterios Given/When/Then | [specs/acceptance-criteria.md](specs/acceptance-criteria.md) |
| Bitácora de IA | [specs/ai-log.md](specs/ai-log.md) |
| Respuestas de ejemplo | [docs/mocks/](docs/mocks/README.md) |
| Claves de Maps, Stripe y Resend | [docs/api-keys-setup.md](docs/api-keys-setup.md) |
| CI | [docs/ci.md](docs/ci.md) |

`specs/api.md` es el contrato. Web y móvil pueden construir hoy contra `docs/mocks/`.

## Datos simulados

No hace falta ninguna clave para desarrollar. Los interruptores y el paso a paso están en [docs/api-keys-setup.md](docs/api-keys-setup.md) (PR #30). Las plantillas `.env.example` vienen en ese PR: aquí no se duplican.

| Variable | Dónde | Defecto |
| --- | --- | --- |
| `MAPS_PROVIDER` | backend | `mock` |
| `PAYMENTS_PROVIDER` | backend | `mock` |
| `EMAIL_PROVIDER` | backend | `log` |
| `VITE_USE_MOCKS` | web | `true` |
| `EXPO_PUBLIC_USE_MOCKS` | móvil | `true` |

Con `VITE_USE_MOCKS` o `EXPO_PUBLIC_USE_MOCKS` en `true`, el cliente lee los JSON de `docs/mocks/` y no llama a la API.

## Correr la demo

Un comando levanta Postgres, la API (migra y siembra al arrancar) y la web. Hace falta Docker. No hace falta ninguna clave: Maps, pagos y correo van en mock (`MAPS_PROVIDER=mock`, `PAYMENTS_PROVIDER=mock`, `EMAIL_PROVIDER=log`, que es la bandeja simulada).

```powershell
# Windows
./scripts/demo.ps1
```

```bash
# macOS / Linux / Git Bash
./scripts/demo.sh
```

Tarda unos 10 minutos o más la primera vez (compila la API y la web, y baja los módulos de Go) y unos 6 minutos con la caché de Docker caliente. Al terminar quedan:

| Qué | URL |
| --- | --- |
| API | http://localhost:3000/api/v1/health |
| Web | http://localhost:5173 |

Las cuentas de demo (una por rol, contraseña `clave-demo-123`) y el envío `YVO-4K7M` con PIN `4821` salen impresos al final y están en [backend/README.md](backend/README.md).

| Opción (ps1 / sh) | Qué hace |
| --- | --- |
| `-Movil` / `--movil` | Opcional y **no verificado**: intenta abrir Expo contra la API local, con `EXPO_PUBLIC_USE_MOCKS=false` y la IP de tu equipo (hace falta un celular en la misma red o un emulador). El comando normal no levanta la app móvil |
| `-WebMocks` / `--web-mocks` | La web usa los datos de `docs/mocks/` en vez de la API |
| `-Abajo` / `--abajo` | Apaga todo y conserva los datos |
| `-Reset` / `--reset` | Apaga todo y borra la base |

La demo usa su propio proyecto de Compose (`yvo-demo`) y no publica el puerto 5432, así que no choca con el Postgres de `backend/docker-compose.yml`. Las variables opcionales (`DEMO_API_URL`, `DEMO_API_PORT`, `DEMO_WEB_PORT`, `DEMO_WEB_MOCKS`, `DEMO_POSTGRES_PORT`) se pasan como variables de entorno al comando.

### Prueba e2e

`./scripts/e2e.sh` (o `./scripts/e2e.ps1` en Windows) levanta la demo en un proyecto aparte, recorre el flujo completo (Ana cotiza y confirma, soporte asigna a José, el simulador mueve al repartidor, el rastreo público lo ve y José entrega con el PIN) y apaga todo. Todo en mock, sin claves. Qué prueba y sus opciones: [docs/ci.md](docs/ci.md#prueba-e2e-del-flujo-completo).

## Cómo correr cada parte

### API

El scaffold del [PR #28](https://github.com/GusEh06/yvo/pull/28) ya está en `backend/`: Go 1.25, Goravel 1.18, PostgreSQL 16, puerto 3000. El detalle del arranque está en [backend/README.md](backend/README.md).

```bash
cd backend
cp .env.example .env
go run . artisan key:generate
make docker-up
curl -sS http://localhost:3000/api/v1/health
```

Con Postgres arriba responde `200`:

```json
{"status":"ok","service":"yvo-api","database":"up"}
```

Si la base no responde, `503` y `"database":"down"`. No lleva token y el cuerpo no va dentro de `datos`. El detalle está en [specs/api.md](specs/api.md).

Las variables de Maps, Stripe y Resend se copian desde la guía al `backend/.env`. En mock no hace falta.

### Web

La web está en `web/`: crear envío, seguimiento público `/r/:token` y mesa de soporte (PRs #43, #44, #45 y #47). Falta el login (#56) y conectarla a la API real (#57).

```bash
cd web
npm install
npm run dev
```

Arranca con `VITE_USE_MOCKS=true`. Vite suele usar `http://localhost:5173`.

### Móvil

La app está en `mobile/`: repartidor con simulador local, cotizar y seguimiento (PRs #46, #48, #50 y #51). Falta conectarla a la API real (#58). Detalle en [mobile/README.md](mobile/README.md).

```bash
cd mobile
npm install
npx expo start
```

Arranca con `EXPO_PUBLIC_USE_MOCKS=true`. El recorrido de demostración está en [docs/mocks/ruta-simulador-panama.json](docs/mocks/ruta-simulador-panama.json): Obarrio a Casco Antiguo.

### CI

En cada pull request hacia `main` corre el workflow [CI](https://github.com/GusEh06/yvo/actions/workflows/ci.yml). El job `Cambios` decide qué paquetes entran. El contrato está en [docs/ci.md](docs/ci.md) (PR #31).

## Marca

La gota magenta con ojos es el logo D, en `branding/logo/yvo-d-*`. El avatar vivo está en `branding/avatar/YvoAvatar.tsx`. Tokens: `branding/tokens/yvo-tokens.css`.

Magenta `#E8317F`. Naranja `#FF9A3D`, solo para secciones. Jade `#14B8A6`. Rubor `#FFF4F7`. Berenjena `#2A1230`. Modo oscuro azul noche `#0B1224`.

La interfaz va en español de Panamá, de tú. Sin etiquetas chiquitas en las esquinas y sin pastillas de «En vivo».

## Entrega del curso

| Lo que pide la guía | Dónde está | Estado en este PR |
| --- | --- | --- |
| Repositorio con ramas, issues, commits y PRs | [AGENTS.md](AGENTS.md) | Reglas listas. El código entra en otros PRs |
| Specs (outcome, architecture, business-rules, api, acceptance, ai-log) | `specs/` | Listas |
| Modelo de datos | [specs/data-model.md](specs/data-model.md) | Listo |
| Diagrama de arquitectura | [docs/architecture/](docs/architecture/README.md) y [specs/architecture.md](specs/architecture.md) | Original conservado. El del prototipo está escrito |
| README y changelog | este archivo y [CHANGELOG.md](CHANGELOG.md) | Listos |
| Pruebas automatizadas y unitarias | [docs/ci.md](docs/ci.md) (PR #31) y las issues #6 y #17 | El workflow CI ya está en main. Las pruebas de producto siguen pendientes |
| Aplicación | `backend/`, `web/`, `mobile/` | Backend con auth y tarifa; web y móvil con sus flujos sobre mocks. Falta el backend de envíos (#9, #11, #12) y la integración (épica #64) |
