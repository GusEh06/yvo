# Guion de la exposición

Cuatro minutos, cinco láminas, la portada incluida. La exposición es el miércoles 16 de diciembre de 2026, de 6:30 a 8:30 p. m., salón 3-320. Vale el 60 % de la nota.

Este archivo no depende de la herramienta de las láminas. Cada lámina trae qué lleva en pantalla, lo que se dice, las notas para quien presenta y cuánto dura. Lo que no está escrito en el repo aparece como **por confirmar**; la lista completa está en el [índice](README.md#por-confirmar).

## Tiempos

| # | Lámina | Segundos | Acumulado |
| --- | --- | --- | --- |
| 1 | Portada, el problema y Yvo | 30 | 0:30 |
| 2 | Arquitectura original y final | 30 | 1:00 |
| 3 | Los cuatro entregables | 30 | 1:30 |
| 4 | AI Development Log y multiagentes | 30 | 2:00 |
| 5 | Demo | 110 | 3:50 |
| | **Total** | **230** | **3:50** |

Quedan 10 segundos de margen para los cambios de lámina. Las cifras salen de contar palabras a 2.3 por segundo (por confirmar con un ensayo cronometrado, PC-12). Si se pasa, se recorta la lámina 3 o la 4, nunca la demo.

La rúbrica pide seis cosas y caben en cinco láminas así: el problema y Yvo comparten la portada (1); la arquitectura original y final van juntas (2); los cuatro entregables tienen su lámina (3); el log de IA y los multiagentes, otra (4); la demo cierra (5).

---

## Lámina 1. Portada, el problema y Yvo (30 s)

**En pantalla**

| Dato | Texto |
| --- | --- |
| Título | Yvo, «Ya voy». Delivery a tarifa fija con seguimiento en vivo |
| Materia | Tópicos Especiales II |
| Grupo | 1GS-241 |
| Profesor | Prof. Regis Rivera |
| Presentadores | por definir (Gus) |

Debajo del título, una sola línea: «El precio sale de la distancia. Se ve antes de confirmar.» Si cabe, la gota del logo D (`branding/logo/yvo-d-*`). Nada más.

**Se dice** (69 palabras)

> Buenas noches. Somos el grupo 1GS-241 y este es Yvo, «Ya voy». Un negocio que manda paquetes no sabe cuánto va a pagar: el precio cambia con la hora, el tráfico o la temporada. Y quien espera el paquete no sabe dónde va. Yvo es delivery a tarifa fija en Ciudad de Panamá, con seguimiento en vivo. El precio sale de la distancia y se ve antes de confirmar.

**Notas**

- El problema tiene dos mitades y las dos se dicen: el precio incierto (quien envía) y la falta de visibilidad (quien espera). Sale de `specs/outcome.md`, sección Problema.
- La comparación con plataformas tipo Uber está en el outcome y en el README. Úsala una vez, sin nombrar marcas de más.
- «Tarifa fija» quiere decir: la distancia es lo único que entra. No sube de noche, ni con tráfico, ni en temporada. Una vez confirmado, el precio no cambia.
- Usuarios en una frase, si preguntan: persona, negocio (el principal), sucursal, repartidor, soporte, admin, y quien recibe, que no necesita cuenta.
- Presentadores: PC-1. Si son varios, marca en este guion dónde se pasan la palabra.

---

## Lámina 2. Arquitectura original y final (30 s)

**En pantalla**: los dos diagramas lado a lado.

- Original, el aprobado antes de construir: [arquitectura-yvo-original.png](../architecture/arquitectura-yvo-original.png).
- Final, lo que quedó en `main`: [arquitectura-yvo-final.png](../architecture/arquitectura-yvo-final.png).

Las fuentes editables están en la misma carpeta (`.drawio`). El diagrama original no se edita.

**Se dice** (66 palabras)

> Este es el diagrama que aprobamos antes de construir: clientes, API en Go, PostgreSQL, WebSockets, mapas y un pago opcional. Y este es el que quedó en main. Las capas son las mismas; cambiaron las herramientas. Autenticación propia con JWT en vez de Supabase, una app Expo en lugar de la PWA, y entraron persona, sucursales, soporte y admin. Lo punteado es lo que todavía falta.

**Notas**

- Lo que no cambió: clientes, API en Go, PostgreSQL, WebSockets en el mismo proceso, mapas y pago opcional.
- Lo que cambió, según la tabla de `specs/architecture.md`:
  - Supabase Auth por JWT propio (acceso y actualización) con roles en la API.
  - PWA del mensajero por app Expo para persona, negocio y repartidor.
  - Enlace de rastreo con SSR por una ruta pública `/r/:token` en la web y enlace universal a Expo, sin SSR.
  - Solo negocios y mensajeros por persona, sucursales, soporte y admin.
  - Pagos opcionales por Stripe en modo prueba y un seguro ficticio.
  - Web Push queda fuera.
- Stripe y Resend van punteados en el diagrama final porque no estaban implementados el 15 de diciembre. Confirma el estado el día 16 (PC-7) antes de decirlo.
- Por qué se eligió Go con Goravel y no otra cosa: el repo no lo explica (PC-4). Si preguntan, ver [preguntas.md](preguntas.md).
- No hay decisión de hospedaje; en local la API escucha en el puerto 3000.

---

## Lámina 3. Los cuatro entregables (30 s)

**En pantalla**: cuatro filas, una por entregable, con la ruta del repo.

| Entregable | Dónde está |
| --- | --- |
| Specs | `specs/`: outcome, architecture, business-rules, api, acceptance-criteria y data-model |
| Issues y PRs, con commits de humano y de agente | Historial de PRs de GitHub, [AGENTS.md](../../AGENTS.md) y [WORKFLOW.md](../../WORKFLOW.md) |
| Pruebas y CI | [docs/ci.md](../ci.md) y `.github/workflows/ci.yml` |
| Modelo de datos | [specs/data-model.md](../../specs/data-model.md) |

**Se dice** (66 palabras)

> La guía pide cuatro entregables y están en el repo. Specs: problema, arquitectura, reglas de negocio, contrato de la API y criterios de aceptación. Issues y PRs: todo entró por pull request, y los commits de agentes llevan su propio autor y un trailer, los de Gus no. Pruebas y CI en cada PR, más una prueba de punta a punta. Y el modelo de datos.

**Notas**

- Specs: el contrato (`specs/api.md`) va primero. Si web, móvil o backend necesitan otro JSON, primero un PR solo de contrato y luego el código. Si `api.md` y `business-rules.md` no coinciden, manda `business-rules.md`.
- Commits: los de un agente llevan un autor que lo identifica («<Agente> (agente)») y el trailer `Agent: ...` en la última línea. Los de Gus no llevan trailer. Así se distinguen. Ramas: `agent/<rol>/<issue>-<slug>` para agentes y `human/<slug>` para Gus.
- PRs: todo entra a `main` por PR, con CI en verde, tests y una línea en el CHANGELOG. Gus revisa y mergea.
- CI: en cada PR, backend (`go vet`, golangci-lint, build y tests contra PostgreSQL 16), web (lint, typecheck, test y build), móvil (lint, typecheck y test) y una prueba e2e del flujo completo con Docker Compose.
- Modelo de datos: tarifas versionadas, pares de celdas, cotizaciones, envíos con su línea de tiempo y ubicaciones, asignaciones, tickets, pagos y facturas. Ojo: el README avisa que el documento describe `facturas` y `lineas_factura`, que aún no tienen migración (#21), y no trae `tokens_restablecimiento` ni `idempotencia`, que sí existen. Si lo mencionas, dilo así.
- Cifras (cuántos PRs, issues, commits o pruebas): no se citan, no están en el repo (PC-8).

---

## Lámina 4. AI Development Log y multiagentes (30 s)

**En pantalla**: la tabla de roles de [AGENTS.md](../../AGENTS.md) y un fragmento de una entrada del log.

| Agente | Rol |
| --- | --- |
| Asistech | PM: issues, specs y docs |
| Asiscode 1 | Backend |
| Asiscode 2 | Web |
| Asiscode 3 | Móvil |
| AsisQA | Pruebas, CI y revisión |
| Grok Bot | Supervisión, marca y el paso a desarrollo local |

**Se dice** (67 palabras)

> Gus dirige y los agentes construyen. Cada agente tuvo un rol: Asistech, PM, con issues y specs; Asiscode 1, 2 y 3, backend, web y móvil; AsisQA, pruebas y revisión; Grok Bot, supervisión y marca. Cada uno en su rama y su worktree, y Gus revisa y mergea. Cada fase deja una entrada en el AI Development Log, y los skills por rol guían a cada agente.

*Opcional, solo si Gus confirma qué MCP usaron los agentes (PC-5):* «Los agentes se conectaron a [por confirmar] a través de MCP.» No se dice hasta tener el dato.

**Notas**

- El log es [specs/ai-log.md](../../specs/ai-log.md). Cada entrada tiene fase, agente y trailer, modelo, pedido de Gus, qué se produjo, decisiones del agente, qué quedó pendiente de Gus, riesgos y qué no se hizo a propósito.
- Entradas que hoy existen: F0, base documental (Asistech) y el traspaso a desarrollo local con Orca (Grok Bot). Faltan las de F1 y F2 (PC-6): no digas que el log está completo si no se completa.
- Skills por rol: `.cursor/skills/` (backend, web, mobile, qa, pm) y `backend/.agents/skills/goravel-development/`.
- Cómo coordinaron: épica #64 con el camino crítico, una rama por issue, un `git worktree` por agente cuando trabajan a la vez, contrato primero. Desde el 15 de diciembre el trabajo sigue en local, con la suite de Orca, sin agentes en la nube.
- Los agentes no mergean su propio PR salvo que Gus lo pida. Esa es la respuesta corta a «¿quién controla lo que hace la IA?».
- El modelo de cada agente: solo está documentado para Asistech (Grok 4.7) y Grok Bot (PC-5).

---

## Lámina 5. Demo (110 s)

**En pantalla**: la demo corriendo. Si falla la red, el [video de respaldo](video.md).

Preparación, antes de subir al salón: `./scripts/demo.ps1` (Windows) o `./scripts/demo.sh`, que levanta Postgres, la API y la web en mock, sin claves. Cuentas con contraseña `clave-demo-123`. Con la caché de Docker tarda unos 6 minutos y la primera vez, 10 o más. Cuentas y envíos de la semilla: [backend/README.md](../../backend/README.md) y `specs/api.md` (Reparto de la demo).

| Paso | Quién y dónde | Qué pasa | Segundos | Acumulado |
| --- | --- | --- | --- | --- |
| 1 | Ana, dueña de Ferretería El Puente, web | Cotiza Obarrio a Casco Antiguo, mediano, valor 80.00, con seguro. Se ve **B/. 8.25** antes de confirmar. «Confirmar envío». Aparecen el PIN y el enlace | 25 | 0:25 |
| 2 | Carla, soporte, web | En la mesa asigna el envío a José | 10 | 0:35 |
| 3 | José, repartidor | Acepta, toma la foto de recogida y arranca el simulador | 15 | 0:50 |
| 4 | Quien recibe, otra pestaña o celular | Abre `/r/{token}`. La gota se mueve por Ciudad de Panamá y el avatar cambia a «está llegando» | 20 | 1:10 |
| 5 | José | Escribe un PIN malo y luego el correcto, y toma la foto. El avatar celebra en jade: «Entregado» | 25 | 1:35 |
| 6 | Ana, web | El panel suma el envío al gasto del mes. Cierre | 15 | 1:50 |

**Se dice**

1. > Ana, dueña de una ferretería, cotiza de Obarrio al Casco Antiguo, paquete mediano con seguro. Antes de confirmar ya ve B/. 8.25. Confirma, y salen el PIN y el enlace.
2. > Carla, de soporte, lo asigna a José.
3. > José acepta, toma la foto de recogida y arranca.
4. > Quien recibe abre el enlace. Ve al repartidor moverse por la ciudad, y el avatar avisa que está llegando.
5. > Para entregar, José necesita el PIN. Probamos uno malo primero. Con el correcto y la foto, queda entregado.
6. > Y el panel de Ana ya suma el envío al gasto del mes. Precio fijo, visibilidad compartida y entrega verificada. Gracias.

**Notas**

- El guion sigue la sección «Demo para la presentación» de [PRODUCT.md](../../PRODUCT.md), paso por paso. Si PRODUCT.md cambia, esto se actualiza con él.
- B/. 8.25 es el ejemplo normativo de `specs/business-rules.md`: el mismo par en sobre y sin seguro da B/. 4.75. Si alguien pregunta cómo salió, ver la pregunta de la tarifa en [preguntas.md](preguntas.md).
- El PIN se muestra una sola vez, al confirmar. Hay que apuntarlo o tenerlo a la vista para el paso 5. Quien recibe nunca ve el PIN, el precio, el contenido ni los teléfonos.
- El PIN malo cuenta como intento: son 5 y al quinto se bloquea. Con un solo intento fallido no hay riesgo.
- José es el repartidor simulado: el servidor lo mueve cada 2 segundos y se detiene en `en_camino`. La entrega la hace una persona con el PIN. Dilo si preguntan si el GPS es real: en la demo no, en la app sí es el del celular.
- Cómo se corre en vivo (celular real o pestañas) es PC-2. El texto del mensaje de error del PIN y lo que suma el panel de Ana, PC-11.
- Plan B: si la red o la demo fallan, se pasa al video de respaldo ([video.md](video.md)) sin disculparse de más: «Les muestro la grabación.»

---

## Ensayo

- [ ] Cronometrado en voz alta, completo, y dentro de 240 segundos (PC-12).
- [ ] Ensayado con el cambio de presentador, si son varios (PC-1).
- [ ] Demo corrida de punta a punta en el equipo que se lleva al salón (PC-2).
- [ ] Video de respaldo grabado y abierto sin red (PC-13).
- [ ] Preguntas leídas en voz alta una vez: [preguntas.md](preguntas.md).
