# Reglas de negocio

Fuente de verdad de la tarifa, los estados del envío, los roles, el PIN, los tickets y las sucursales. Los nombres de JSON están en [api.md](api.md). Las tablas están en [data-model.md](data-model.md). Si un número de este archivo no coincide con un ejemplo del contrato, manda este archivo y hay que corregir el otro en el mismo PR.

Los montos son de ejemplo. Viven en la configuración de la versión de tarifa, no en el código.

## Moneda y redondeo

La moneda es el balboa, código `PAB`. En pantalla se escribe `B/.`. En JSON los montos van en string con punto decimal, sin separador de miles.

El total cobrado es un múltiplo de `0.25`. El redondeo es half-up: el empate sube. `8.125` (que son 32.5 cuartos) queda en `8.25`.

```
pasos = redondear(monto_crudo / 0.25, 0 decimales, half-up)
monto_total = pasos * 0.25
```

## Tarifa vigente de ejemplo (versión 1)

Solo entra la distancia. Nunca la hora, el tráfico ni la temporada. El vehículo de referencia es la moto.

Celdas H3, resolución 9. La línea recta se mide entre los centros de las celdas del origen y del destino, no entre las puertas. La ruta también se guarda por par de celdas: la primera vez se calcula (Google Routes sin tráfico, o la polilínea de demo si no hay clave) y las cotizaciones siguientes de esa versión reutilizan la fila. Por eso el mismo par, el mismo tamaño y el mismo seguro no cambian de precio.

Si la línea recta, ya redondeada a 3 decimales, es mayor que 15 km, no hay cobertura. No se llama a la ruta y no se guarda el par.

### Configuración que afecta el precio

Cambiar cualquiera de estas claves crea una versión nueva. Los envíos ya confirmados no se recalculan.

```json
{
  "resolucion_h3": 9,
  "km_max": "15.000",
  "km_recta_piso": "0.400",
  "factor_desvio": "1.4",
  "recargo_por_km": "0.35",
  "redondeo": "0.25",
  "anillos": [
    {"desde_km": "0.000", "hasta_km": "3.000", "monto": "3.50", "desde_inclusivo": true},
    {"desde_km": "3.000", "hasta_km": "6.000", "monto": "4.50", "desde_inclusivo": false},
    {"desde_km": "6.000", "hasta_km": "10.000", "monto": "6.00", "desde_inclusivo": false},
    {"desde_km": "10.000", "hasta_km": "15.000", "monto": "8.00", "desde_inclusivo": false}
  ],
  "tamanos": {
    "sobre": "1.00",
    "pequeno": "1.20",
    "mediano": "1.50",
    "grande": "2.00"
  },
  "seguro": {
    "nombre": "Protección Yvo (demo)",
    "tasa": "0.015",
    "minimo": "0.50",
    "maximo": "15.00",
    "valor_declarado_max": "1000.00"
  }
}
```

`km_recta_piso` solo evita un caso absurdo: si las dos puertas caen en la misma celda, la recta entre centros es 0 y, sin piso, todo el kilómetro de ruta se cobraría como desvío. Si `km_recta` es menor que `0.400`, el umbral de desvío usa `0.400` en lugar de la recta. El anillo sigue usando la recta real (0 km entra en el anillo de B/. 3.50).

Estos otros valores no son tarifa. Cambiarlos no abre versión nueva:

| Clave | Ejemplo | Uso |
| --- | --- | --- |
| `vigencia_minutos` | 30 | Una cotización sin usar vence a los 30 minutos |
| `oferta_segundos` | 180 | Una oferta al repartidor vence y el envío vuelve a `confirmado` |
| `pin_digitos` | 4 | PIN de entrega |
| `pin_intentos_max` | 5 | Intentos antes de bloquear |
| `km_cerca` | 0.400 | Por debajo de esta distancia al destino, la fase del mapa es `cerca` |

### Anillos

Sobre `km_recta` redondeado a 3 decimales:

| Distancia | Monto del anillo |
| --- | --- |
| 0.000 a 3.000, ambos inclusive | 3.50 |
| más de 3.000 y hasta 6.000 | 4.50 |
| más de 6.000 y hasta 10.000 | 6.00 |
| más de 10.000 y hasta 15.000 | 8.00 |
| más de 15.000 | fuera de cobertura |

### Tamaños

