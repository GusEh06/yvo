# Presentación

Material para la exposición del 16 de diciembre de 2026, de 6:30 a 8:30 p. m., en el salón 3-320. Máximo 4 minutos y 5 láminas, y vale el 60 % de la nota. Issue [#63](https://github.com/GusEh06/yvo/issues/63).

**Formato:** un deck HTML con los videos incrustados, que arma otro agente. Aquí no se construye el deck: solo hay texto, el guion, las notas y las respuestas. La demo **no es en vivo**: es un video de 75 segundos, grabado por otro agente con mocks y OpenStreetMap, que se narra en la lámina 5.

| Archivo | Qué es |
| --- | --- |
| [guion.md](guion.md) | Guion de 4 minutos (240 s) en 5 láminas, con segundos por lámina, qué va en pantalla y notas para quien presenta |
| [preguntas.md](preguntas.md) | Banco de preguntas con respuestas cortas y el archivo del repo de donde sale cada una |
| [video.md](video.md) | Guion del video de la demo, de 75 segundos: es la lámina 5 y también el respaldo de 1 a 2 minutos |

Video: (enlace pendiente).

## Tiempos

Portada, problema y Yvo, 30 s; arquitectura original y final, 45 s; los cuatro entregables, 45 s; AI Development Log y multiagentes, 45 s; demo en video, 75 s. Total, 240 s.

## Los cuatro entregables

La lista de la lámina 3 es la que dio Asistech: reglas de negocio (`specs/business-rules.md`), contrato de la API (`specs/api.md`), criterios de aceptación (`specs/acceptance-criteria.md`) y repo, issues y commits. La issue #63 pide otra: specs, issues y PRs con commits de humano y de agente, pruebas y CI, y modelo de datos. Se dejó la de Asistech; pruebas y CI y modelo de datos no tienen lámina, pero siguen en el repo y en [preguntas.md](preguntas.md).

## Reglas con las que está escrito

- Todo sale de lo que ya está en el repo: `specs/`, `PRODUCT.md`, `docs/architecture/`, `specs/ai-log.md` y el código de la tarifa. No hay métricas ni afirmaciones nuevas.
- Lo que el repo no dice queda marcado como **por confirmar** y se junta abajo.
- La demo sigue [PRODUCT.md](../../PRODUCT.md), paso por paso, grabada en video.

## Por confirmar

Cosas que solo Gus puede decidir o que hay que verificar antes de exponer.

- **PC-1 (asumido).** Gus presenta solo. No está confirmado: se asumió con la respuesta que llegó por su asistente principal. La portada dice «Presentadores: Gus (asumido)» y el guion está en primera persona del singular.
- **PC-3.** Si hubo una prueba de uso con personas (indicador 8 de `specs/outcome.md`). No hay evidencia en el repo, así que el guion no afirma resultados.
- **PC-4.** Por qué se eligió Go con Goravel, Expo y JWT propio, y por qué se dejaron Supabase, la PWA y TanStack. El repo documenta el cambio (tabla de `specs/architecture.md`), no la razón. Solo se sabe que el stack «lo cerró Gus».
- **PC-5.** MCP: el repo no dice qué servidores MCP usaron los agentes. Tampoco qué modelo usó cada agente: `specs/ai-log.md` solo registra a Asistech (Grok 4.7) y a Grok Bot. El guion no menciona MCP hasta que Gus lo confirme.
- **PC-7.** Qué se dice en «lo que falta» el día 16. Se define al final, el día 16. El README (al 15 de diciembre) lista Stripe (#20), facturas y Resend (#21), sucursales y miembros por API (#18), la prueba de Routes con clave (#53) y Google Maps real (#59). Las rutas de admin (#54) ya entraron con el PR #96.
- **PC-8.** Cifras para la lámina de entregables (cantidad de PRs, issues, commits, pruebas). El guion no cita ninguna porque no están escritas en el repo. Si Gus las quiere, contarlas el día antes con `gh` y `git log`.
- **PC-9.** Modelo de negocio, costos y a quién se le cobraría. No está en el repo; el prototipo usa precios de ejemplo configurables.
- **PC-10.** Qué haría distinto el grupo y los siguientes pasos más allá de la lista de pendientes.
- **PC-11.** Texto exacto del mensaje de error cuando el PIN es malo, y cuánto suma el panel de Ana después de la demo. El guion no cita ninguno de los dos: verificarlos al ver el video. La semilla trae un resumen de diciembre de B/. 13.00 (2 envíos) y el envío de la demo debería sumar B/. 8.25 a esa cifra.
- **PC-12.** El cronometraje real. Los tiempos del guion salen de contar palabras (unas 2.3 por segundo), no de un ensayo. Hay que cronometrar con voz alta, con el video final.
- **PC-13.** Video: si lleva voz en off o la voz va en vivo encima, dónde se guarda (en el repo o enlazado) y el enlace final. El deck HTML tiene que reproducirlo sin red. En el README quedó «(enlace pendiente)».
- **PC-14.** Si la portada lleva además el nombre de la universidad, la facultad o la fecha. Aparecen en el repo (UTP, FISC, 16 de diciembre) pero los datos fijos pedidos son los de la tabla de la portada.
- **PC-15.** Por qué H3 (parcial). La explicación que dio Gus —una tarifa que mezcle zona y distancia y sea estable para el mismo destino— no está escrita en el repo y falta que él la confirme. Lo técnico sí se verificó (ver abajo). No se escribe el tamaño de la celda («unos 170 m»): ni las specs ni el código lo traen. Tampoco qué alternativas se evaluaron.
- **PC-16.** Qué se ve en el video en los pasos de José (vista del repartidor, en web o móvil) y que el mapa sea OpenStreetMap, como dijo la PM. Verificar al ver la grabación.

### Resueltas

- **PC-2.** Demo en vivo o en celular: ya no hay demo en vivo. Es un video grabado por otro agente con mocks y OpenStreetMap. Se quitaron del guion el paso de José en un celular y los pasos de la demo en vivo.
- **PC-6.** AI Development Log: ya tiene las entradas de F1 y F2 (PR #99), además de «Desarrollo local en la PC de Gus» y «Orca». El README se corrigió y el guion y las preguntas ya no dicen que faltan. Queda lo que el propio log dice que no sabe: el modelo de cada agente «no consta» (PC-5).

### Verificación de PC-15 (H3)

Contra `specs/business-rules.md` y el código de la tarifa:

| Parte de la explicación | Resultado | Dónde |
| --- | --- | --- |
| Celdas H3 de resolución 9 | Coincide | `business-rules.md` líneas 22 y 32; `backend/app/domain/h3.go` línea 10; `tariff/config.go` líneas 47 y 97 |
| Origen y destino pasan al centro del hexágono | Coincide, para la línea recta | `business-rules.md` línea 22; `tariff/geo.go` líneas 36 y 49. Ojo: la ruta real se mide con las coordenadas de las puertas (`tariff/service.go` líneas 249 y 278), salvo el par de la demo |
| Anillos | Coincide: 3.50, 4.50, 6.00 y 8.00 hasta 3, 6, 10 y 15 km | `business-rules.md` líneas 38 a 42; `tariff/config.go` líneas 53 a 57 |
| Factor de desvío | Coincide: 1.4 | `business-rules.md` línea 35; `tariff/config.go` línea 50 |
| Recargo por exceso | Coincide: B/. 0.35 por km | `business-rules.md` línea 36; `tariff/config.go` línea 51 |
| Celda de «unos 170 m» | **No consta en el repo**: no se escribe | Búsqueda sin resultados en `specs/`, `docs/architecture/`, `PRODUCT.md` y `backend/app` |
| Motivo: mezclar zona y distancia, estable para el mismo destino | **Por confirmar**: es intención de Gus, no está en el repo. Lo que sí está es que el mismo par de celdas da el mismo precio | `business-rules.md` línea 22 y `tariff/service.go` líneas 246 a 248 |
