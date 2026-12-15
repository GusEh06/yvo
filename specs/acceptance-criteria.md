# Criterios de aceptación

Historias del prototipo. Cada criterio se puede probar contra [api.md](api.md) y los mocks de [docs/mocks/](../docs/mocks/README.md). Los números salen de [business-rules.md](business-rules.md).

## HU-01 Registro

**AC-01.** Dado un correo nuevo, cuando María se registra como `persona`, entonces recibe tokens y `GET /api/v1/auth/yo` dice `rol` `persona`.

**AC-02.** Dado un correo nuevo, cuando Ana registra un `negocio` con la sucursal Obarrio, entonces existen el negocio, la sucursal principal y un usuario `negocio` que ve esa sucursal.

**AC-03.** Dado el formulario de registro, cuando el `tipo` es `soporte` o `admin`, entonces la respuesta es `422`.

**AC-04.** Dado José registrándose como repartidor, cuando entra, entonces su `estado` es `pendiente` y `GET /api/v1/repartidor/ofertas` responde `403` `CUENTA_PENDIENTE`.

## HU-02 Sucursales

**AC-05.** Dado Ana como dueña, cuando crea la sucursal San Francisco, entonces ella la ve en el listado y el gasto de esa sucursal empieza en `0.00`.

**AC-06.** Dado Luis, usuario `sucursal` solo de Obarrio, cuando pide los envíos del negocio, entonces no aparecen los de San Francisco.

**AC-07.** Dado Luis, cuando intenta crear un envío con la sucursal San Francisco, entonces la respuesta es `403`.

## HU-03 Cotización fija

**AC-08.** Dadas las puertas de Calle 50, Obarrio (`8966a50684bffff`) y Plaza de la Independencia (`8966a504c47ffff`), tamaño `mediano`, valor declarado `80.00` y seguro sí, con la tarifa versión 1, cuando se cotiza, entonces `km_recta` es `3.892`, `km_ruta` es `6.076`, `km_exceso` es `0.627`, `monto_recargo` es `0.2195`, `monto_seguro` es `1.20` y `monto_total` es `8.25`.

**AC-09.** Dado el mismo par, tamaño `sobre` y seguro no, cuando se cotiza, entonces `monto_total` es `4.75`.

**AC-10.** Dadas San Francisco (`8966a5068d7ffff`) y Obarrio (`8966a50684bffff`), recta `1.509`, ruta `1.820`, tamaño `sobre` y sin seguro, cuando se cotiza, entonces el anillo es `3.50`, el exceso es `0.000` y el total es `3.50`.

**AC-11.** Dado el mismo par, el mismo tamaño, el mismo seguro y la misma versión, cuando se cotiza a otra hora del mismo día, entonces `monto_total` no cambia.

**AC-12.** Dada una cotización, cuando el cliente pide la ruta, entonces la respuesta no trae duración ni tráfico.

## HU-04 Fuera de cobertura

**AC-13.** Dado Obarrio y el Aeropuerto de Tocumen (`8966a5aaed3ffff`), con recta `17.445`, cuando se cotiza, entonces la respuesta es `422` `FUERA_DE_COBERTURA`, no hay `monto_total` y no se guarda el par de celdas.

**AC-14.** Dada una recta de `15.000` km, cuando se cotiza, entonces sí hay cobertura y el anillo es `8.00`. Una recta de `15.001` no tiene cobertura.

## HU-05 Tamaño, seguro y redondeo

**AC-15.** Dado un valor declarado de `10.00` y seguro sí, cuando se calcula la prima, entonces el seguro es `0.50` y no `0.15`.

**AC-16.** Dado un valor declarado de `1000.00` y seguro sí, cuando se calcula la prima, entonces el seguro es `15.00`.

**AC-17.** Dado `quiere_seguro` verdadero y valor declarado `0.00`, cuando se cotiza, entonces la respuesta es `422` `VALIDACION`.

**AC-18.** Dado un `monto_crudo` de `8.125`, cuando se redondea, entonces el total es `8.25`.

## HU-06 Crear y confirmar

**AC-19.** Dada una cotización vigente de Ana, cuando crea el envío con destinatario y contenido, entonces el estado es `cotizado` y `monto_total` es el de la cotización.