El tamaño es una elección de quien envía, no un peso cobrado por kilo. El texto le ayuda a escoger. El precio solo usa el multiplicador.

| Valor | Etiqueta | Multiplicador | Para qué sirve |
| --- | --- | --- | --- |
| `sobre` | Sobre | 1.00 | Documentos, cabe plano en la mochila |
| `pequeno` | Pequeño | 1.20 | Caja chica, hasta unos 2 kg |
| `mediano` | Mediano | 1.50 | Hasta unos 8 kg |
| `grande` | Grande | 2.00 | Hasta unos 20 kg, una moto todavía lo carga |

### Seguro ficticio

`Protección Yvo (demo)` no es una póliza ni una aseguradora. Si `quiere_seguro` es falso, el monto es `0.00` y el valor declarado puede ser `0.00`. Si es verdadero, el valor declarado tiene que ser mayor que 0 y como máximo `1000.00`.

```
prima = redondear(valor_declarado * 0.015, 2 decimales, half-up)
monto_seguro = min(15.00, max(0.50, prima))
```

### Orden del cálculo

Las distancias se redondean a 3 decimales half-up antes de seguir. `q3` es ese redondeo. `q4` es half-up a 4 decimales. `q2` es half-up a 2 decimales.

```
km_recta = q3(haversine entre centros de celda)
si km_recta > 15.000: error FUERA_DE_COBERTURA
anillo = banda(km_recta)
base_umbral = km_recta si km_recta >= 0.400 sino 0.400
km_umbral = q3(1.4 * base_umbral)
km_exceso = q3(max(0, km_ruta - km_umbral))
monto_recargo = q4(0.35 * km_exceso)
monto_tamano = q4((anillo + monto_recargo) * multiplicador)
monto_seguro = 0.00, o la prima ya limitada
monto_crudo = q4(monto_tamano + monto_seguro)
monto_total = redondear al cuarto de balboa
```

`monto_tamano` es el anillo más el recargo, ya multiplicados. No es el multiplicador. Cada campo del desglose es el que entra en el paso siguiente, para poder rehacer la cuenta desde el JSON.

### Ejemplo normativo: Obarrio a Casco Antiguo

Puerta de origen: Calle 50, Obarrio, `8.982400, -79.519600`, celda `8966a50684bffff`, centro `8.981886, -79.518407`.

Puerta de destino: Plaza de la Independencia, Casco Antiguo, `8.952100, -79.534700`, celda `8966a504c47ffff`, centro `8.951542, -79.536060`.

La polilínea de demo baja por El Cangrejo y Bella Vista. Mide 6.076 km. Está en [docs/mocks/ruta-simulador-panama.json](../docs/mocks/ruta-simulador-panama.json).

| Paso | Valor |
| --- | --- |
| `km_recta` | 3.892 |
| anillo (más de 3 y hasta 6) | 4.50 |
| `km_umbral` = q3(1.4 × 3.892) | 5.449 |
| `km_ruta` | 6.076 |
| `km_exceso` | 0.627 |
| `monto_recargo` = q4(0.35 × 0.627) | 0.2195 |
| tamaño `mediano` × 1.50 | `monto_tamano` 7.0793 |
| seguro sobre 80.00 × 0.015 | 1.20 |
| `monto_crudo` | 8.2793 |
| **`monto_total`** | **8.25** |

El mismo par, tamaño `sobre`, sin seguro: `monto_tamano` 4.7195, total **4.75**.

Viaje corto de ejemplo, San Francisco (`8966a5068d7ffff`) a Obarrio (`8966a50684bffff`): recta 1.509 km, ruta 1.820 km, umbral 2.113, exceso 0, anillo 3.50, sobre × 1.00, sin seguro, total **3.50**.

Fuera de cobertura: Obarrio hacia el Aeropuerto de Tocumen, celda `8966a5aaed3ffff`, recta 17.445 km. Error `FUERA_DE_COBERTURA`. No hay total.

## Roles

Un usuario tiene un solo rol.

| Rol | Quién es |
| --- | --- |
| `persona` | Manda paquetes propios. No tiene negocio. |
| `negocio` | Dueño. Ve todas las sucursales y el gasto del negocio. |
| `sucursal` | Opera una o varias sucursales de un solo negocio. |
| `repartidor` | Entrega en la app. Puede ser simulado. |
| `soporte` | Atiende casos y asigna repartidores en la web. |
| `admin` | Ve y corrige toda la operación. Crea soporte y aprueba repartidores. |

