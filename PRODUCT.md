# PRODUCT.md — Qué es Yvo y qué tiene que hacer

Resumen de producto para agentes y para Gus. El detalle normativo vive en `specs/`: si algo de aquí no coincide con `specs/business-rules.md` o `specs/api.md`, mandan las specs y se corrige este archivo.

## Outcome

**Yvo — «Ya voy».** Delivery y mensajería a **tarifa fija** con **seguimiento en vivo**, en Ciudad de Panamá. Para negocios que no quieren un precio que cambie como en Uber, y también para personas.

- El precio sale solo de la distancia. No sube de noche, ni con tráfico, ni en temporada.
- Quien envía ve el monto antes de confirmar.
- Quien espera abre un enlace: si tiene la app, se abre la app; si no, el navegador. Ve al repartidor hasta la entrega.
- El repartidor cierra con el PIN de quien recibe y una foto.

Proyecto final de Tópicos Especiales II (UTP, FISC, 1GS-241), Prof. Regis Rivera. Más contexto: [specs/outcome.md](specs/outcome.md).

## Usuarios y roles

| Rol | Dónde | Qué hace |
| --- | --- | --- |
| `persona` | web y app | Manda paquetes propios. Paga por envío |
| `negocio` (dueño) | web y app | Se registra con su primera sucursal; ve todas sus sucursales, sus envíos y el gasto del mes |
| `sucursal` | web y app | Opera una o varias sucursales de un negocio |
| `repartidor` | app (GPS) | Acepta, recoge con foto, va en camino, entrega con PIN + foto. Queda `pendiente` hasta que admin lo activa |
| `soporte` | web | Asigna repartidores y atiende tickets |
| `admin` | web | Ve y corrige todo, crea soporte, activa repartidores |
| Quien recibe | enlace público | Sin cuenta. Sigue el enlace y dicta el PIN |

Un envío ajeno responde `404`. Matriz completa: [specs/business-rules.md](specs/business-rules.md) (Roles).

## Flujos principales

1. **Cotizar.** Origen, destino, tamaño, valor declarado y seguro opcional → `POST /api/v1/cotizaciones`. Precio fijo, vence a los 30 min.
2. **Crear envío.** `POST /api/v1/envios` con destinatario y contenido, luego `/cotizar`. Estado `cotizado`.
3. **Confirmar.** `POST /api/v1/envios/{id}/confirmar`. Se congela el precio, se genera el **PIN** (4 dígitos, se muestra una sola vez) y el **enlace** `{URL_PUBLICA}/r/{token}`. Se comparte por WhatsApp.
4. **Asignar.** Soporte elige un repartidor disponible (manual) o el sistema elige el más cercano (automática). El repartidor recibe la oferta y tiene 180 s.
5. **Recoger con foto.** El repartidor acepta, llega al origen y toma la foto. Sin foto no hay `recogido`.
6. **En camino.** Sube su ubicación cada 4–15 s. Todos los que miran el envío lo ven moverse por WebSocket.
7. **Entregar con PIN + foto.** PIN correcto y foto → `entregado`. Al quinto PIN malo se bloquea y solo soporte lo regenera.
8. **Seguimiento en vivo.** `/r/{token}` en la web o `yvo://rastreo/{token}` en la app. Muestra mapa, frase de estado, primer nombre del repartidor y ruta. Nunca precio, contenido, valor, PIN ni teléfonos.
9. **Tickets.** «Pedir ayuda» desde el envío (participantes, no el enlace anónimo). Un ticket abierto por envío. Soporte lo atiende.
10. **Panel del negocio.** Envíos de sus sucursales y gasto del mes (suma de `monto_total` con `confirmado_en` en el mes y estado distinto de `cancelado`).
11. **Mesa de soporte/admin.** Todos los envíos, asignar, tickets, regenerar PIN.
12. **Simulador.** Para la demo, el servidor mueve al repartidor simulado (José) sobre la ruta de Ciudad de Panamá cada 2 s. Se detiene en `en_camino`; el PIN lo pone una persona.

Estados: `borrador` → `cotizado` → `confirmado` → `asignado` → `aceptado` → `recogido` → `en_camino` → `entregado`, más `cancelado` e `incidencia`. Transiciones válidas en business-rules.

## Tarifa

Valores de ejemplo de la versión 1, para calibrar. La fórmula exacta y el orden de redondeos están en [specs/business-rules.md](specs/business-rules.md).

