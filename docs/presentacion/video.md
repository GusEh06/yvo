# Guion del video de respaldo

Es el plan B de la demo, por si falla la red o el equipo: entre 1 y 2 minutos, con el mismo recorrido de [PRODUCT.md](../../PRODUCT.md) (sección «Demo para la presentación»). Si PRODUCT.md cambia, este guion se ajusta.

El video todavía no existe. Cuando esté, su enlace (o su ruta en el repo) va en el README, en la fila «Presentación y video». Hoy ahí dice «Video de respaldo: (enlace pendiente)».

## Antes de grabar

- Levantar la demo: `./scripts/demo.ps1` (Windows) o `./scripts/demo.sh`. Todo en mock, sin claves.
- Cuentas con contraseña `clave-demo-123`: Ana (`ana@ferreteriaelpuente.pa`), Carla (`carla@yvo.pa`) y José (`jose.mendoza@yvo.pa`). La lista completa está en `specs/api.md` (Reparto de la demo).
- José es el repartidor simulado: el simulador lo mueve cada 2 segundos y se detiene en camino. El PIN lo escribe una persona.
- Apuntar el PIN que sale al confirmar: se muestra una sola vez.
- Tener la ventana del enlace de rastreo (`/r/{token}`) abierta aparte, para pasar a ella sin buscar.
- Cómo se resuelve el paso de José, en celular real o en otra pestaña, es PC-2. La tabla de abajo asume lo que dice PRODUCT.md.

## Guion

Duración total: **105 segundos**, dentro del 1 a 2 minutos.

| # | Cuadro | Qué se ve | Voz en off | Segundos | Acumulado |
| --- | --- | --- | --- | --- | --- |
| 0 | Entrada | Logo de Yvo y la frase «El precio sale de la distancia» | «Yvo, ya voy: delivery a tarifa fija en Ciudad de Panamá, con seguimiento en vivo.» | 8 | 0:08 |
| 1 | Ana cotiza y confirma | Web como Ana, de Ferretería El Puente. Cotiza Obarrio a Casco Antiguo, mediano, valor 80.00, con seguro. La cotización muestra **B/. 8.25**. «Confirmar envío». Salen el PIN y el enlace | «Ana, de una ferretería, cotiza un paquete mediano con seguro de Obarrio al Casco Antiguo. Ve B/. 8.25 antes de confirmar, y ese precio ya no cambia. Al confirmar salen el PIN y el enlace.» | 22 | 0:30 |
| 2 | Soporte asigna | Web como Carla, soporte, en la mesa. Asigna el envío a José | «Soporte lo asigna a José.» | 8 | 0:38 |
| 3 | José acepta y recoge | José acepta la oferta, toma la foto de recogida y arranca el simulador | «José acepta, toma la foto de recogida y sale.» | 12 | 0:50 |
| 4 | Quien recibe sigue el envío | Otra pestaña con `/r/{token}`. La gota se mueve por la ciudad y el avatar cambia a «está llegando» | «Quien espera el paquete abre el enlace, sin cuenta, y lo ve moverse por la ciudad.» | 18 | 1:08 |
| 5 | Entrega con PIN | José escribe un PIN malo, se ve el aviso, escribe el correcto y toma la foto. El avatar celebra en jade: «Entregado» | «Para entregar hace falta el PIN de quien recibe y una foto. Un PIN malo no pasa. Con el correcto, entregado.» | 22 | 1:30 |
| 6 | El panel de Ana | Web como Ana. El panel suma el envío al gasto del mes | «Y el panel de Ana ya suma el envío al gasto del mes.» | 8 | 1:38 |
| 7 | Cierre | Logo de Yvo | «Precio fijo, visibilidad compartida y entrega verificada.» | 7 | 1:45 |

## Notas de producción

- Voz en off o solo subtítulos, quién graba y dónde se guarda el archivo (en el repo, que pesa, o enlazado): PC-13. Los textos de la columna de voz sirven igual como subtítulos.
- No mostrar claves ni archivos `.env`. La demo no las usa.
- No citar el mensaje de error del PIN ni la cifra del panel en la voz: ninguno está escrito en el repo (PC-11). Mostrarlos tal como salgan al grabar.
- Antes de dar por bueno el video, abrirlo sin red.
- Un video más corto es mejor que uno que no cabe: si se pasa de 2 minutos, se recorta el paso 3.