`persona` y `negocio` se registran solos. El registro de `negocio` crea el negocio y la primera sucursal en el mismo paso. `repartidor` se registra y queda `pendiente` hasta que admin lo activa. `soporte` y `admin` no se autoregistran.

### Qué puede hacer cada uno

Un envío ajeno, para quien no es participante, se responde como `404`. No se usa `403`, para no confirmar que el id existe. Soporte y admin sí ven todos.

| Acción | persona | negocio | sucursal | repartidor | soporte | admin |
| --- | --- | --- | --- | --- | --- | --- |
| Ver envíos | los propios | todo el negocio | sus sucursales | los suyos | todos | todos |
| Crear y cotizar | sí | sí | sí, en su sucursal | no | sí | sí |
| Confirmar | el suyo | el del negocio | el de su sucursal | no | no | sí |
| Cancelar antes de que alguien acepte | el suyo | el del negocio | el de su sucursal | no | sí | sí |
| Cancelar en `aceptado`, todavía sin foto | no | no | no | no | sí | sí |
| Cancelar después de recogido | no | no | no | no | no | sí, desde `incidencia` |
| Asignar repartidor | no | no | no | no | sí | sí |
| Aceptar o rechazar la oferta | no | no | no | la suya | no | no |
| Foto, GPS y PIN | no | no | no | el asignado | no | no |
| Regenerar PIN | no | no | no | no | sí | sí |
| Tickets | los de sus envíos | los del negocio | los de su sucursal | los de sus envíos | todos | todos |
| Mover un ticket | no | no | no | no | sí | sí |
| Resumen mensual | no | todo el negocio | solo su sucursal | no | sí | sí |
| Facturas | no | las del negocio | no | no | lectura | sí |
| Cambiar la tarifa | no | no | no | no | lectura | nueva versión |
| Aprobar repartidor y simulador | no | no | no | no | no | sí |

La sucursal solo crea envíos con un `sucursal_id` que sea suyo. El dueño puede elegir cualquiera de las suyas. La persona no manda sucursal.

## Sucursales

Un negocio tiene al menos una sucursal. Una de ellas es la principal. El dueño ve el gasto y los envíos de todas. Un usuario `sucursal` ve solo las sucursales a las que está unido, y todas tienen que ser del mismo negocio.

El envío de un negocio guarda `negocio_id` y `sucursal_id`. El de una persona deja los dos vacíos.

El gasto del mes suma `monto_total` de los envíos con `confirmado_en` dentro del mes y estado distinto de `cancelado`. Un envío solo cotizado no entra. Uno que va en camino sí entra, porque el precio ya quedó cerrado. El panel no estima tráfico: muestra esa suma.

## Estados del envío

| Estado | Qué significa |
| --- | --- |
| `borrador` | Hay datos guardados y todavía no hay cotización vigente |
| `cotizado` | Hay una cotización fija asociada. Todavía no está confirmado |
| `confirmado` | Se aceptó el precio. Falta repartidor |
| `asignado` | Hay una oferta abierta para un repartidor |
| `aceptado` | El repartidor aceptó y va a la puerta de origen |
| `recogido` | Ya hay foto de recogida. El paquete va con él |
| `en_camino` | Va hacia el destino, compartiendo GPS |
| `entregado` | PIN correcto y foto de entrega |
| `cancelado` | Se canceló. Es un estado final |
| `incidencia` | Hay un problema después de la recogida. El precio no cambia |

`fase_mapa` y `estado_texto` no se guardan. Se arman al leer.

| Situación | `fase_mapa` | Texto |
| --- | --- | --- |
| `borrador` | `reposo` | Este envío todavía es un borrador. |
| `cotizado` | `reposo` | La tarifa quedó en B/. {monto_total}. |
| `confirmado`, `asignado` | `buscando` | Estamos buscando un repartidor. / Le ofrecimos el envío a {nombre}. |
| `aceptado` | `va_al_origen` | {nombre} va hacia el punto de recogida. |
| `recogido` | `recogido` | {nombre} ya recogió el paquete. |
| `en_camino` y a más de 0.400 km | `en_camino` | {nombre} va en camino a {barrio}. |
| `en_camino` y a 0.400 km o menos | `cerca` | {nombre} está llegando. |
| `incidencia` | `retraso` | Hay un problema con este envío. |
| `entregado` | `entregado` | Entregado. |
| `cancelado` | `reposo` | Este envío se canceló. |

