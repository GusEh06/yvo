# Presentación

Material para la exposición del 16 de diciembre de 2026, de 6:30 a 8:30 p. m., en el salón 3-320. Máximo 4 minutos y 5 láminas, y vale el 60 % de la nota. Issue [#63](https://github.com/GusEh06/yvo/issues/63).

Está escrito sin depender de la herramienta con que se hagan las láminas. Aquí solo hay texto: el guion, las notas y las respuestas.

| Archivo | Qué es |
| --- | --- |
| [guion.md](guion.md) | Guion de 4 minutos en 5 láminas, con segundos por lámina, qué va en pantalla y notas para quien presenta |
| [preguntas.md](preguntas.md) | Banco de preguntas con respuestas cortas y el archivo del repo de donde sale cada una |
| [video.md](video.md) | Guion del video de respaldo de la demo, de 1 a 2 minutos |

Video de respaldo: (enlace pendiente).

## Reglas con las que está escrito

- Todo sale de lo que ya está en el repo: `specs/`, `PRODUCT.md`, `docs/architecture/`, `specs/ai-log.md` y el código de la tarifa. No hay métricas ni afirmaciones nuevas.
- Lo que el repo no dice queda marcado como **por confirmar** y se junta abajo.
- La demo sigue [PRODUCT.md](../../PRODUCT.md), paso por paso.

## Por confirmar

Cosas que solo Gus puede decidir o que hay que verificar antes de exponer.

- **PC-1.** Quién presenta y cómo se reparten los 4 minutos. La portada dice «Presentadores: por definir (Gus)»; el guion está escrito en plural, para uno o varios.
- **PC-2.** Cómo se corre la demo en vivo: si el paso de José (repartidor) va en un celular real o en otra pestaña. PRODUCT.md dice celular, y el README marca la opción `-Movil` de la demo como «no verificada». Hay que ensayarlo con el equipo que se lleve al salón.
- **PC-3.** Si hubo una prueba de uso con personas (indicador 8 de `specs/outcome.md`). No hay evidencia en el repo, así que el guion no afirma resultados.
- **PC-4.** Por qué se eligió Go con Goravel, Expo y JWT propio, y por qué se dejaron Supabase, la PWA y TanStack. El repo documenta el cambio (tabla de `specs/architecture.md`), no la razón. Solo se sabe que el stack «lo cerró Gus».
- **PC-5.** MCP: el repo no dice qué servidores MCP usaron los agentes. Tampoco qué modelo usó cada agente: `specs/ai-log.md` solo registra a Asistech (Grok 4.7) y a Grok Bot. El guion no menciona MCP hasta que Gus lo confirme.
- **PC-6.** AI Development Log: el README dice que todavía no tiene las entradas de F1 y F2. Decidir si se completan antes de exponer o si se dice tal cual.
- **PC-7.** Qué se dice en «lo que falta» el día 16. El README (al 15 de diciembre) lista Stripe (#20), facturas y Resend (#21), sucursales y miembros por API (#18), las rutas de admin (#54) y Google Maps real (#59). Confirmar el estado real ese día.
- **PC-8.** Cifras para la lámina de entregables (cantidad de PRs, issues, commits, pruebas). El guion no cita ninguna porque no están escritas en el repo. Si Gus las quiere, contarlas el día antes con `gh` y `git log`.
- **PC-9.** Modelo de negocio, costos y a quién se le cobraría. No está en el repo; el prototipo usa precios de ejemplo configurables.
- **PC-10.** Qué haría distinto el grupo y los siguientes pasos más allá de la lista de pendientes.
- **PC-11.** Texto exacto del mensaje de error cuando el PIN es malo, y cuánto suma el panel de Ana después de la demo. El guion no cita ninguno de los dos: verificarlos al ensayar. La semilla trae un resumen de diciembre de B/. 13.00 (2 envíos) y el envío de la demo debería sumar B/. 8.25 a esa cifra.
- **PC-12.** El cronometraje real. Los tiempos del guion salen de contar palabras (unas 2.3 por segundo), no de un ensayo. Hay que cronometrar con voz alta y ajustar.
- **PC-13.** Video: si lleva voz en off o solo subtítulos, quién lo graba, dónde se guarda (en el repo o enlazado) y el enlace final. En el README quedó «(enlace pendiente)».
- **PC-14.** Si la portada lleva además el nombre de la universidad, la facultad o la fecha. Aparecen en el repo (UTP, FISC, 16 de diciembre) pero los datos fijos pedidos son los de la tabla de la portada.
- **PC-15.** Por qué se eligió H3 frente a otras formas de medir la distancia, y qué alternativas se evaluaron. El repo explica cómo funciona H3 en la tarifa, no por qué se eligió.