**AC-20.** Dado el negocio en facturación `mensual`, cuando Ana confirma, entonces el estado pasa a `confirmado`, el pago queda `no_aplica`, la respuesta trae `pin` de 4 dígitos y un `GET` posterior del envío ya no trae el PIN.

**AC-21.** Dado `PAYMENTS_PROVIDER=mock` y el envío de María, que paga por envío, cuando confirma, entonces el estado es `confirmado`, el pago queda `pagado` y no se llama a Stripe.

**AC-22.** Dado `PAYMENTS_PROVIDER=stripe` y el pago todavía no sucedió, cuando María confirma, entonces la respuesta es `402` `PAGO_REQUERIDO`, el estado sigue `cotizado` y `detalles.pago.monto` es `3.50`.

**AC-23.** Dada una cotización con más de 30 minutos, cuando se confirma, entonces la respuesta es `409` `COTIZACION_VENCIDA`.

**AC-24.** Dado un envío `confirmado`, cuando se intenta cambiar el destino, entonces la respuesta es `409`.

## HU-07 Asignación

**AC-25.** Dado un envío `confirmado` y José `disponible` como el más cercano, cuando soporte asigna en modo `automatico`, entonces el estado es `asignado` y la oferta es de José.

**AC-26.** Dado que no hay repartidores `disponible` con ubicación, cuando se asigna en automático, entonces la respuesta es `409` `SIN_REPARTIDOR` y el envío sigue `confirmado`.

**AC-27.** Dada una oferta, cuando José acepta, entonces el estado es `aceptado` y él queda `ocupado`.

**AC-28.** Dada una oferta sin respuesta por 180 segundos, cuando vence, entonces el envío vuelve a `confirmado`.

**AC-29.** Dado Ana, cuando llama a asignar, entonces la respuesta es `403`.

## HU-08 Recoger, ir y entregar

**AC-30.** Dado un envío `aceptado`, cuando José manda la foto de recogida, entonces el estado es `recogido` y hay `foto_recogida_url`.

**AC-31.** Dado un envío `recogido`, cuando llega la primera ubicación, entonces el estado pasa a `en_camino` y el canal del enlace recibe `envio.ubicacion`.

**AC-32.** Dado un envío `en_camino`, cuando Ricardo entrega con el PIN `4821` y una foto, entonces el estado es `entregado`.

**AC-33.** Dado un PIN distinto, cuando intenta entregar, entonces la respuesta es `422` `PIN_INVALIDO` y el estado no cambia.

**AC-34.** Dado el quinto PIN mal, cuando intenta otra vez, entonces la respuesta es `423` `PIN_BLOQUEADO` hasta que soporte regenera el PIN.

**AC-35.** Dado un envío ya `entregado`, cuando se intenta cancelar, entonces la respuesta es `409` `TRANSICION_INVALIDA`.

## HU-09 Línea de tiempo y enlace

**AC-36.** Dado `YVO-4K7M`, cuando se pide la línea de tiempo autenticada, entonces aparecen, en orden, cotizado, confirmado, asignado, aceptado, recogido y en camino.

**AC-37.** Dado el token `trk_K7mQ2pL9xW4nR8sT1aB3cD`, cuando se abre `GET /api/v1/rastreo/{token}` sin sesión, entonces se ve el estado, la ubicación y el barrio de destino, y no se ve el monto, el contenido ni el PIN.

**AC-38.** Dado un token que no existe, cuando se abre el rastreo, entonces la respuesta es `404`.

**AC-39.** Dado el enlace `http://localhost:5173/r/{token}`, cuando se comparte, entonces es una URL https o http que la app puede abrir con `yvo://rastreo/{token}` si está instalada.

## HU-10 Tiempo real

**AC-40.** Dado un socket con el token de rastreo, cuando se suscribe a `envio.{id}`, entonces recibe `suscripcion.rechazada`.

**AC-41.** Dado el mismo socket, cuando José guarda una ubicación nueva, entonces el canal `rastreo.{token}` recibe `envio.ubicacion` con el mismo `lat` y `lng`.

**AC-42.** Dado un cliente que manda dos ubicaciones a menos de 4 segundos, cuando llega la segunda, entonces `guardada` es false y no sale evento.

## HU-11 Ayuda