`{nombre}` es el primer nombre del repartidor. Si faltara, el texto dice «El repartidor». `{barrio}` es el barrio del destino.

### Transiciones válidas

Cualquier otro salto responde `409` `TRANSICION_INVALIDA`.

| Desde | Hacia | Quién | Condición |
| --- | --- | --- | --- |
| `borrador` | `cotizado` | creador | Asocia una cotización vigente del mismo par de puertas |
| `borrador` | `cancelado` | creador, negocio, sucursal del envío, soporte, admin | |
| `cotizado` | `cotizado` | creador | Reemplaza la cotización. Sigue cotizado |
| `cotizado` | `confirmado` | creador, admin | Cotización vigente. Pago listo, o el negocio factura al mes |
| `cotizado` | `cancelado` | igual que desde borrador | |
| `confirmado` | `asignado` | soporte, admin o el sistema | Hay una oferta |
| `confirmado` | `cancelado` | creador, negocio, sucursal, soporte, admin | Nadie ha aceptado |
| `asignado` | `aceptado` | el repartidor de la oferta | |
| `asignado` | `confirmado` | el repartidor, el sistema o soporte/admin | Rechazo, vencimiento a los 180 s, o se retira la oferta |
| `asignado` | `cancelado` | creador, negocio, sucursal, soporte, admin | |
| `aceptado` | `recogido` | el repartidor | Con foto |
| `aceptado` | `confirmado` | soporte, admin | Antes de la foto, con motivo. Se suelta al repartidor |
| `aceptado` | `cancelado` | soporte, admin | Antes de la foto |
| `recogido` | `en_camino` | el repartidor | Explícito, o con la primera ubicación |
| `recogido` | `incidencia` | repartidor, soporte, admin | |
| `en_camino` | `entregado` | el repartidor | PIN válido y foto |
| `en_camino` | `incidencia` | repartidor, soporte, admin | |
| `incidencia` | `en_camino` | soporte, admin | Sigue el mismo repartidor. No hay reasignación después de recoger |
| `incidencia` | `cancelado` | admin | El paquete ya se había recogido |

`entregado` y `cancelado` no salen a ningún otro estado.

Después de `confirmado` no se cambia origen, destino, tamaño, valor declarado ni seguro. Eso cambiaría el precio. El contenido y las notas se pueden editar hasta antes de `recogido`.

## Asignación

Manual: soporte o admin elige un repartidor `disponible`.

Automática: entre los `disponible` que tienen ubicación, el de menor distancia en línea recta a la puerta de origen. Empate: gana el `usuario_id` menor en orden lexicográfico. Si no hay nadie, el envío sigue `confirmado` y el error es `SIN_REPARTIDOR`.

Al ofrecer, el repartidor sigue `disponible`. Pasa a `ocupado` cuando acepta. Solo puede tener un envío activo (`aceptado`, `recogido`, `en_camino` o `incidencia`). La oferta vence a los 180 segundos.

Una oferta vencida deja la asignación en `expirada` con motivo `expirada` y devuelve el envío a `confirmado`. En la línea de tiempo se registra como un evento de tipo `rechazado` con `metadatos.motivo` igual a `expirada` y `actor_rol` igual a `sistema` (sin `actor_id`). No hay un tipo de evento `vencida`. Aceptar o rechazar una oferta vencida responde `409` `TRANSICION_INVALIDA`.

El repartidor puede mandar su posición al cambiar su disponibilidad. Esa es la última posición conocida que usa la asignación automática.

## PIN

Se genera al confirmar, con aleatorio criptográfico, 4 dígitos, de `0000` a `9999`, con ceros a la izquierda. Se guarda solo el hash (bcrypt, costo 10).

Se muestra una vez, en la respuesta de confirmar o de regenerar, a quien confirma. El prototipo no manda SMS. Quien envía se lo dice a quien recibe.

