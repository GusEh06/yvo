# Guion del video de la demo

La demo de la exposición **no es en vivo**: es este video, incrustado en el deck HTML (lo arma otro agente) y narrado por quien presenta en la lámina 5 ([guion.md](guion.md)). Dura **75 segundos**, que caben en el rango de 1 a 2 minutos del video de respaldo que pide la issue #63, así que el mismo archivo hace las dos cosas: es la demo de la lámina y es el respaldo que se enlaza en el README.

Lo graba otro agente, con mocks (sin claves) y con mapas de OpenStreetMap, sobre el recorrido de [PRODUCT.md](../../PRODUCT.md) (sección «Demo para la presentación»). Si PRODUCT.md cambia, este guion se ajusta.

El video todavía no existe. Cuando esté, su enlace (o su ruta en el repo) va en el README, en la fila «Presentación y video». Hoy ahí dice «Video de respaldo: (enlace pendiente)».

## Antes de grabar

- Levantar la demo: `./scripts/demo.ps1` (Windows) o `./scripts/demo.sh`. Todo en mock, sin claves.
- Cuentas con contraseña `clave-demo-123`: Ana (`ana@ferreteriaelpuente.pa`), Carla (`carla@yvo.pa`) y José (`jose.mendoza@yvo.pa`). La lista completa está en `specs/api.md` (Reparto de la demo).
- José es el repartidor simulado: el simulador lo mueve cada 2 segundos y se detiene en camino. El PIN lo escribe una persona.
- Apuntar el PIN que sale al confirmar: se muestra una sola vez.
- Tener la ventana del enlace de rastreo (`/r/{token}`) abierta aparte, para pasar a ella sin buscar.
- Cómo se muestran los pasos de José en el video (vista del repartidor en web o móvil) y qué mapa se ve: PC-16. El guion no depende de eso: describe qué pasa, no en qué pantalla.

## Guion

Duración total: **75 segundos**. Son los mismos pasos y segundos de la lámina 5 del [guion](guion.md).

| # | Cuadro | Qué se ve | Voz en off | Segundos | Acumulado |
| --- | --- | --- | --- | --- | --- |
| 1 | Ana cotiza y confirma | Web como Ana, de Ferretería El Puente. Cotiza Obarrio a Casco Antiguo, mediano, valor 80.00, con seguro. La cotización muestra **B/. 8.25**. «Confirmar envío». Salen el PIN y el enlace | «Esta es la demo grabada: el prototipo corriendo en local, con datos de demostración. Ana, dueña de una ferretería, cotiza de Obarrio al Casco Antiguo, paquete mediano con seguro. Antes de confirmar ya ve B/. 8.25. Confirma, y salen el PIN y el enlace.» | 22 | 0:22 |
| 2 | Soporte asigna | Web como Carla, soporte, en la mesa. Asigna el envío a José | «Soporte lo asigna a José.» | 5 | 0:27 |
| 3 | José acepta y recoge | José acepta la oferta, toma la foto de recogida y arranca el simulador | «José acepta, toma la foto de recogida y arranca.» | 8 | 0:35 |
| 4 | Quien recibe sigue el envío | `/r/{token}`. La gota se mueve por la ciudad y el avatar cambia a «está llegando» | «Quien recibe abre el enlace, sin cuenta, y ve al repartidor moverse por la ciudad. No ve precio ni teléfonos. El avatar avisa que está llegando.» | 13 | 0:48 |
| 5 | Entrega con PIN | José escribe un PIN malo, se ve el aviso, escribe el correcto y toma la foto. El avatar celebra en jade: «Entregado» | «Para entregar hace falta el PIN y una foto. Un PIN malo no pasa. Con el correcto, queda entregado.» | 17 | 1:05 |
| 6 | El panel de Ana | Web como Ana. El panel suma el envío al gasto del mes. Cierre con el logo de Yvo | «El panel de Ana ya suma el envío al gasto del mes. Precio fijo, visibilidad compartida, entrega verificada. Gracias.» | 10 | 1:15 |

## Notas de producción

- Los cortes tienen que respetar los segundos de la tabla: la voz de la lámina 5 está medida contra ellos (unas 2.3 palabras por segundo).
- Voz en off grabada, voz en vivo encima o solo subtítulos, y dónde se guarda el archivo (en el repo, que pesa, o enlazado): PC-13. Con voz en vivo, quien presenta usa la columna de voz como texto; los mismos textos sirven como subtítulos.
- No mostrar claves ni archivos `.env`. La demo no las usa.
- No citar el mensaje de error del PIN ni la cifra del panel en la voz: ninguno está escrito en el repo (PC-11). Mostrarlos tal como salgan al grabar.
- La grabación es del prototipo en local con datos de demostración, y así se dice en la voz del paso 1.
- Antes de dar por bueno el video, abrirlo sin red y desde el deck HTML.
- Si el video se pasa de 75 segundos, se recorta el paso 3, no los demás.