**AC-43.** Dado `YVO-4K7M`, cuando Ana pide ayuda con categoría `donde_esta`, entonces nace un ticket `abierto` y el canal `soporte` recibe `ticket.creado`.

**AC-44.** Dado ese ticket todavía `abierto`, cuando Ana pide ayuda otra vez, entonces la respuesta es `200` con el mismo ticket y no se crea otro.

**AC-45.** Dado el enlace público sin sesión, cuando no hay forma de abrir ticket en esa ruta, entonces `GET /api/v1/rastreo/{token}` no acepta un mensaje de ayuda.

**AC-46.** Dado Carla en soporte, cuando marca el ticket `resuelto`, entonces Ana lo ve en `resuelto`.

## HU-12 Gasto del negocio

**AC-47.** Dado diciembre 2026 con `YVO-4K7M` confirmado en `8.25` y `YVO-8H2C` entregado en `4.75`, cuando Ana pide el resumen del mes, entonces el total es `13.00` y San Francisco está en `0.00`.

**AC-48.** Dado el envío cotizado de María, cuando se arma el resumen de Ferretería El Puente, entonces esos `3.50` no entran.

## HU-13 Factura y pago de prueba

**AC-49.** Dado diciembre 2026 y `EMAIL_PROVIDER=log`, cuando Ana genera la factura, entonces el total es `13.00`, el correo queda `omitido`, el texto aparece en el log y el envío mensual sigue confirmado.

**AC-50.** Dado `PAYMENTS_PROVIDER=stripe`, cuando llega `payment_intent.succeeded` con firma válida a `POST /api/v1/webhooks/stripe`, entonces el pago pasa a `pagado`.

**AC-51.** Dado `PAYMENTS_PROVIDER=mock`, cuando alguien llama a `POST /api/v1/webhooks/stripe`, entonces la respuesta es `404`.

## HU-14 Simulador

**AC-52.** Dado un envío `confirmado` y el repartidor simulado, cuando admin inicia el simulador con `hasta` `en_camino`, entonces el servidor publica ubicaciones de la polilínea de Obarrio a Casco Antiguo y el envío termina `en_camino`, no `entregado`.

**AC-53.** Dada la polilínea de demo, cuando se mide, entonces `km_ruta` es `6.076`.

## HU-15 Permisos

**AC-54.** Dado un id de envío de Ana, cuando María lo pide, entonces la respuesta es `404`.

**AC-55.** Dado José, cuando intenta `POST /api/v1/admin/tarifas`, entonces la respuesta es `403`.

**AC-56.** Dado un admin, cuando publica una tarifa versión 2, entonces los envíos ya confirmados siguen con su `monto_total` y las cotizaciones nuevas usan la versión 2.

## HU-16 Salud

**AC-57.** Dado PostgreSQL respondiendo el ping, cuando se llama `GET /api/v1/health` sin token, entonces el HTTP es `200` y el cuerpo es exactamente `{"status":"ok","service":"yvo-api","database":"up"}`.

**AC-58.** Dado el ping fallido, el host vacío o un ping de más de 2 segundos, cuando se llama `GET /api/v1/health`, entonces el HTTP es `503` y el cuerpo es exactamente `{"status":"degraded","service":"yvo-api","database":"down"}`.

**AC-59.** Dado el cuerpo de salud, cuando se compara con el resto de la API, entonces no trae la clave `datos` ni la clave `error`.

## HU-17 Mapa sin clave

**AC-60.** Dado `MAPS_PROVIDER=mock`, cuando se geocodifica «Calle 50, Obarrio, Ciudad de Panamá», entonces responde la dirección de demo con su `h3`.

**AC-61.** Dado `MAPS_PROVIDER=mock`, cuando `GET /api/v1/config/publica` responde, entonces `mapa.proveedor` es `mock`, `usa_datos_ejemplo` es true y `map_id` es null.

**AC-62.** Dado `MAPS_PROVIDER=mock`, factor `1.3` y un par que no es la polilínea de Obarrio a Casco, cuando se cotiza, entonces `km_exceso` es `0.000`.

**AC-63.** Dado `VITE_USE_MOCKS=true`, cuando arranca la web, entonces usa `docs/mocks/` y no llama a la API. Dado `EXPO_PUBLIC_USE_MOCKS=true`, el móvil hace lo mismo.