En la entrega se compara en tiempo constante. Al quinto intento fallido queda `pin_bloqueado` y solo soporte o admin pueden regenerarlo. Regenerar borra los intentos y el PIN anterior, y se puede desde `confirmado` hasta `en_camino`, incluida `incidencia`. Regenerar escribe un evento `pin_regenerado` no público, sin el PIN. El PIN no sale en el enlace público ni en la línea de tiempo pública.

## Tickets

El botón de ayuda abre un ticket del envío. Lo puede abrir quien participa (creador, negocio, sucursal, repartidor asignado; una oferta sin aceptar no cuenta). Soporte y admin no abren tickets: los atienden. El enlace anónimo no abre tickets.

Si ya hay un ticket `abierto` o `en_atencion` de ese envío, se devuelve ese. No se acumulan dos abiertos.

Categorías: `donde_esta`, `dano`, `pago`, `otro`.

Estados del ticket: `abierto` → `en_atencion` → `resuelto` → `cerrado`. Quien lo abrió lo reabre escribiendo en él desde `resuelto` o `cerrado`, y queda `abierto`; si el envío ya tiene otro ticket `abierto` o `en_atencion`, no se reabre (`CONFLICTO`). Soporte mueve el estado solo hacia adelante, y en un `cerrado` solo escribe quien lo abrió. Un agente de soporte solo se asigna un ticket a sí mismo. Abrir un ticket queda en la línea de tiempo del envío como `ticket_abierto`, un evento privado. Un ticket no cambia por sí solo el estado del envío. Si soporte decide que hay un problema en la calle, mueve el envío a `incidencia` con la transición de arriba.

## Pagos, seguro y facturas

La persona siempre paga por envío. Un negocio tiene `modo_facturacion`: `por_envio` o `mensual`. El de ejemplo, Ferretería El Puente, es `mensual`.

`PAYMENTS_PROVIDER` sale en `mock`. En ese modo no se llama a Stripe: confirmar un envío `por_envio` deja el pago en `pagado` y el envío en `confirmado`. Con `PAYMENTS_PROVIDER=stripe` (solo claves `pk_test_` y `sk_test_`, porque Stripe no opera comercios en Panamá), confirmar sin pago respondido deja el envío en `cotizado` y responde `402` `PAGO_REQUERIDO`. El webhook `payment_intent.succeeded` lo pasa a `pagado`.

`mensual`: confirmar no cobra en el momento. El pago queda `no_aplica`. El monto entra en la factura del mes de `confirmado_en`.

La factura la pide el dueño o admin para un periodo `AAAA-MM`. Es idempotente por negocio y periodo. `EMAIL_PROVIDER` sale en `log`: la factura se emite, el texto se escribe en el log y el correo queda `omitido`. Con `resend` se manda de verdad. Las claves y los interruptores están en [docs/api-keys-setup.md](../docs/api-keys-setup.md).

`MAPS_PROVIDER` sale en `mock`. Un par nuevo estima la ruta como la recta por `MAPS_MOCK_DETOUR_FACTOR` (`1.3`): no hay recargo de desvío. El par de la demo, Obarrio a Casco Antiguo, no usa ese factor: guarda la polilínea de 6.076 km. Con `google`, la distancia la da Routes API y se guarda igual, sin tráfico.

## Enlace público

Se crea al confirmar. El token es `trk_` más 22 caracteres url-safe. Quien tiene el enlace ve el mapa, el estado, el primer nombre del repartidor y la polilínea. No ve el precio, el contenido, el valor declarado, el PIN ni el teléfono de nadie.

URL canónica: `https://yvo.pa/r/{token}`. En local, el origen de la web. Esquema de la app: `yvo://rastreo/{token}`. WhatsApp comparte la URL https. Si la app está instalada, el enlace universal la abre. Si no, el navegador.

## Simulador

Hay un repartidor `es_simulado` para la demo. El recorrido lo ejecuta el servidor, para que la presentación no dependa de dejar el celular despierto. La app solo lo dispara y dibuja lo que llega por WebSocket.

El simulador puede aceptar, registrar una foto de recogida de ejemplo y emitir ubicaciones cada 2 segundos sobre la polilínea de Ciudad de Panamá. Se detiene en `en_camino`. No entrega solo: el PIN lo pone una persona.

## Qué no hace la tarifa

No consulta tráfico. No usa la duración del viaje. No sube el precio de noche ni en diciembre. No cubre más de 15 km en línea recta entre centros de celda con esta versión.