- Celdas **H3 resolución 9**. La recta `d` se mide entre centros de celda.
- Anillos por recta: 0–3 km **B/. 3.50**; 3–6 km **4.50**; 6–10 km **6.00**; 10–15 km **8.00**; más de 15 km fuera de cobertura.
- **Desvío**: si la ruta en moto `D` supera `1.4 × d`, se cobra **B/. 0.35 por km** de exceso.
- **Tamaño** (multiplicador): sobre 1.00, pequeño 1.20, mediano 1.50, grande 2.00.
- **Seguro ficticio** «Protección Yvo (demo)»: 1.5 % del valor declarado, mínimo B/. 0.50, máximo B/. 15.00 (valor declarado hasta B/. 1000).
- Redondeo final al **cuarto de balboa** (B/. 0.25).
- Ruta cacheada por **par de celdas + versión de tarifa**: el mismo par cuesta lo mismo. Solo distancia: nunca hora, tráfico ni temporada.
- Ejemplo normativo: Obarrio → Casco Antiguo, mediano, valor 80.00 con seguro = **B/. 8.25**; en sobre sin seguro = **B/. 4.75**.

## Alcance

**Dentro:** los cuatro roles, los flujos de arriba, web (React + Vite + shadcn/ui), app (Expo), API Go + Goravel con REST y WebSockets sobre PostgreSQL, mapas de Google con Map ID (con modo sin clave), Stripe solo en modo prueba, facturas por correo con Resend, simulador de ruta.

**Orden de recortes** si falta tiempo (el primero se recorta primero):

1. Resend (facturas por correo) — #21
2. Stripe — #20
3. Asignación automática — parte de #10
4. Varias sucursales — #18
5. Persona/negocio en el móvil — parte de #58

**Nunca se recorta:** el flujo del repartidor ni el seguimiento en vivo.

**Fuera de alcance:** seguros reales, cobros reales (Stripe no opera comercios en Panamá; solo `sk_test_`/`pk_test_`), SMS, precios dinámicos, varios vehículos, cobertura fuera de 15 km, despliegue productivo obligatorio.

## Criterios de aceptación (resumen)

Las historias completas Given/When/Then están en [specs/acceptance-criteria.md](specs/acceptance-criteria.md): HU-01 Registro, HU-02 Sucursales, HU-03 Cotización fija, HU-04 Fuera de cobertura, HU-05 Tamaño/seguro/redondeo, HU-06 Crear y confirmar, HU-07 Asignación, HU-08 Recoger, ir y entregar, HU-09 Línea de tiempo y enlace, HU-10 Tiempo real, HU-11 Ayuda, HU-12 Gasto del negocio, HU-13 Factura y pago de prueba, HU-14 Simulador, HU-15 Permisos, HU-16 Salud, HU-17 Mapa sin clave.

Para la nota, además del producto, el repo tiene que mostrar: ramas, issues, commits identificables (humano y agente), PRs, pruebas unitarias y automatizadas, historial de cambios, modelo de datos, diagrama de arquitectura final, README, AI Development Log y specs.

## Estado al 15 de diciembre de 2026

En `main`: CI, scaffold y auth del backend, motor de tarifa H3 con cotizaciones, web (crear envío, seguimiento público, mesa de soporte) y móvil (repartidor con simulador local, cotizar, pulido). Web y móvil corren con mocks porque falta el backend de envíos. Lo que falta y en qué orden: épica **#64**.

## Demo para la presentación (≈ 2 min dentro de los 4)

Datos del seeder (`make seed`), contraseña `SEED_USER_PASSWORD` (por defecto `clave-demo-123`). Correos en [specs/api.md](specs/api.md) (Reparto de la demo).

1. **Web, Ana (dueña de Ferretería El Puente):** cotiza Obarrio → Casco Antiguo, mediano, con seguro. Se ve **B/. 8.25** antes de confirmar. «Confirmar envío». Aparecen el PIN y el enlace.
2. **Web, Carla (soporte):** en la mesa asigna el envío a José.
3. **Celular, José (repartidor):** acepta, toma la foto de recogida y arranca el simulador.
4. **Otro celular o pestaña, quien recibe:** abre el enlace `/r/{token}`. La gota se mueve por Ciudad de Panamá, el avatar cambia a «está llegando».
5. **José entrega:** escribe el PIN (prueba uno malo primero para mostrar el mensaje) y toma la foto. El avatar celebra en jade: «Entregado».
6. **Web, Ana:** el panel ya suma el envío al gasto del mes.

Plan B: video grabado de la demo (issue #63).
