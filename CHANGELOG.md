# Changelog

Todos los cambios notables de este proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).
El prototipo todavía no tiene releases: lo nuevo vive en Unreleased.

## [Unreleased]

### Changed

- Web: el backoffice (negocio, nuevo envío y detalle de envío) pasa a un estilo corporativo: títulos sobrios en Figtree, texto operativo llano, tabla compacta de envíos (código, origen → destino, estado, repartidor, monto, fecha), fondo blanco y sin animaciones decorativas. La página pública de seguimiento y la landing no cambian (#122).

### Fixed
- CI: las imágenes oficiales (postgres, golang, alpine, node, nginx) se bajan del espejo público de Amazon ECR (`public.ecr.aws/docker/library/...`) en vez de Docker Hub, que cortaba el e2e con 429. Cierra #128.
- La ruta del mapa llegaba gruesa: Routes se pedía sin `polylineQuality` y devolvía la polilínea OVERVIEW (unos 112 puntos donde HIGH_QUALITY da 326), que se dibujaba como pocos tramos rectos cortando manzanas. Ahora se pide `HIGH_QUALITY`, `pares_celda.ruta_hq` marca las rutas de calle completas y, con proveedor real, un par recto, grueso o con la ruta dibujada a mano de la demo se vuelve a medir una vez (el precio no cambia). Cierra #118.

### Changed
- Mapa móvil con la marca: estilo y Map ID, ruta recorrida sólida y pendiente punteada, origen y casa, avatar D animado (en camino, llegando, entregado), cámara que sigue y ETA. Refs #59.

- Web: mapa de marca para el seguimiento (#59). La demo en Docker ya pasa `VITE_GOOGLE_MAPS_API_KEY` y `VITE_GOOGLE_MAPS_MAP_ID` como build args (`web/.env` no entra a la imagen y por eso salía OpenStreetMap); `scripts/demo.ps1` las lee de `web/.env.local` o `web/.env` sin imprimirlas. La ruta es la polilínea de Routes (`ruta` o `ruta.polyline`), nunca una recta: lo recorrido va sólido en magenta y lo que falta punteado, con el origen naranja y la casita del destino. El repartidor es el avatar de Yvo animado (parpadeo, rebote, anillo), gira con `heading`, se mueve con interpolación, la cámara lo sigue y pasa a jade al entregar; respeta `prefers-reduced-motion`. El ETA sale de `eta_segundos` y no se muestra si no viene. Estilo de mapa en `docs/maps/estilo-marca.json` (y la variante oscura) para asociar al Map ID; mientras tanto, un tinte lo aproxima.
- Móvil: Google Maps real en el flujo del repartidor (aceptar, ruta, entrega con PIN) y en el seguimiento, con `react-native-maps` (`PROVIDER_GOOGLE`), la clave por plataforma y el Map ID desde `app.config`. La ruta sale de `GET /rastreo/{token}` (Routes con `MAPS_PROVIDER=google`) y va en magenta `#E8317F`, con el tramo recorrido más tenue (DESIGN §7). Sin clave, en Expo Go o con mocks sigue el mapa de respaldo. Refs #59.
- Web: el mapa de Google con Map ID (#59) ahora recorta el encuadre a la ruta, quita los controles de tipo de mapa, Street View y pantalla completa, respeta `interactive` y tiñe la ruta de magenta, con el tramo recorrido más tenue, igual que en el mapa abierto. Si la llave de Google no sirve (por ejemplo, un dominio sin permiso), la web cae al mapa de OpenStreetMap en vez de quedarse en blanco.
- Google real verificado en local (#53): Geocoding, Routes, cotizar y el flujo completo con `MAPS_PROVIDER=google`. Se corrigen tres cosas en `backend/app/services/tariff/`: Routes pide `DRIVE` y `GEO_JSON_LINESTRING` (con `TWO_WHEELER` Google no devuelve ruta en Panamá y toda ruta nueva daba `503`), una consulta que Google resuelve solo como país, provincia, distrito o ciudad es `422` «No encontramos esa dirección en Panamá.» y se quita el Plus Code del principio de la dirección. Pruebas con respuestas grabadas y recortadas; CI y e2e siguen en mock. Resultado en `docs/api-keys-setup.md`, sección 1.5.
- Prueba e2e del flujo completo (#62): `tests/e2e/flujo-completo.mjs` (Node, sin dependencias) recorre cotizar, confirmar, asignar, simulador, rastreo público por HTTP y WebSocket, y entrega con PIN contra la demo en mock. `scripts/e2e.sh` / `scripts/e2e.ps1` la corren en un stack aparte, `docker-compose.yml` acepta `DEMO_API_PORT` y `DEMO_WEB_PORT`, y hay un job `e2e` en CI. Documentado en `docs/ci.md`.
- Demo con un comando (#60): `scripts/demo.ps1` y `scripts/demo.sh` levantan con Docker Compose Postgres, la API (migra y siembra) y la web, con Maps, pagos y correo en mock. Opciones para usar los mocks en la web y apagar o reiniciar la base, y un `-Movil` opcional (sin verificar) que intenta abrir Expo; la demo normal no levanta la app móvil. Tarda unos 10 minutos o más en frío y unos 6 con caché.
- Móvil: la entrega queda apagada al reabrir un envío con el PIN bloqueado (`pin_bloqueado` del GET) y el aviso dice «Te queda 1 intento» en singular (notas de AsisQA del #51).
- Móvil: en los mocks, `YVO-4K7M` (PIN `4821`) lo lleva Ricardo Vega y José Mendoza queda libre, como en #76. El rol repartidor de la demo entra como Ricardo y las pruebas cubren a los dos.
- Móvil: la app funciona contra el API real (#58) con `EXPO_PUBLIC_USE_MOCKS=false`: login y registro con token en el almacén seguro y renovación automática, errores del sobre `{ error }`, reintentos con espera creciente, WebSocket `/api/v1/ws` con reconexión, confirmar envío con PIN, botón del simulador del servidor y el enlace `yvo://rastreo/{token}`. La sesión del repartidor vuelve a mostrar la placa (Ricardo `M246801`, José `M123456`).
- El desarrollo sigue en local con la suite de Orca de Gus: sin agentes en la nube. `AGENTS.md` reescrito con cómo tomar una issue, correr el stack y las reglas.
- Issues abiertas actualizadas (contexto, alcance, criterios, archivos y dependencias) y con la etiqueta `owner:gus-orca` en lugar de `agente:*`. Nuevas issues #52 a #63 y la épica #64 con el camino crítico.

### Added

- Pagos con Stripe en modo de prueba (#20), detrás de `PAYMENTS_PROVIDER=stripe`: confirmar sin pagar responde `402` `PAGO_REQUERIDO` con el pago y su `client_secret` (PaymentIntent en PAB), `POST /api/v1/pagos/intencion`, `GET /api/v1/pagos/{pago_id}` y `POST /api/v1/webhooks/stripe` con verificación de firma (`STRIPE_WEBHOOK_SECRET`; sin él, `503` y un aviso en el log). `payment_intent.succeeded` pasa el pago a `pagado` y emite `pago.actualizado`. Con `mock` (por defecto) el flujo de la demo no cambia; CI y e2e siguen en mock.
- Documentación final (#26): diagrama de arquitectura final en `docs/architecture/arquitectura-yvo-final.png` y `.drawio`, `ARCHITECTURE.md` con el mapa real de `backend/`, `web/` y `mobile/`, README de la raíz con el estado, las variables de entorno, la demo, las pruebas y la tabla de entregables, y `backend/README.md` con las rutas de asignación, repartidor, rastreo, tickets y demo.
- Backend en `main`: envíos (#9, PR #66), asignación y flujo del repartidor con foto y PIN (#10 y #11, PR #67), WebSocket `/api/v1/ws` y rastreo público por token (#12, PR #69), simulador de ruta y rutas `/demo` (#52, PR #72) y tickets de ayuda con bandeja de soporte (#19, PR #81).
- Web en `main`: iniciar sesión, registro y sesión por rol (#56, PR #89), conectada a la API real (#57, PR #75), panel del negocio (#22, PR #49) y su rediseño (#61, PR #90), tickets y bandeja de soporte (#23, PR #70), pulido de UI (#24, PR #73), errores del registro por campo (PR #92) y el área de admin para aprobar repartidores y crear soporte (PR #93).
- `PRODUCT.md`: outcome, roles, flujos, tarifa, alcance, orden de recortes y guion de la demo.
- `DESIGN.md`: marca y reglas de UI (paleta, tipografía, logo D, avatar, componentes, mapas y lo que no se hace).
- `ARCHITECTURE.md`: mapa del código de `backend/`, `web/` y `mobile/`.
- `WORKFLOW.md`: ramas, commits con trailer, PRs, CI, tests y changelog.
- Ya en `main` desde F0: CI (#31), scaffold y auth del backend (#28, #41), motor de tarifa H3 (#42), web: scaffold, crear envío, seguimiento y mesa de soporte (#43, #44, #45, #47), móvil: scaffold, repartidor con simulador, cotizar y pulido (#46, #48, #50, #51).

- Specs de la fase F0: outcome, arquitectura, reglas de negocio, contrato con prefijo explícito `/api/v1` (REST y `GET /api/v1/ws`), criterios de aceptación, modelo de datos y AI Development Log.
- `GET /api/v1/health` queda en el contrato con el cuerpo plano del PR #28: `200` si Postgres responde y `503` si no.
- Interruptores de datos simulados alineados con el PR #30: `MAPS_PROVIDER`, `PAYMENTS_PROVIDER`, `EMAIL_PROVIDER`, `VITE_USE_MOCKS` y `EXPO_PUBLIC_USE_MOCKS`. La guía de claves es `docs/api-keys-setup.md`.
- Mocks JSON en `docs/mocks/` para que web y móvil construyan sin la API, incluido el recorrido de Ciudad de Panamá.
- Datos de demo (#55): `make seed` es repetible y deja `YVO-4K7M` en camino con Ricardo Vega, a José (el repartidor simulado) disponible para el simulador de ruta, un envío confirmado `YVO-7R3D` para probarlo y envíos cotizado y cancelado del mes. Los mocks y `specs/api.md` nombran a Ricardo en `YVO-4K7M`.
- Backend (#77): `POST /api/v1/geo/geocodificar` (detrás de `MAPS_PROVIDER`: `mock` resuelve las cuatro direcciones de la demo y `google` usa Geocoding), `GET /api/v1/negocios/mio` y `GET /api/v1/negocios/mio/resumen?mes=AAAA-MM`, que con la demo da B/. 13.00 y 2 envíos. La web (#75) ya los consumía según `specs/api.md`.
- Pruebas del backend (#17): la matriz de permisos de `business-rules.md` contra los seis roles de la demo (ver, crear, confirmar, cancelar, asignar y regenerar el PIN), más los criterios AC-20, AC-24, AC-55 y AC-56 que ninguna prueba cubría. `make test-cover` imprime la cobertura y el README explica cómo correr las pruebas y qué suite cubre cada historia.
- Diagrama de arquitectura original en `docs/architecture/`.
- `AGENTS.md`, un skill por rol y plantillas de issue y de PR.
- Identidad de marca en `branding/` (logo, avatar, tokens y guía).
