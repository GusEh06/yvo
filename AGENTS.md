# Agentes de Yvo

Gus es el director humano. Grok Bot supervisa el trabajo de los agentes y le reporta a Gus. Los agentes no mergean a `main`.

| Quién | Hace | Trailer del commit | Toca |
| --- | --- | --- | --- |
| Gus | Decide, aprueba y mergea | Ninguno | Lo que él quiera, en ramas `human/...` |
| Grok Bot | Supervisa y le reporta a Gus | `Agent: grok-bot` | No escribe producto salvo que Gus lo pida |
| Asistech | Issues, backlog, specs y docs | `Agent: asistech-pm` | `specs/`, `docs/`, `AGENTS.md`, `.cursor/skills/`, `.github/`, `README.md`, `CHANGELOG.md`, `branding/` |
| Asiscode 1 | Backend y API | `Agent: asiscode-1` | `backend/` |
| Asiscode 2 | Web | `Agent: asiscode-2` | `web/` |
| Asiscode 3 | Móvil y simulador en la app | `Agent: asiscode-3` | `mobile/` |
| AsisQA | Pruebas, CI y revisión de PRs | `Agent: asisqa` | `.github/workflows/` y las pruebas que acuerde. No reescribe features |

El simulador de la ruta corre en el backend (Asiscode 1). La pantalla que lo dispara y el mapa son de Asiscode 3.

## Ramas

- Agente: `agent/<rol>/<issue>-<slug>`. Roles: `pm`, `backend`, `web`, `mobile`, `qa`. Ejemplo: `agent/backend/8-motor-tarifa-h3`.
- Gus: `human/<slug>`.
- La base documental de F0 está en `agent/pm/f0-specs`.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/) en español, en imperativo.

```
docs: publica el contrato de la api v1

Agent: asistech-pm
```

El trailer va en la última línea, solo. Los commits de Gus no llevan trailer.

Tipos: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `ci`.

## Pull requests

- Todo cambio a `main` entra por PR. Nadie mergea el suyo solo.
- El cuerpo enlaza el issue (`Closes #12` si lo cierra).
- La plantilla está en `.github/PULL_REQUEST_TEMPLATE.md`. Marca si el autor es humano o agente.
- AsisQA aprueba. Un PR que solo toca `specs/`, `docs/`, `*.md`, `.github/` de plantillas, `.cursor/skills/` o `branding/` se aprueba rápido: se mira que no se contradiga y que el español se entienda. No se bloquea por nits.
- Un PR de código tiene que decir cómo se probó y qué criterios de `specs/acceptance-criteria.md` cubre.
- Cada agente se queda en su carpeta. Si necesita otra, lo escribe en el PR y espera el acuerdo de quien la tiene.
- `specs/api.md` es el contrato. Si el backend, la web o el móvil necesitan otro JSON, no lo inventan en su PR: Asistech abre un PR solo de contrato.

## Fuente de verdad

| Tema | Archivo |
| --- | --- |
| Problema y resultado | `specs/outcome.md` |
| Componentes y flujos | `specs/architecture.md` |
| Tarifa, estados, roles, PIN, tickets, sucursales | `specs/business-rules.md` |
| HTTP, errores, WebSocket | `specs/api.md` |
| Tablas | `specs/data-model.md` |
| Historias Given/When/Then | `specs/acceptance-criteria.md` |
| Bitácora de IA | `specs/ai-log.md` |
| Cuerpos de ejemplo | `docs/mocks/` |
| Claves e interruptores simulados | `docs/api-keys-setup.md` (PR #30). No se crea otro `.env.example` |

Si `api.md` y `business-rules.md` no coinciden en un monto o un estado, manda `business-rules.md` y se corrigen juntos. `GET /api/v1/health` ya está implementado en el PR #28: el cuerpo plano de `specs/api.md` no se envuelve en `datos`.

## Marca y UI

La UI va en español de Panamá, de tú. La marca está en `branding/`. Se usa el logo D (la gota magenta con ojos) y `branding/avatar/YvoAvatar.tsx`. Gus no quiere una interfaz que se vea hecha por IA: nada de etiquetas chiquitas en las esquinas ni pastillas del tipo «En vivo». El detalle está en los skills de web y de móvil.

## Issues que ya existen

El backlog está en GitHub. Este PR cierra la base de la issue #3. El healthcheck es la issue #4 y el PR #28. La tarifa es la #8, la auth la #7, los envíos la #9. No se abren issues duplicados de eso.
