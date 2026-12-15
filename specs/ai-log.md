# AI Development Log

Bitácora de cómo se usó IA en Yvo. Cada fase agrega una entrada al final. No se borran las anteriores y no se pegan secretos, tokens ni claves.

## Cómo agregar una entrada

Copia este bloque, rellena y déjalo debajo de la última entrada.

```
### AAAA-MM-DD — título corto

- Fase:
- Agente y trailer:
- Modelo:
- Pedido de Gus:
- Qué se produjo:
- Decisiones del agente:
- Qué quedó pendiente de Gus:
- Riesgos:
- Qué no se hizo, a propósito:
```

## Entradas

### 2026-12-15 — F0, base documental

- Fase: F0. Specs, mocks, coordinación y marca. Sin código de aplicación.
- Agente y trailer: Asistech, `Agent: asistech-pm`.
- Modelo: Grok 4.7.
- Pedido de Gus: dejar el monorepo listo para que otros agentes construyan en paralelo el backend, la web y el móvil. El contrato tiene que servir para mockear hoy. Incluir el healthcheck que el backend ya abrió.
- Qué se produjo:
  - `specs/outcome.md`, `architecture.md`, `business-rules.md`, `api.md`, `acceptance-criteria.md`, `data-model.md` y este log.
  - Mocks en `docs/mocks/`, diagrama original en `docs/architecture/`.
  - `AGENTS.md`, skills por rol, `CHANGELOG.md`, README, plantillas de GitHub y la marca en `branding/`.
- Decisiones del agente:
  - El diagrama aprobado se conserva y la arquitectura del prototipo documenta el stack cerrado (Goravel, Vite + shadcn, Expo, JWT, Stripe en prueba, Resend). No hay Rust.
  - `GET /api/v1/health` se copió del [PR #28](https://github.com/GusEh06/yvo/pull/28): sin auth, cuerpo plano, `200` con `status` `ok` y `database` `up`, `503` con `status` `degraded` y `database` `down`, `service` `yvo-api`. El resto de la API usa el sobre `datos` / `error`. La sonda no se mete en ese sobre para no contradecir el handler que ya está escrito.
  - El rol del dueño es `negocio` y el de la sucursal es `sucursal`, como la issue #7. No se usa `dueno` como valor de `rol`.
  - El acceso JWT dura lo que ya dice el scaffold: `JWT_TTL=60` minutos y `JWT_REFRESH_TTL=20160`.
  - La tarifa de ejemplo queda con precisión decimal explícita para que Obarrio → Casco Antiguo, mediano, valor 80.00 y seguro, cierre en B/. 8.25. El mismo par en sobre y sin seguro cierra en 4.75. El viaje corto cierra en 3.50. Tocumen, a 17.445 km, está fuera.
  - `km_recta_piso` de 0.400 km solo aplica al umbral de desvío cuando la recta es casi cero (misma celda). El anillo sigue usando la recta real. Es configurable y está en la versión de tarifa.
  - La ruta se guarda por par de celdas y versión. El precio no se recalcula por puerta ni por hora.
  - El PIN es de 4 dígitos, hasheado, con 5 intentos. Se muestra una vez. No hay SMS en el prototipo.
  - La persona paga por envío. Ferretería El Puente factura al mes. El resumen de diciembre de la demo es B/. 13.00.
  - El simulador corre en el servidor y se detiene en `en_camino`. La entrega sigue pidiendo PIN.
  - El GPS sube por REST y baja por WebSocket.
  - El enlace público no muestra precio, contenido, PIN ni teléfonos.
  - La marca que se usa en UI es el logo D (`branding/logo/yvo-d-*`) y `branding/avatar/YvoAvatar.tsx`. Los conceptos A, B y C quedan en el archivo y no se ponen en pantalla.
  - `fase_mapa` y `estado_texto` se calculan al leer. No tienen columna.
- Qué quedó pendiente de Gus:
  - Claves de Google Maps, Stripe y Resend, cuando las tenga. Hasta entonces los interruptores se quedan en simulado. La guía es `docs/api-keys-setup.md` (PR #30): `MAPS_PROVIDER=mock`, `PAYMENTS_PROVIDER=mock`, `EMAIL_PROVIDER=log`, `VITE_USE_MOCKS=true`, `EXPO_PUBLIC_USE_MOCKS=true`. Este PR no crea `.env.example`.
  - Dónde se hospeda. F0 no elige proveedor.
  - Aprobar los PRs. Este no se mergea solo.
- Riesgos:
  - Si el backend calcula la tarifa con flotantes, el total puede dejar de ser `8.25`. Los tests de la issue #8 tienen que usar decimal.
  - Web y móvil pueden inventar otro JSON si no leen `specs/api.md` y `docs/mocks/`.
  - El diagrama original muestra Supabase y una PWA. En la exposición hay que enseñar el original y este documento, porque no son el mismo dibujo.
  - Esta rama (`agent/pm/f0-specs`) y el PR #28 (`backend/`) se tocan en el README de la raíz nada más. No se reescribió `backend/` para no chocar con el scaffold.
- Qué no se hizo, a propósito:
  - No hay código de API, web ni móvil en este PR.
  - No se abrió ni se mergeó nada hacia `main` más que el PR de documentación.
  - No se versionó una release. Los cambios están en `Unreleased`.

### 2026-12-15 — Handoff a desarrollo local con Orca

- Fase: entre F1 y F2. Documentación y backlog, sin código de aplicación.
- Agente y trailer: Grok Bot, `Agent: Grok Bot`.
- Modelo: Grok Bot.
- Pedido de Gus: pausar al equipo de bots y dejar el repo listo para seguir él con su suite de agentes en Orca. Subir todas las issues necesarias y escribir los archivos para agentes.
- Qué se produjo:
  - `PRODUCT.md`, `DESIGN.md`, `ARCHITECTURE.md`, `WORKFLOW.md` y `AGENTS.md` reescrito.
  - Issues abiertas actualizadas con contexto, alcance, criterios, archivos y dependencias; nuevas #52 a #63 y la épica #64 con el camino crítico.
- Decisiones del agente:
  - Las etiquetas `agente:*` se quitaron de las issues abiertas y se puso `owner:gus-orca`. Las cerradas conservan la historia.
  - Se agregaron las etiquetas `critico`, `area:infra`, `fase:F3` y `epica`.
  - No se cerró ninguna issue abierta: ninguna estaba entregada en `main`.
- Qué quedó pendiente de Gus: mergear el PR de handoff y seguir la épica #64.
- Riesgos: el backend de envíos (#9) no existe y es el cuello de botella de la demo.
- Qué no se hizo, a propósito: no se tocó código de aplicación ni el worktree `yvo-wt/backend`, que tiene trabajo sin commitear de #9.
