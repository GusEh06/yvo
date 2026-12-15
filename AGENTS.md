# Agentes de Yvo

Gus es el director humano del proyecto. Desde el 15 de diciembre de 2026 el desarrollo sigue **en local**, en su PC, con su suite de agentes de **Orca** (o el agente que él elija). El equipo anterior de bots (Asistech, Asiscode 1–3, AsisQA) quedó en pausa; su trabajo sigue en el historial y en los trailers de sus commits.

**Regla dura: nada de agentes en la nube ni de uso On-demand.** Todo se corre en la máquina local con `git` y `gh`.

## Lee esto primero

| Archivo | Para qué |
| --- | --- |
| [PRODUCT.md](PRODUCT.md) | Qué es Yvo, roles, flujos, tarifa, alcance, orden de recortes y guion de la demo |
| [DESIGN.md](DESIGN.md) | Marca y UI: paleta, tipografía, logo D, avatar, componentes, mapas y lo que **nunca** se hace |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Mapa del código: qué hay en cada carpeta y dónde va lo que falta |
| [WORKFLOW.md](WORKFLOW.md) | Ramas, commits, PRs, CI, tests y changelog |
| Épica **#64** en GitHub | Orden recomendado de las issues y camino crítico |

## Fuente de verdad

| Tema | Archivo |
| --- | --- |
| Problema y resultado | `specs/outcome.md` |
| Componentes y flujos | `specs/architecture.md` |
| Tarifa, estados, roles, PIN, tickets, sucursales | `specs/business-rules.md` |
| HTTP, errores, WebSocket | `specs/api.md` (el contrato) |
| Tablas | `specs/data-model.md` |
| Historias Given/When/Then | `specs/acceptance-criteria.md` |
| Bitácora de IA | `specs/ai-log.md` |
| Cuerpos de ejemplo | `docs/mocks/` |
| Claves e interruptores simulados | `docs/api-keys-setup.md` |
| CI | `docs/ci.md` |

Si `api.md` y `business-rules.md` no coinciden en un monto o un estado, manda `business-rules.md` y se corrigen juntos. No inventes rutas que no estén en `specs/api.md`.

## Cómo toma trabajo un agente

1. Abre la épica #64 y elige la primera issue abierta de tu área cuyas dependencias ya estén cerradas. El camino crítico es **#9 → #10 → #11 → #12 → #52 → #55 → #57 / #58 → #60 → #62**.
2. Comenta en la issue que la tomas.
3. Crea tu rama desde `main`: `agent/<rol>/<issue>-<slug>`. Si hay varios agentes a la vez, cada uno en su `git worktree`.
4. Implementa siguiendo el contrato, con tests.
5. Corre lint, typecheck y tests localmente (comandos en WORKFLOW.md).
6. Commits Conventional en español con el trailer `Agent: <nombre>` y autor `<Nombre> (agente)`.
7. `gh pr create` contra `main` con `Closes #N`, cómo se probó y una línea en CHANGELOG.md. Gus revisa y mergea.

## Correr el stack en local

Requisitos en la PC: Git, GitHub CLI (`gh`, con sesión de GusEh06), Go 1.25+, Node 24, Docker.

### Backend (API + Postgres)

```bash
cd backend
cp .env.example .env          # ya existe en la PC de Gus; no lo borres
go run . artisan key:generate
make docker-up                # Postgres 16 en :5432 y la API en :3000
# o, con Postgres arriba:
make migrate && make seed && make run
curl -sS http://localhost:3000/api/v1/health
```

Sin Go instalado, el backend corre en Docker (`docker compose up --build` dentro de `backend/`). Usuarios de demo: `make seed`, contraseña `SEED_USER_PASSWORD` (por defecto `clave-demo-123`), correos en `specs/api.md` (Reparto de la demo).

### Web

```bash
cd web
npm install
npm run dev                   # http://localhost:5173
```

Variables en `web/.env.local` (o `web/.env`): `VITE_API_URL`, `VITE_USE_MOCKS`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAPS_MAP_ID`, `VITE_STRIPE_PUBLISHABLE_KEY`.

### Móvil

```bash
cd mobile
npm install
npx expo start                # o: npx expo start --web
```

Variables en `mobile/.env`: `EXPO_PUBLIC_API_URL` (en un celular físico, la IP de la PC, no `localhost`), `EXPO_PUBLIC_USE_MOCKS`, `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`, `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY`. Lee `mobile/AGENTS.md` antes de tocar APIs de Expo.

### Mocks

Por defecto todo corre sin backend ni claves: `VITE_USE_MOCKS=true`, `EXPO_PUBLIC_USE_MOCKS=true`, `MAPS_PROVIDER=mock`, `PAYMENTS_PROVIDER=mock`, `EMAIL_PROVIDER=log`. Para probar contra la API real, pon los mocks del cliente en `false` y levanta el backend.

Los `.env` están en `.gitignore`. Las claves de Google y Stripe las pone Gus en su PC; nunca van en commits, issues, PRs ni chats.

## Reglas

- Todo cambio a `main` entra por PR, con CI en verde y tests. Gus mergea.
- Cada agente se queda en el área de su issue. Si necesita tocar otra, lo dice en el PR.
- `specs/api.md` es el contrato: un cambio de JSON va primero en un PR solo de contrato.
- La UI sigue DESIGN.md al pie de la letra: español de Panamá de tú, sin etiquetas chiquitas en esquinas, sin pastillas tipo «En vivo», sin look de dashboard genérico. El avatar es el foco de la marca.
- El flujo del repartidor y el seguimiento en vivo no se recortan. Orden de recortes en PRODUCT.md.

## Skills

Los skills por rol siguen en `.cursor/skills/` y sirven como guía para cualquier agente, aunque nombren al equipo anterior:

- `.cursor/skills/backend/SKILL.md` — API Go + Goravel
- `.cursor/skills/web/SKILL.md` — web React + Vite + shadcn/ui
- `.cursor/skills/mobile/SKILL.md` — app Expo
- `.cursor/skills/qa/SKILL.md` — pruebas y CI
- `.cursor/skills/pm/SKILL.md` — specs, issues y docs
- `backend/.agents/skills/goravel-development/SKILL.md` — Goravel

## Historial de agentes

| Agente | Rol que tuvo | Trailer |
| --- | --- | --- |
| Grok Bot | Supervisión, marca y este handoff | `Agent: Grok Bot` / `Agent: grok-bot` |
| Asistech | PM: issues, specs y docs | `Agent: asistech-pm` |
| Asiscode 1 | Backend | `Agent: asiscode-1` |
| Asiscode 2 | Web | `Agent: asiscode-2` |
| Asiscode 3 | Móvil | `Agent: asiscode-3` |
| AsisQA | Pruebas, CI y revisión | `Agent: asisqa` |

Las etiquetas `agente:*` quedan solo en issues cerradas. Las abiertas llevan `owner:gus-orca`.
