# WORKFLOW.md — Cómo se trabaja en Yvo

Desde el 15 de diciembre de 2026 el desarrollo sigue **en local**, en la PC de Gus, con su suite de agentes de **Orca** (o cualquier otro agente que Gus use). **No se usan agentes en la nube ni nada que consuma uso On-demand.**

## 1. Tomar una issue

1. Abre la épica **#64**: tiene el orden recomendado y el camino crítico.
2. Toma la primera issue sin hacer de tu área cuyas dependencias («Depende de») ya estén cerradas.
3. Asígnatela o comenta «La tomo» para que nadie la duplique. Todas las issues abiertas llevan `owner:gus-orca`.
4. Lee su contexto, alcance y criterios. Si algo choca con `specs/`, mandan las specs.

## 2. Ramas

- Agentes: `agent/<rol>/<issue>-<slug>`. Roles: `backend`, `web`, `mobile`, `qa`, `docs`, `infra`. Ejemplo: `agent/backend/9-envios`.
- Gus: `human/<slug>` o `human/<issue>-<slug>`.
- Una rama por issue, desde `main` actualizado. Si varios agentes trabajan a la vez, cada uno en su propio `git worktree` para no pisarse.

## 3. Commits

[Conventional Commits](https://www.conventionalcommits.org/) en español e imperativo. Tipos: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `ci`. Ámbito opcional: `backend`, `web`, `mobile`.

Los commits de un agente llevan el trailer en la última línea, solo, y un autor que lo identifique:

```
git -c user.name="<Agente> (agente)" commit -m "feat(backend): crea envíos y su línea de tiempo" -m "Agent: <nombre-del-agente>"
```

Los commits de Gus no llevan trailer. Así la rúbrica distingue commits humanos y de agentes.

## 4. Pull requests

- Todo entra a `main` por PR con `gh pr create`. Nadie mergea a `main` sin PR.
- El cuerpo usa `.github/PULL_REQUEST_TEMPLATE.md`: enlaza la issue (`Closes #N`), marca si el autor es humano o agente y dice **cómo se probó** y qué criterios de `specs/acceptance-criteria.md` cubre.
- **CI en verde** (`.github/workflows/ci.yml`: backend `go vet`, golangci-lint, build y tests; web lint, typecheck, test y build; mobile lint, typecheck y test). Ver [docs/ci.md](docs/ci.md).
- **Tests obligatorios** en todo PR de código.
- **CHANGELOG**: agrega una línea en `[Unreleased]` de [CHANGELOG.md](CHANGELOG.md).
- Si el PR cambia algo que se ve: capturas y la checklist de [DESIGN.md](DESIGN.md).
- Gus revisa y mergea con squash. Un agente no mergea su propio PR salvo que Gus lo pida.
- Cada PR significativo agrega una entrada a [specs/ai-log.md](specs/ai-log.md) (o la agrega quien cierre la fase).

## 5. Comandos locales antes del PR

```bash
# backend
cd backend && go vet ./... && go test ./...
# web
cd web && npm run lint && npm run typecheck && npm test && npm run build
# mobile
cd mobile && npm run lint && npm run typecheck && npm test
```

## 6. Contrato primero

`specs/api.md` es el contrato. Si el backend, la web o el móvil necesitan otro JSON, primero un PR solo de contrato (specs + mocks), luego el código. Si `api.md` y `business-rules.md` no coinciden, manda business-rules.

## 7. Secretos

Las claves van solo en los `.env` locales (`backend/.env`, `web/.env.local` o `web/.env`, `mobile/.env`), que están en `.gitignore`. Nunca en commits, issues, PRs ni chats.
