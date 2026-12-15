# Yvo — Problema / Outcome

**Asignatura:** Tópicos Especiales II — UTP, FISC, grupo 1GS-241  
**Estudiante:** Gus  
**Profesor:** Regis Rivera  
**Entrega:** miércoles 16 de diciembre de 2026, 5:30 p. m. (hora de Panamá)  
**Estado:** actualizado en la fase F0 (15 de diciembre de 2026)

El outcome y el diagrama enviados antes al profesor figuran como DSaIA-241. Este documento parte de ese texto y lo actualiza al alcance con el que se construye el prototipo. El problema de fondo no cambió.

## Problema

Hoy, muchos negocios que necesitan enviar paquetes dependen de servicios cuyo precio cambia según la hora, el tráfico o la temporada (como ocurre en plataformas tipo Uber). Esa incertidumbre encarece la operación y complica cotizar un envío al cliente final con anticipación.

Lo mismo le pasa a una persona que manda un paquete de vez en cuando: no puede decir de antemano cuánto va a pagar.

Además, una vez que el paquete sale, quien lo envía y quien lo espera suelen quedar sin visibilidad. No saben con claridad dónde va el repartidor ni en qué estado está el envío hasta que llega, o hasta que no llega. Eso genera llamadas, mensajes y desconfianza.

## Usuarios

- **Persona natural.** Manda un paquete propio, sin registrar un negocio. Usa la web y la app.
- **Negocio.** Se registra con una o varias sucursales. El dueño ve todos los envíos y el gasto del negocio. Cada sucursal ve solo lo suyo. Usa la web y la app.
- **Repartidor.** Trabaja en la app, con el GPS del celular. Acepta el envío, lo recoge con una foto, va en camino y lo entrega.
- **Soporte y admin.** Trabajan en la web. Asignan repartidores, atienden casos y ven toda la operación.
- **Quien recibe el paquete.** No necesita cuenta para seguir el enlace que le comparten por WhatsApp. Para soltar el paquete dicta un PIN.

El negocio sigue siendo el usuario principal de la plataforma. La persona natural entra en el mismo producto, con la misma tarifa fija.

## Outcome

Yvo es delivery a **tarifa fija** con seguimiento en vivo, para negocios que no quieren precios cambiantes y también para personas.

El precio sale de la distancia (celdas H3 y la ruta en moto). No se recalcula por hora, tráfico ni temporada. El negocio, o la persona, registra el envío, ve cuánto va a pagar antes de confirmar, y comparte un **enlace de rastreo**. Con ese enlace, en el mapa se ve al repartidor y el estado del paquete hasta la entrega. Si el celular tiene la app, el enlace la abre. Si no, se abre en el navegador.

El repartidor cierra la entrega con el PIN de quien recibe y una foto. Quien mandó el paquete puede pedir ayuda sobre ese envío y soporte ve el caso. El negocio tiene un panel con sus envíos y un gasto mensual predecible, porque cada precio quedó cerrado al confirmar.

En corto: quien envía opera con un costo predecible, y quien espera el paquete deja de estar a ciegas.

## Qué se espera del prototipo

El prototipo demuestra el flujo completo sin claves reales. Los interruptores salen en modo simulado (`MAPS_PROVIDER=mock`, `PAYMENTS_PROVIDER=mock`, `EMAIL_PROVIDER=log`). La guía está en [docs/api-keys-setup.md](../docs/api-keys-setup.md).

- Cotización fija, guardada por par de celdas y versión de tarifa. Por encima de 15 km en línea recta entre centros de celda, fuera de cobertura.
- Asignación del repartidor manual o automática simple.
- Recogida con foto, GPS en el camino, entrega con PIN y foto, y la línea de tiempo del paquete.
- Enlace público y actualización por WebSockets.
- Botón de ayuda por envío y panel de soporte.
- Stripe en modo prueba, un seguro de paquete ficticio (no es una póliza real) y facturas por correo con Resend.
- Un repartidor simulado que recorre una ruta en Ciudad de Panamá, para poder mostrar el flujo sin una moto en la calle.

Los valores de la tarifa, los tamaños y el seguro son de ejemplo y configurables. El detalle está en [business-rules.md](business-rules.md).

## Indicadores de éxito

Para considerar que el outcome se cumple en el prototipo:

1. **Tarifa predecible.** El 100 % de las cotizaciones mostradas salen de la distancia y de la versión de tarifa vigente. No se recalculan por hora, tráfico o temporada. Cotizar otra vez el mismo par de celdas, con el mismo tamaño, el mismo seguro y la misma versión, devuelve el mismo total.
2. **Registro del envío.** Una persona o un negocio completa origen, destino, destinatario, contenido, valor declarado y tamaño, ve la cotización fija y confirma en un solo flujo.
3. **Visibilidad compartida.** Quien abre el enlace ve en el mapa la ubicación del repartidor y el estado del paquete, en la app si está instalada y en el navegador si no.
4. **Estados claros.** Cada envío recorre solo transiciones válidas (de cotizado a confirmado, asignado, aceptado, recogido, en camino y entregado, más cancelación e incidencia) y esos cambios se reflejan en el enlace.
5. **Cierre de la entrega.** Sin el PIN correcto y sin la foto, el envío no pasa a entregado.
6. **Ayuda.** Desde un envío se abre un caso y soporte lo ve en su panel.
7. **Gasto predecible.** El panel del negocio suma los envíos confirmados del mes con el precio ya cerrado, no con una estimación por tráfico.
8. **Validación de uso.** En una prueba del prototipo (negocio o persona, repartidor, quien recibe, soporte), el flujo se termina sin pasos críticos rotos. Los participantes confirman que el precio fue claro y que el rastreo bajó la incertidumbre. El repartidor puede ser el simulado.

## Fuera de este outcome

Yvo no promete tiempo de llegada según el tráfico: las motos se cotizan por distancia. No vende un seguro real. No cambia el precio después de confirmado. No cubre, en esta tarifa de ejemplo, una línea recta de más de 15 km entre centros de celda.
