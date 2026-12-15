# Banco de preguntas

Respuestas cortas para decir en voz alta, cada una con el archivo del repo de donde sale. Si algo no está en el repo, la respuesta lo dice y deja un **por confirmar** con su número del [índice](README.md#por-confirmar). Ninguna respuesta cita métricas que no estén escritas en el repo.

Cómo usarlo: lee la pregunta, di la respuesta en tus palabras (no de memoria palabra por palabra) y, si te piden más, abre el archivo de «Dónde está».

## La tarifa

### 1. ¿Cómo se calcula la tarifa con H3?

Dividimos la ciudad en celdas H3 de resolución 9. La cotización mide la línea recta entre el centro de la celda de origen y el de la celda de destino, y con esa distancia ubica el envío en un anillo: hasta 3 km, B/. 3.50; hasta 6, 4.50; hasta 10, 6.00; hasta 15, 8.00. Si la ruta real en moto es mucho más larga que la recta (más de 1.4 veces), se cobra B/. 0.35 por cada kilómetro de exceso. Después se multiplica por el tamaño (sobre 1.00, pequeño 1.20, mediano 1.50, grande 2.00), se suma el seguro ficticio si lo pidieron y se redondea al cuarto de balboa. Todos esos valores son de ejemplo y viven en la configuración de la versión de tarifa, no en el código.

*Dónde está:* `specs/business-rules.md` (Tarifa vigente de ejemplo), `PRODUCT.md` (Tarifa) y `backend/app/services/tariff/price.go`.

### 2. Dame un ejemplo con números.

Obarrio a Casco Antiguo. La recta entre centros de celda es 3.892 km, que cae en el anillo de 4.50. La ruta en moto mide 6.076 km y el umbral de desvío es 1.4 por 3.892, o sea 5.449, así que el exceso es 0.627 km y el recargo es 0.2195. Para un paquete mediano se multiplica por 1.5 y da 7.0793. El seguro sobre un valor declarado de 80.00 es 1.20, y el crudo es 8.2793, que redondeado al cuarto de balboa queda en B/. 8.25. El mismo par, en sobre y sin seguro, da B/. 4.75.

*Dónde está:* `specs/business-rules.md`, «Ejemplo normativo: Obarrio a Casco Antiguo». La ruta de ejemplo está en `docs/mocks/ruta-simulador-panama.json`.

### 3. ¿Por qué una tarifa fija?

Porque el problema que atacamos es la incertidumbre. Un negocio que manda paquetes con precios que cambian por hora, tráfico o temporada no puede predecir su gasto ni cotizarle a su cliente con anticipación. Con tarifa fija, quien envía ve el monto antes de confirmar y ese monto no cambia después. Para el negocio, el gasto del mes es la suma de precios que ya estaban cerrados. Y el mismo par de celdas, con el mismo tamaño y el mismo seguro, da siempre el mismo precio.

*Dónde está:* `specs/outcome.md` (Problema, Outcome e indicadores 1 y 7), `specs/business-rules.md` (Tarifa vigente de ejemplo) y `PRODUCT.md` (Outcome).

---
### 4. ¿Qué pasa si el destino está muy lejos?

Si la línea recta pasa de 15 km entre centros de celda, no hay cobertura. No se llama al servicio de rutas ni se guarda el par. En el ejemplo de la spec, Tocumen está a 17.445 km y queda fuera.

*Dónde está:* `specs/business-rules.md` (Anillos y Fuera de cobertura) y `specs/ai-log.md` (F0).

### 5. ¿Por qué H3 y no, por ejemplo, calcular siempre con la ruta exacta?

La idea era una tarifa que mezcle zona y distancia y que sea estable para el mismo destino. Por eso cada dirección se ubica en una celda H3 de resolución 9 y la distancia se mide entre el centro de la celda de origen y el de la de destino, no entre las puertas. Sobre esa distancia se aplican los anillos de precio y, si la ruta real es más larga que lo normal, un factor de desvío de 1.4 y un recargo de B/. 0.35 por kilómetro de exceso. Como el precio se guarda por par de celdas y versión de tarifa, cualquier punto dentro de la misma celda cotiza igual hacia el mismo destino: la primera vez se calcula la ruta y las siguientes cotizaciones de ese par reutilizan la fila. Además H3 es una librería del backend, no un servicio externo, así que no se cuela ningún dato de tráfico en el precio.

*Dónde está, y qué se verificó contra el código:* la resolución 9 (`specs/business-rules.md` líneas 22 y 32; `backend/app/domain/h3.go` línea 10), medir entre centros de celda (`business-rules.md` línea 22; `backend/app/services/tariff/geo.go` líneas 36 y 49), los anillos (`business-rules.md` líneas 38 a 42; `tariff/config.go` líneas 53 a 57), el factor de desvío 1.4 (`business-rules.md` línea 35; `config.go` línea 50) y el recargo de 0.35 (`business-rules.md` línea 36; `config.go` línea 51). Una precisión: el kilometraje de la ruta real (`km_ruta`) lo mide el proveedor de rutas con las coordenadas de las puertas, no con los centros (`tariff/service.go` líneas 249 y 278), salvo el par de la demo, que usa una polilínea publicada (línea 272); lo que sale del centro de celda es la línea recta.

**Por confirmar:** El motivo («mezclar zona y distancia, estable para el mismo destino») es la explicación que dio Gus por medio de su asistente principal; no está escrito en el repo y falta que él lo confirme. Qué otras alternativas se evaluaron: tampoco está (PC-15). No se dice el tamaño de la celda («unos 170 m»): el repo no lo trae.

---
### 6. ¿Y si cambian los precios?

Cambiar cualquier valor que afecte el precio crea una versión nueva de la tarifa. Los envíos ya confirmados no se recalculan, y cotizar el mismo par con la misma versión devuelve el mismo total. Cambiar la configuración que no es tarifa, como los 30 minutos de vigencia de una cotización, no abre versión.

*Dónde está:* `specs/business-rules.md` (Configuración que afecta el precio) y `specs/api.md` (Tarifas).

### 7. ¿Cómo evitan errores de redondeo con el dinero?

Los montos van en string y el backend calcula con aritmética decimal propia, no con flotantes. El redondeo final es half-up al cuarto de balboa: 8.125 queda en 8.25. Las pruebas del paquete de tarifa cubren esos casos.

*Dónde está:* `backend/app/services/tariff/decimal.go` y `decimal_test.go`; `specs/api.md` (Convenciones).

## Cómo trabajaron los agentes

### 8. ¿Cómo trabajaron los agentes?

Gus dirigía y cada agente tenía un rol y su área: un PM que escribía issues, specs y mocks; tres agentes de código para backend, web y móvil; uno de pruebas, CI y revisión; y uno de supervisión y marca. Cada agente tomaba una issue, abría su rama desde main (`agent/<rol>/<issue>-<slug>`), y cuando trabajaban a la vez, cada uno en su propio worktree. El contrato de la API iba primero. Todo entraba por pull request con CI y pruebas, y Gus revisaba y mergeaba.

*Dónde está:* `AGENTS.md`, `WORKFLOW.md` y `specs/architecture.md` (Componentes).

### 9. ¿Cómo se sabe qué hizo un humano y qué hizo un agente?

Los commits de un agente llevan un autor que lo identifica, con el formato «Nombre (agente)», y un trailer `Agent: ...` en la última línea. Los de Gus no llevan trailer. Las ramas también: `agent/...` para agentes y `human/...` para Gus. Eso se puede ver en el historial de git y en los PRs.

*Dónde está:* `WORKFLOW.md` (Ramas y Commits) y la tabla de agentes en `AGENTS.md`.

### 10. ¿Quién revisaba lo que hacían los agentes?

Cada PR tenía que traer CI en verde y pruebas. AsisQA tenía el rol de pruebas, CI y revisión. Al final, Gus revisaba y mergeaba; un agente no mergea su propio PR salvo que Gus lo pida.

*Dónde está:* `WORKFLOW.md` (Pull requests) y `AGENTS.md` (Historial de agentes).

### 11. ¿Qué es el AI Development Log?

Una bitácora que cada fase actualiza, sin borrar lo anterior. Cada entrada dice la fase, qué agente y con qué trailer, el modelo, qué pidió Gus, qué se produjo, qué decidió el agente, qué quedó pendiente de Gus, los riesgos y lo que no se hizo a propósito. No lleva secretos ni claves. Hoy tiene seis entradas, todas del 15 de diciembre: F0, el traspaso a desarrollo local con Orca, F1, F2, el desarrollo local en la PC de Gus y Orca.

*Dónde está:* `specs/ai-log.md`.

**Por confirmar:** En F1, F2, desarrollo local y Orca, el propio log dice que el modelo «no consta en el repositorio» y que falta que Gus lo confirme (PC-5).

---
### 12. ¿Qué modelos de IA usaron?

Lo que está registrado: Asistech y Grok Bot figuran en el log con Grok 4.7 y Grok Bot. De las demás entradas (F1, F2, desarrollo local y Orca), el log dice que el modelo no consta en el repositorio. Tampoco consta qué parte del trabajo corrió dentro de Orca; el historial de git solo muestra los trailers `Asiscode N`.

*Dónde está:* `specs/ai-log.md` (campo «Modelo» de cada entrada y la entrada de Orca).

**Por confirmar:** Modelo de Asiscode 1, 2 y 3 y de AsisQA, y qué corrió en Orca: por confirmar (PC-5).

---
### 13. ¿Usaron MCP y skills?

Skills sí: hay guías por rol en `.cursor/skills/` (backend, web, móvil, QA y PM) y una de Goravel en `backend/.agents/skills/`. De MCP, el repo no dice qué servidores se usaron.

*Dónde está:* `AGENTS.md` (Skills).

**Por confirmar:** Qué MCP usaron los agentes: por confirmar (PC-5).

### 14. ¿Qué pasó con los agentes después?

El 15 de diciembre de 2026 el desarrollo pasó a local, en la PC de Gus, con su suite de agentes de Orca. Se acordó no usar agentes en la nube ni nada que consuma uso on-demand. El trabajo del equipo anterior queda en el historial y en los trailers.

*Dónde está:* `AGENTS.md`, `WORKFLOW.md` y `specs/ai-log.md` (entrada de traspaso).

## Arquitectura y producto

### 15. ¿Qué cambió entre el diagrama original y el final, y por qué?

Las capas son las mismas: clientes, API en Go, PostgreSQL, WebSockets, mapas y pago opcional. Cambiaron las herramientas: JWT propio en vez de Supabase Auth, app Expo en vez de la PWA del mensajero, una ruta pública `/r/:token` en la web en vez de TanStack Start con SSR, y entraron persona, sucursales, soporte y admin. Stripe quedó en modo prueba y el seguro es ficticio.

*Dónde está:* `specs/architecture.md` (Qué cambió respecto al dibujo aprobado) y `docs/architecture/`. La razón de cada cambio: por confirmar.

**Por confirmar:** El repo documenta el cambio pero no el motivo (PC-4).

### 16. ¿Por qué Go con Goravel?

El stack lo cerró Gus: backend en Go con Goravel, web en React con Vite y shadcn/ui, móvil en Expo, PostgreSQL, y REST y WebSockets en el mismo proceso. El repo no explica el porqué.

*Dónde está:* `specs/architecture.md` (inicio).

**Por confirmar:** Motivo de la elección: por confirmar (PC-4).

### 17. ¿Cómo se cierra una entrega?

El repartidor necesita el PIN de 4 dígitos que tiene quien recibe y tomar una foto. Sin PIN correcto y foto, el envío no pasa a entregado. El PIN se guarda hasheado, se muestra una sola vez al confirmar, y al quinto intento malo se bloquea; solo soporte lo regenera. La recogida también exige foto.

*Dónde está:* `PRODUCT.md` (Flujos 5 y 7), `specs/ai-log.md` (decisiones del PIN) y `specs/outcome.md` (indicador 5).

### 18. ¿Qué ve quien recibe el paquete?

Abre el enlace sin cuenta: un mapa, una frase de estado, el primer nombre del repartidor y la ruta. Nunca ve el precio, el contenido, el valor declarado, el PIN ni teléfonos. Si tiene la app, el enlace la abre; si no, se abre en el navegador.

*Dónde está:* `PRODUCT.md` (Flujo 8) y `specs/ai-log.md`.

### 19. ¿La ubicación del repartidor es real?

En la app, el repartidor manda el GPS de su celular: sube por REST y baja por WebSocket a quien mira el envío. En la demo grabada el repartidor es simulado, José: el servidor lo mueve cada 2 segundos por una ruta de Ciudad de Panamá. Se detiene en camino y la entrega la sigue cerrando una persona con el PIN.

*Dónde está:* `PRODUCT.md` (Flujos 6 y 12) y `specs/ai-log.md` (entrada de F1).

---
### 20. ¿Por qué la demo es un video y no en vivo?

Porque es una grabación del prototipo corriendo en local, con datos de demostración y todo simulado (mapas, pagos y correo). Muestra el flujo completo en 75 segundos: cotizar, confirmar, asignar, seguir el envío, entregar con PIN y ver el gasto del negocio. Si piden verlo corriendo, se levanta con un comando (`./scripts/demo.sh` o `demo.ps1`) en una PC con Docker, sin claves.

*Dónde está:* [video.md](video.md), `backend/README.md` y `specs/ai-log.md` (La demo corre con `MAPS_PROVIDER=mock`).

**Por confirmar:** Qué se ve en los pasos de José y el mapa de la grabación: se verifica al ver el video (PC-16).

---
### 21. ¿Cómo se asigna el repartidor?

De dos maneras: soporte elige uno disponible, o el sistema elige el más cercano. El repartidor recibe una oferta y tiene 180 segundos para aceptarla; si no, el envío vuelve a confirmado.

*Dónde está:* `PRODUCT.md` (Flujo 4) y `specs/business-rules.md` (valores de configuración).

### 22. ¿Los pagos y el seguro son reales?

No. Stripe va solo en modo prueba y, por defecto, en mock. El seguro «Protección Yvo (demo)» es ficticio: no es una póliza ni una aseguradora. Stripe no opera comercios en Panamá, así que cobros reales están fuera de alcance.

*Dónde está:* `PRODUCT.md` (Alcance) y `specs/business-rules.md` (Seguro ficticio).

### 23. ¿Qué falta por terminar?

Según el README al 15 de diciembre: pagos con Stripe en prueba (#20), facturas y correo con Resend (#21), sucursales y miembros por API (#18), la prueba de Routes con clave real (#53) y Google Maps real (#59); después, la presentación (#63) y la entrega (#27). Las rutas del admin para usuarios y activación de repartidores (#54) ya están: entraron con el PR #96. El flujo del repartidor y el seguimiento en vivo, que no se recortan, sí están.

*Dónde está:* `README.md` (Estado), `specs/ai-log.md` (entrada de F2, Qué quedó pendiente de Gus) y `PRODUCT.md` (Orden de recortes).

**Por confirmar:** Confirmar el estado real el día 16 (PC-7).

---
### 24. ¿Funciona sin claves de Google, Stripe o Resend?

Sí. Maps, pagos y correo corren en mock por defecto: sin clave de Maps la ruta de un par nuevo es la recta por un factor de desvío y la demo usa una polilínea guardada. Un comando, `./scripts/demo.sh`, levanta Postgres, la API y la web.

*Dónde está:* `specs/architecture.md` (Integraciones) y `README.md` (Correr la demo).

## Pruebas y calidad

### 25. ¿Cómo lo probaron?

Hay pruebas del backend contra PostgreSQL, de la web con Vitest y del móvil con Jest, y una prueba e2e que levanta la demo con Docker Compose y recorre el flujo completo: Ana cotiza y confirma, soporte asigna a José, el simulador lo mueve, el rastreo público lo ve y José entrega con el PIN. Todo corre en GitHub Actions en cada pull request.

*Dónde está:* `docs/ci.md`, `.github/workflows/ci.yml` y `tests/e2e/`.

### 26. ¿Validaron el prototipo con usuarios?

El indicador 8 del outcome plantea una prueba con negocio o persona, repartidor, quien recibe y soporte. En el repo no hay resultados escritos.

*Dónde está:* `specs/outcome.md` (Indicadores de éxito).

**Por confirmar:** Si se hizo la prueba y qué se encontró: por confirmar (PC-3).

### 27. ¿Qué riesgos vieron en el camino?

Uno fue el dinero con flotantes: si el backend calcula así, el total puede dejar de ser 8.25; por eso las pruebas usan decimal. Otro, que web y móvil inventaran su propio JSON, y por eso el contrato va primero. Y que el diagrama original y el final no son el mismo dibujo, por eso se muestran los dos.

*Dónde está:* `specs/ai-log.md` (entrada de F0, Riesgos).

## Negocio y siguientes pasos

### 28. ¿Cómo ganaría dinero Yvo?

El repo no define un modelo de negocio. Lo que sí está: la persona paga por envío y una ferretería de la demo factura al mes; los montos son de ejemplo y configurables.

*Dónde está:* `specs/ai-log.md` (F0) y `specs/business-rules.md`.

**Por confirmar:** Modelo de negocio, costos y precios reales: por confirmar con Gus (PC-9).

### 29. ¿Dónde se hospedaría y cómo escala?

Todavía no hay decisión de hospedaje: en local la API escucha en el puerto 3000 y la demo corre en Docker Compose. Despliegue productivo está fuera de alcance de esta entrega.

*Dónde está:* `specs/architecture.md` (tabla de cambios) y `PRODUCT.md` (Fuera de alcance).

### 30. ¿Qué harían distinto o qué sigue?

Lo que está documentado como siguiente: lo pendiente de la pregunta «¿Qué falta por terminar?» y las ideas fuera de alcance de hoy, como cobros reales, SMS, precios dinámicos, varios vehículos o cobertura de más de 15 km.

*Dónde está:* `PRODUCT.md` (Fuera de alcance) y `README.md` (Estado).

**Por confirmar:** Qué haría distinto el grupo: respuesta de Gus (PC-10).

