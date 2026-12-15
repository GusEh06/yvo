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

### 2026-12-15 — F1, flujo de punta a punta sobre el contrato

- Fase: F1. Las 13 issues con etiqueta `fase:F1` (#2, #7 a #17) están cerradas.
- Agente y trailer: dos etapas. Las ramas que ya existían (auth, tarifa, web y móvil) llevan `Agent: asiscode-1`, `asiscode-2` y `asiscode-3`. Las que se hicieron después del paso a local llevan `Agent: Asiscode 1`, `Asiscode 2` y `Asiscode 3` (con espacio). Las issues #9, #11, #12, #17 y #52 llevan `owner:gus-orca`.
- Modelo: no consta en el repositorio. Pendiente de que Gus lo confirme.
- Pedido de Gus: cumplir el alcance de las issues `fase:F1`. El texto exacto de lo que Gus pidió no está en el repo; lo que sí está es el contrato en `specs/` y las issues.
- Qué se produjo:
  - Backend: autenticación JWT y roles (#7, PR #41), motor de tarifa H3 con cotización versionada (#8, PR #42), envíos (#9, PR #66), asignación, ofertas y flujo del repartidor (#10 y #11, PR #67), WebSocket `/api/v1/ws` y rastreo público por token (#12, PR #69), simulador de ruta y rutas `/demo` (#52, PR #72).
  - Web: crear envío (#13, PR #44), seguimiento público (#14, PR #45) y mesa de soporte y admin (#15, PR #47).
  - Móvil: app del repartidor con simulador (#2, PR #48) y cotizar antes de crear el envío (#16, PR #50).
  - Pruebas del backend contra la base: permisos, PIN, destino y tarifa (#17, PR #91).
- Decisiones del agente:
  - Contrato primero. Los cambios al contrato entraron en PRs de specs aparte: rutas de incidencia, PIN y fotos (PR #68), `suscripcion.rechazada`, el tope de canales y la ubicación antigua (PR #71) y el simulador de ruta (PR #74).
  - Las reglas que importan se apoyan también en la base de datos, no solo en el servicio. Por ejemplo, un repartidor con un solo envío activo (`envios_un_activo_por_repartidor`), una sola oferta abierta por envío (`asignaciones_una_abierta`) y una sola tarifa vigente (`tarifas_una_vigente`).
  - La ubicación sube por REST y baja por WebSocket, y el simulador corre en el servidor.
- Qué quedó pendiente de Gus: las issues #53 y #59 (Google Maps real con clave y Map ID) siguen abiertas.
- Riesgos: el hub de WebSocket y el simulador viven en memoria del proceso, así que el backend pide una sola instancia.
- Qué no se hizo, a propósito: Routes y Geocoding no se probaron con una clave real de Google. La demo corre con `MAPS_PROVIDER=mock`.

### 2026-12-15 — F2, soporte, panel del negocio y pulido

- Fase: F2. De las 10 issues con etiqueta `fase:F2`, 6 están cerradas (#19, #22, #23, #24, #25 y #61). Quedan abiertas #18, #20, #21 y #54.
- Agente y trailer: `Agent: Asiscode 1`, `Asiscode 2` y `Asiscode 3` en los commits de esta fase. Las issues llevan `owner:gus-orca`, salvo #25, que conserva `agente:asiscode-3`.
- Modelo: no consta en el repositorio. Pendiente de que Gus lo confirme.
- Pedido de Gus: cumplir el alcance de las issues `fase:F2`. Las recortables son #18, #20, #21 y #54.
- Qué se produjo:
  - Tickets de ayuda: reglas en `specs/` (PR #80), backend con bandeja de soporte y eventos en vivo (#19, PR #81), web con el botón de ayuda y la bandeja (#23, PR #70) y el rol del autor en los mensajes (PR #84).
  - Panel del negocio en la web (#22, PR #49) y su rediseño (#61, PR #90). Pulido de la web (#24, PR #73) y del móvil (#25, PR #51 y PR #83).
  - Área de admin en la web para aprobar repartidores y crear soporte (PR #93), con el contrato en el PR #97. La parte del backend de #54 es el PR #96, abierto al escribir esta entrada.
  - Relacionado: geocodificar, `negocios/mio` y el resumen mensual (#77, PR #86).
- Decisiones del agente:
  - El ticket no cambia el estado del paquete. Un ticket `abierto` o `en_atencion` es como máximo uno por envío, y lo garantiza el índice `tickets_un_abierto_por_envio_idx`.
  - Los permisos se revisan antes de validar el cuerpo en tickets y en `geo/ruta` (PR #87). El resumen mensual responde 404 a soporte y admin (PR #88).
- Qué quedó pendiente de Gus: #18 (varias sucursales y miembros), #20 (Stripe en modo prueba), #21 (facturas mensuales y Resend) y #54 (admin de usuarios, con el PR #96 abierto).
- Riesgos: sin #20 el pago nace `pagado` con `PAYMENTS_PROVIDER=mock`. Sin #21 las tablas `facturas` y `lineas_factura` no existen y el correo es una bandeja simulada.
- Qué no se hizo, a propósito: no hay cobro con Stripe ni correo con Resend.

### 2026-12-15 — Desarrollo local en la PC de Gus

- Fase: F1 a F3. Infraestructura y proceso, sin cambiar el contrato.
- Agente y trailer: `Agent: Asiscode 1`, `Asiscode 2` y `Asiscode 3` (con espacio). Los primeros commits con ese trailer son de las 08:58 del 15 de diciembre, hora de Panamá, pocos minutos después del PR #65, que dejó el repo listo para trabajar en local.
- Modelo: no consta en el repositorio. Pendiente de que Gus lo confirme.
- Pedido de Gus: seguir en local, sin agentes en la nube ni uso On-demand. Es el pedido que recoge la entrada anterior, «Handoff a desarrollo local con Orca».
- Qué se produjo:
  - Reglas para trabajar en local en `WORKFLOW.md` y `AGENTS.md`: ramas `agent/<rol>/<issue>-<slug>`, un `git worktree` por agente, commits en español con trailer y PR a `main` con CI en verde.
  - La demo con un comando (#60, PR #85): `scripts/demo.sh` y `scripts/demo.ps1` levantan Postgres, la API y la web con `docker compose`, todo en mock.
  - La prueba e2e del flujo completo (#62, PR #94), con `scripts/e2e.sh`, `scripts/e2e.ps1` y un job `e2e` en CI.
  - Documentación final (#26, PR #95): diagrama de arquitectura final, `ARCHITECTURE.md`, README y CHANGELOG.
- Decisiones del agente:
  - El script `e2e` tiene que devolver el código de salida de la prueba. Una revisión del PR #94 encontró que devolvía 0 aunque la prueba fallara, y se corrigió con prueba local y en CI.
  - Las claves viven solo en los `.env` locales, que están en `.gitignore`. Cada carpeta trae su `.env.example` con marcadores y sin claves reales.
- Qué quedó pendiente de Gus: mergear los PR abiertos y las issues abiertas de F3 (#27, #53, #59, #63 y la épica #64).
- Riesgos: el trabajo corre en una sola PC y con varios agentes a la vez. Cada uno usa su propio worktree para no pisar los cambios del otro.
- Qué no se hizo, a propósito: no se usó ningún agente en la nube ni se tocó el stack de la demo que ya estaba corriendo.

### 2026-12-15 — Orca

- Fase: F1 a F3. Gestión del trabajo, sin cambios de código.
- Agente y trailer: Orca es la suite de agentes de Gus. El repo no define un trailer propio para ella: la plantilla de PR pide el nombre del agente «de Orca u otro», igual que en `Agent:`.
- Modelo: no consta en el repositorio. Pendiente de que Gus lo confirme.
- Pedido de Gus: que el repo quede listo para seguir con su suite de Orca (ver «Handoff a desarrollo local con Orca»).
- Qué se produjo: al escribir esta entrada, 27 issues llevan la etiqueta `owner:gus-orca` (17 cerradas y 10 abiertas). Las abiertas la tienen en lugar de `agente:*`. La épica #64 da el orden y el camino crítico hasta la entrega.
- Decisiones del agente:
  - Gus sigue siendo quien revisa y mergea con squash. Un agente no mergea su propio PR salvo que Gus lo pida (`WORKFLOW.md`).
  - Si una issue choca con `specs/`, mandan las specs.
- Qué quedó pendiente de Gus: confirmar qué parte del trabajo del 15 de diciembre corrió dentro de Orca, con qué agentes y con qué modelos. El historial de git solo muestra los trailers `Asiscode N`, no la herramienta que los ejecutó.
- Riesgos: sin ese dato, la sección de uso de IA de la entrega no puede atribuir cada cambio a un agente concreto con certeza.
- Qué no se hizo, a propósito: no se inventó qué hizo Orca ni con qué modelo.
