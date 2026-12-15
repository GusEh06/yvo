# Guion de la exposición

Cuatro minutos, cinco láminas, la portada incluida. La exposición es el miércoles 16 de diciembre de 2026, de 6:30 a 8:30 p. m., salón 3-320. Vale el 60 % de la nota.

**Formato:** un deck HTML con los videos incrustados, que arma otro agente. Este archivo no construye el deck: solo dice qué lleva cada lámina, qué se dice y cuánto dura. Cada lámina trae qué va en pantalla, lo que se dice, las notas para quien presenta y la duración. Lo que no está escrito en el repo aparece como **por confirmar**; la lista completa está en el [índice](README.md#por-confirmar).

**Presenta:** Gus, solo (asumido, PC-1). El texto está en primera persona del singular.

## Tiempos

| # | Lámina | Segundos | Acumulado |
| --- | --- | --- | --- |
| 1 | Portada, el problema y Yvo | 30 | 0:30 |
| 2 | Arquitectura original y final | 45 | 1:15 |
| 3 | Los cuatro entregables | 45 | 2:00 |
| 4 | AI Development Log y multiagentes | 45 | 2:45 |
| 5 | Demo en video | 75 | 4:00 |
| | **Total** | **240** | **4:00** |

Los textos se escribieron para unas 2.3 palabras por segundo y dejan margen en cada lámina (el cambio de lámina y respirar):

| # | Palabras | Segundos de voz a 2.3 palabras por segundo | Margen |
| --- | --- | --- | --- |
| 1 | 62 | 27 | 3 s |
| 2 | 98 | 43 | 2 s |
| 3 | 96 | 42 | 3 s |
| 4 | 84 | 37 | 8 s |
| 5 | 122 | 53 | el video corre 75 s y la voz va encima, con pausas |

Son cifras de contar palabras, no de un ensayo (PC-12). Si se pasa, se recorta la lámina 2, 3 o 4; el video no se recorta.

La rúbrica pide seis cosas y caben en cinco láminas así: el problema y Yvo comparten la portada (1); la arquitectura original y final van juntas (2); los cuatro entregables tienen su lámina (3); el log de IA y los multiagentes, otra (4); la demo, en video, cierra (5).

---

## Lámina 1. Portada, el problema y Yvo (30 s)

**En pantalla**

| Dato | Texto |
| --- | --- |
| Título | Yvo, «Ya voy». Delivery a tarifa fija con seguimiento en vivo |
| Materia | Tópicos Especiales II |
| Grupo | 1GS-241 |
| Profesor | Prof. Regis Rivera |
| Presentadores | Gus (asumido) |

Debajo del título, una sola línea: «El precio sale de la distancia. Se ve antes de confirmar.» Si cabe, la gota del logo D (`branding/logo/yvo-d-*`). Nada más.

**Se dice** (62 palabras)

> Buenas noches. Soy Gus, del grupo 1GS-241, y esto es Yvo, «Ya voy». Un negocio que manda paquetes no sabe cuánto va a pagar: el precio cambia con la hora o el tráfico. Y quien espera no sabe dónde va. Yvo es delivery a tarifa fija en Ciudad de Panamá, con seguimiento en vivo, y el precio se ve antes de confirmar.

**Notas**

- El problema tiene dos mitades y las dos se dicen: el precio incierto (quien envía) y la falta de visibilidad (quien espera). Sale de `specs/outcome.md`, sección Problema.
- La comparación con plataformas tipo Uber está en el outcome y en el README. Úsala una vez, sin nombrar marcas de más.
- «Tarifa fija» quiere decir: la distancia es lo único que entra. No sube de noche, ni con tráfico, ni en temporada. Una vez confirmado, el precio no cambia.
- Usuarios en una frase, si preguntan: persona, negocio (el principal), sucursal, repartidor, soporte, admin, y quien recibe, que no necesita cuenta.
- Presentador: Gus solo es una suposición (PC-1). Si cambia, la portada y el «Soy Gus» se ajustan.

---

## Lámina 2. Arquitectura original y final (45 s)

**En pantalla**: los dos diagramas lado a lado.

- Original, el aprobado antes de construir: [arquitectura-yvo-original.png](../architecture/arquitectura-yvo-original.png).
- Final, lo que quedó en `main`: [arquitectura-yvo-final.png](../architecture/arquitectura-yvo-final.png).

Las fuentes editables están en la misma carpeta (`.drawio`). El diagrama original no se edita.

**Se dice** (98 palabras)

> Este es el diagrama que aprobamos antes de construir: clientes, API en Go, PostgreSQL, WebSockets, mapas y un pago opcional. Y este es el que quedó en main. Las capas son las mismas; cambiaron las herramientas. Autenticación propia con JWT en vez de Supabase. Una app Expo en lugar de la PWA. Un enlace público de rastreo en la web, sin cuenta. Web y móvil hablan con la API por REST y WebSocket. Y entraron persona, sucursales, soporte y admin. Lo punteado todavía falta: Stripe y Resend. Hoy todo corre en local, con mapas, pagos y correo simulados.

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

## Lámina 3. Los cuatro entregables (45 s)

**En pantalla**: cuatro filas, una por entregable, con la ruta del repo.

| Entregable | Dónde está |
| --- | --- |
| Reglas de negocio (la tarifa) | [specs/business-rules.md](../../specs/business-rules.md) |
| Contrato de la API | [specs/api.md](../../specs/api.md) |
| Criterios de aceptación | [specs/acceptance-criteria.md](../../specs/acceptance-criteria.md) |
| Repo, issues y commits | Issues y PRs de GitHub, [AGENTS.md](../../AGENTS.md) y [WORKFLOW.md](../../WORKFLOW.md) |

**Se dice** (96 palabras)

> Los cuatro entregables están en el repo. Uno: las reglas de negocio, con la tarifa, los estados del envío, los roles y el PIN. Dos: el contrato de la API, que va primero; web, móvil y backend construyen contra él. Tres: los criterios de aceptación, diecisiete historias con dado, cuando, entonces. Si el contrato y las reglas no coinciden, mandan las reglas. Todo entra por pull request con CI en verde. Y cuatro: el repo mismo, con issues, ramas, pull requests y commits, donde se distingue lo que hizo Gus de lo que hizo cada agente.

**Notas**

- **Esta lista viene de Asistech y no es la de la issue #63.** La issue pide: specs, issues y PRs con commits de humano y de agente, pruebas y CI, y modelo de datos. Aquí «specs» se parte en tres archivos (reglas de negocio, API y criterios de aceptación), «issues, PRs y commits» pasa a llamarse repo, issues y commits, y **pruebas y CI** y **modelo de datos** ya no tienen lámina propia. Siguen en el repo ([docs/ci.md](../ci.md), [specs/data-model.md](../../specs/data-model.md)) por si preguntan.
- Reglas de negocio: tarifa vigente de ejemplo, estados del envío, roles, PIN y tickets. Si `api.md` y `business-rules.md` no coinciden, manda `business-rules.md`.
- Contrato: va primero. Si web, móvil o backend necesitan otro JSON, primero un PR solo de contrato y luego el código.
- Criterios de aceptación: las historias de usuario HU-01 a HU-17 de `specs/acceptance-criteria.md` (dado, cuando, entonces). Son 17 (contadas en el archivo).
- Commits: los de un agente llevan un autor que lo identifica («<Agente> (agente)») y el trailer `Agent: ...` en la última línea. Los de Gus no llevan trailer. Así se distinguen. Ramas: `agent/<rol>/<issue>-<slug>` para agentes y `human/<slug>` para Gus.
- PRs: todo entra a `main` por PR, con CI en verde, tests y una línea en el CHANGELOG. Gus revisa y mergea.
- Cifras (cuántos PRs, issues, commits o pruebas): no se citan, no están en el repo (PC-8).

---

## Lámina 4. AI Development Log y multiagentes (45 s)

**En pantalla**: la tabla de roles de [AGENTS.md](../../AGENTS.md) y un fragmento de una entrada del log.

| Agente | Rol |
| --- | --- |
| Asistech | PM: issues, specs y docs |
| Asiscode 1 | Backend |
| Asiscode 2 | Web |
| Asiscode 3 | Móvil |
| AsisQA | Pruebas, CI y revisión |
| Grok Bot | Supervisión, marca y el paso a desarrollo local |

**Se dice** (84 palabras)

> Gus dirige y los agentes construyen. Cada agente tuvo un rol: Asistech, PM, con issues y specs; Asiscode 1, 2 y 3, backend, web y móvil; AsisQA, pruebas y revisión; Grok Bot, supervisión y marca. Cada uno en su rama y su worktree, y ningún agente mergea su propio pull request: eso lo hace Gus. Los skills por rol guían a cada agente. Cada fase deja una entrada en el AI Development Log: qué se pidió, qué se produjo y qué decidió el agente.

*Opcional, solo si Gus confirma qué MCP usaron los agentes (PC-5):* «Los agentes se conectaron a [por confirmar] a través de MCP.» No se dice hasta tener el dato.

**Notas**

- El log es [specs/ai-log.md](../../specs/ai-log.md). Cada entrada tiene fase, agente y trailer, modelo, pedido de Gus, qué se produjo, decisiones del agente, qué quedó pendiente de Gus, riesgos y qué no se hizo a propósito.
- Entradas que hoy existen (todas del 15 de diciembre): F0, base documental; handoff a desarrollo local con Orca; **F1**, flujo de punta a punta sobre el contrato; **F2**, soporte, panel del negocio y pulido; desarrollo local en la PC de Gus; y Orca. Es la bitácora completa hasta F2.
- Lo que el propio log dice que no sabe: en F1, F2, desarrollo local y Orca el modelo «no consta en el repositorio» y está pendiente de Gus, y falta confirmar qué parte del trabajo corrió dentro de Orca (PC-5). No digas qué modelo hizo qué.
- La entrada de F2 se escribió con el PR #96 (rutas de admin) abierto; hoy ya está mergeado. Si lo citas, usa el estado actual.
- Skills por rol: `.cursor/skills/` (backend, web, mobile, qa, pm) y `backend/.agents/skills/goravel-development/`.
- Cómo coordinaron: épica #64 con el camino crítico, una rama por issue, un `git worktree` por agente cuando trabajan a la vez, contrato primero. Desde el 15 de diciembre el trabajo sigue en local, con la suite de Orca, sin agentes en la nube.
- Los agentes no mergean su propio PR salvo que Gus lo pida. Esa es la respuesta corta a «¿quién controla lo que hace la IA?».
- El modelo de cada agente: solo está documentado para Asistech (Grok 4.7) y Grok Bot (PC-5).

---

## Lámina 5. Demo en video (75 s)

**En pantalla**: el video de la demo, incrustado en el deck HTML, a pantalla completa. No hay demo en vivo.

El video lo graba otro agente con mocks y OpenStreetMap, y dura 75 segundos. Su plan está en [video.md](video.md), con la misma tabla de tiempos de abajo. Quien presenta solo narra encima.

| Paso | Quién y qué se ve | Segundos | Acumulado |
| --- | --- | --- | --- |
| 1 | Ana, dueña de Ferretería El Puente, cotiza Obarrio a Casco Antiguo, mediano, valor 80.00, con seguro. Se ve **B/. 8.25** antes de confirmar. Salen el PIN y el enlace | 22 | 0:22 |
| 2 | Soporte asigna el envío a José | 5 | 0:27 |
| 3 | José acepta, toma la foto de recogida y arranca | 8 | 0:35 |
| 4 | Quien recibe abre `/r/{token}`. La gota se mueve por la ciudad y el avatar cambia a «está llegando» | 13 | 0:48 |
| 5 | PIN malo y luego el correcto, con foto. El avatar celebra en jade: «Entregado» | 17 | 1:05 |
| 6 | El panel de Ana suma el envío al gasto del mes. Cierre | 10 | 1:15 |

**Se dice** (122 palabras, narrando encima del video; cada bloque cabe en los segundos de su paso)

1. > Esta es la demo grabada: el prototipo corriendo en local, con datos de demostración. Ana, dueña de una ferretería, cotiza de Obarrio al Casco Antiguo, paquete mediano con seguro. Antes de confirmar ya ve B/. 8.25. Confirma, y salen el PIN y el enlace.
2. > Soporte lo asigna a José.
3. > José acepta, toma la foto de recogida y arranca.
4. > Quien recibe abre el enlace, sin cuenta, y ve al repartidor moverse por la ciudad. No ve precio ni teléfonos. El avatar avisa que está llegando.
5. > Para entregar hace falta el PIN y una foto. Un PIN malo no pasa. Con el correcto, queda entregado.
6. > El panel de Ana ya suma el envío al gasto del mes. Precio fijo, visibilidad compartida, entrega verificada. Gracias.

**Notas**

- Mientras el video corre, la voz acompaña la acción. Si el video va más rápido o más lento que la voz, se corta o se estira la voz, no el video.
- El guion sigue la sección «Demo para la presentación» de [PRODUCT.md](../../PRODUCT.md), paso por paso, pero sin los pasos que dependían de correr la demo en vivo (preparar la PC, un celular para José, pasar de pestaña). Si PRODUCT.md cambia, esto se actualiza con él.
- B/. 8.25 es el ejemplo normativo de `specs/business-rules.md`: el mismo par en sobre y sin seguro da B/. 4.75. Si alguien pregunta cómo salió, ver la pregunta de la tarifa en [preguntas.md](preguntas.md).
- Quien recibe nunca ve el PIN, el precio, el contenido ni los teléfonos.
- José es el repartidor simulado: el servidor lo mueve cada 2 segundos y se detiene en `en_camino`. La entrega la hace una persona con el PIN. En la grabación la ubicación es simulada; en la app, el GPS es el del celular.
- Qué se ve en los pasos de José y el mapa de la grabación: PC-16. El texto exacto del error del PIN y lo que suma el panel de Ana: PC-11.
- Si alguien pide verlo en vivo: se corre con `./scripts/demo.sh` (o `demo.ps1`) en una PC con Docker. No se promete en el salón.
- El deck debe reproducir el video sin red (PC-13).

---

## Ensayo

- [ ] Cronometrado en voz alta, completo, y dentro de 240 segundos (PC-12).
- [ ] Voz sobre el video ensayada con el video final, ya grabado (PC-13, PC-16).
- [ ] Deck HTML abierto sin red, con el video incrustado que se reproduce (PC-13).
- [ ] Preguntas leídas en voz alta una vez: [preguntas.md](preguntas.md).
