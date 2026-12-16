# Modelo de datos

PostgreSQL 16. Los nombres de columna coinciden con las claves JSON de [api.md](api.md) cuando el valor es escalar. Las direcciones van en `jsonb` con el esquema `Direccion` del contrato. Las reglas de negocio están en [business-rules.md](business-rules.md).

Las tablas `jobs` y `failed_jobs` las crea Goravel en el scaffold del [PR #28](https://github.com/GusEh06/yvo/pull/28) (migración `20210101000001_create_jobs_table`). No son del dominio y este documento no las cambia.

**Estado frente a las migraciones** (`backend/database/migrations/`): todas las tablas de este documento existen, con estas columnas, salvo `facturas` y `lineas_factura`, que están **planeadas y sin migración** hasta que se haga la [issue #21](https://github.com/GusEh06/yvo/issues/21). Dos tablas que el contrato necesita y que el documento original no traía ya están migradas: `tokens_restablecimiento` e `idempotencia`.

Convenciones: clave primaria `uuid` (salvo eventos y ubicaciones, que usan `bigint` generado). Tiempos `timestamptz`. Borrado físico no se usa en usuarios, negocios ni envíos: se cambia `estado`. Las claves foráneas son `ON DELETE RESTRICT`. Estas columnas guardan un id de usuario, negocio o sucursal pero no tienen clave foránea: `tarifas.creada_por`, `cotizaciones.usuario_id`, `cotizaciones.negocio_id`, `cotizaciones.sucursal_id` e `idempotencia.usuario_id`. Los montos cobrados son `numeric(12,2)`. Los intermedios de la fórmula (`monto_recargo`, `monto_tamano`, `monto_crudo`) son `numeric(12,4)`. Los kilómetros son `numeric(8,3)`.

`fase_mapa` y `estado_texto` no tienen columna. Se calculan al leer.

## Diagrama

```mermaid
erDiagram
  usuarios ||--o| negocios : "dueno"
  negocios ||--|{ sucursales : tiene
  usuarios ||--o{ miembros_sucursal : opera
  sucursales ||--o{ miembros_sucursal : incluye
  usuarios ||--o| repartidores : perfil
  tarifas ||--o{ pares_celda : versiona
  tarifas ||--o{ cotizaciones : aplica
  pares_celda ||--o{ cotizaciones : base
  cotizaciones ||--o| envios : congela
  usuarios ||--o{ envios : crea
  negocios ||--o{ envios : contrata
  sucursales ||--o{ envios : origina
  usuarios ||--o{ envios : reparte
  envios ||--o{ eventos_envio : registra
  envios ||--o{ ubicaciones : rastrea
  envios ||--o{ asignaciones : ofrece
  envios ||--o{ tickets : abre
  tickets ||--|{ mensajes_ticket : contiene
  envios ||--o| pagos : cobra
  %% facturas y lineas_factura estan planeadas (issue #21): todavia no tienen migracion
  negocios ||--o{ facturas : recibe
  facturas ||--|{ lineas_factura : detalla
  envios ||--o{ lineas_factura : aparece
  usuarios ||--o{ sesiones_actualizacion : renueva
  usuarios ||--o{ tokens_restablecimiento : restablece
  envios ||--o| sesiones_simulador : anima
  usuarios ||--o{ mensajes_salientes : destino
```

`negocios.dueno_id` y `usuarios.negocio_id` se apuntan, y las dos claves foráneas son normales (no diferibles). El registro de un negocio lo resuelve el orden dentro de una transacción: se inserta el usuario con rol `persona` y sin `negocio_id`, se inserta el negocio con su `dueno_id`, y luego el usuario pasa a rol `negocio` con su `negocio_id` (`insertarNegocio` en `backend/app/services/auth/service.go`).

## usuarios

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| correo | citext | no | único, guardado en minúsculas |
| telefono | text | sí | único si no es nulo. E.164 |
| nombre | text | no | |
| apellido | text | no | |
| hash_contrasena | text | no | bcrypt |
| rol | text | no | `persona`, `negocio`, `sucursal`, `repartidor`, `soporte`, `admin` |
| estado | text | no | `activo`, `pendiente`, `suspendido` |
| negocio_id | uuid | sí | fk `negocios`. Obligatorio si el rol es `negocio` o `sucursal`. Nulo en los demás |
| creado_en | timestamptz | no | |
| actualizado_en | timestamptz | no | |

Índices: único `correo`. Único parcial `telefono` donde no es nulo. Índice `negocio_id`.

Check: el rol y la presencia de `negocio_id` se cumplen juntos, como dice la tabla.

## negocios

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| dueno_id | uuid | no | fk `usuarios`, único |
| nombre_comercial | text | no | |
| ruc | text | sí | dato de ejemplo, no se valida contra la DGI |
| modo_facturacion | text | no | `por_envio` o `mensual` |
| correo_facturacion | citext | no | |
| creado_en | timestamptz | no | |
| actualizado_en | timestamptz | no | |

## sucursales

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| negocio_id | uuid | no | fk |
| nombre | text | no | |
| direccion | text | no | |
| referencia | text | sí | |
| barrio | text | no | |
| lat | numeric(9,6) | no | |
| lng | numeric(9,6) | no | |
| h3 | char(15) | no | resolución 9, minúsculas |
| es_principal | boolean | no | |
| activa | boolean | no | |
| creado_en | timestamptz | no | |

Índices: `negocio_id`. Único parcial `(negocio_id)` donde `es_principal`.

## miembros_sucursal

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| usuario_id | uuid | no | fk `usuarios` |
| sucursal_id | uuid | no | fk |
| creado_en | timestamptz | no | |

Único `(usuario_id, sucursal_id)`. La sucursal tiene que ser del mismo `negocio_id` que el usuario. Eso lo garantiza la aplicación al insertar.

## repartidores

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| usuario_id | uuid | no | pk y fk `usuarios` |
| vehiculo | text | no | en el prototipo, `moto` |
| placa | text | sí | |
| estado_operativo | text | no | `pendiente`, `disponible`, `ocupado`, `fuera_de_turno` |
| es_simulado | boolean | no | default false |
| lat | numeric(9,6) | sí | última posición conocida |
| lng | numeric(9,6) | sí | |
| h3 | char(15) | sí | |
| ubicacion_en | timestamptz | sí | |
| aprobado_en | timestamptz | sí | |

## tarifas

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| version | integer | no | único, empieza en 1 |
| vigente_desde | timestamptz | no | |
| vigente_hasta | timestamptz | sí | nulo solo en la vigente |
| configuracion | jsonb | no | el JSON de precio de business-rules |
| creada_por | uuid | sí | sin clave foránea. Nulo en la versión 1 que siembra la migración |
| creada_en | timestamptz | no | |

Único parcial de una sola fila con `vigente_hasta` nulo.

## pares_celda

La base de distancia, sin tamaño ni seguro. Una fila por par y versión.

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| tarifa_id | uuid | no | fk |
| h3_origen | char(15) | no | |
| h3_destino | char(15) | no | |
| centro_origen_lat | numeric(9,6) | no | |
| centro_origen_lng | numeric(9,6) | no | |
| centro_destino_lat | numeric(9,6) | no | |
| centro_destino_lng | numeric(9,6) | no | |
| km_recta | numeric(8,3) | no | |
| monto_anillo | numeric(12,2) | no | |
| km_ruta | numeric(8,3) | no | |
| km_umbral | numeric(8,3) | no | |
| km_exceso | numeric(8,3) | no | |
| monto_recargo | numeric(12,4) | no | |
| ruta | jsonb | no | arreglo de `{lat, lng}` |
| duracion_s | integer | sí | Duración de la ruta en segundos, sin tráfico (Routes API `duration`; en `mock`, a 25 km/h). `null` en filas viejas: se estima con `km_ruta` |
| calculado_en | timestamptz | no | |

Único `(tarifa_id, h3_origen, h3_destino)`. No se inserta fila si el par está fuera de cobertura.

## cotizaciones

Solo se guardan las que entran en cobertura. Una cotización vencida o ya usada no se recalcula: se crea otra.

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| tarifa_id | uuid | no | fk |
| par_celda_id | uuid | no | fk |
| usuario_id | uuid | no | quien cotiza. Sin clave foránea |
| negocio_id | uuid | sí | sin clave foránea |
| sucursal_id | uuid | sí | sin clave foránea |
| estado | text | no | `vigente`, `usada`, `vencida` |
| origen | jsonb | no | `Direccion` |
| destino | jsonb | no | `Direccion` |
| tamano | text | no | `sobre`, `pequeno`, `mediano`, `grande` |
| multiplicador | numeric(6,2) | no | copia del que se aplicó |
| valor_declarado | numeric(12,2) | no | |
| quiere_seguro | boolean | no | |
| km_recta | numeric(8,3) | no | copia |
| km_ruta | numeric(8,3) | no | copia |
| km_umbral | numeric(8,3) | no | copia |
| km_exceso | numeric(8,3) | no | copia |
| monto_anillo | numeric(12,2) | no | |
| monto_recargo | numeric(12,4) | no | |
| monto_tamano | numeric(12,4) | no | |
| monto_seguro | numeric(12,2) | no | |
| monto_crudo | numeric(12,4) | no | |
| monto_total | numeric(12,2) | no | múltiplo de 0.25 |
| moneda | char(3) | no | `PAB` |
| vence_en | timestamptz | no | |
| creado_en | timestamptz | no | |

Índices: `(usuario_id, creado_en desc)`, `(estado, vence_en)`, y uno simple sobre `usuario_id` y otro sobre `estado`. Solo `tarifa_id` y `par_celda_id` tienen clave foránea.

## envios

El `monto_total` se copia de la cotización al crear el envío y no se vuelve a calcular.

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| codigo | text | no | único. `YVO-` y 4 caracteres de `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` |
| token_rastreo | text | sí | único. Nulo hasta confirmar. `trk_` + 22 caracteres |
| cotizacion_id | uuid | sí | único, fk. Nulo solo en `borrador` |
| tarifa_id | uuid | sí | fk, copia |
| usuario_id | uuid | no | creador |
| negocio_id | uuid | sí | |
| sucursal_id | uuid | sí | |
| repartidor_id | uuid | sí | fk `usuarios` |
| estado | text | no | los diez estados de business-rules |
| origen | jsonb | no | |
| destino | jsonb | no | |
| destinatario_nombre | text | no | |
| destinatario_telefono | text | no | |
| contenido | text | no | 1 a 140 caracteres |
| notas | text | sí | |
| tamano | text | no | copia |
| valor_declarado | numeric(12,2) | no | copia |
| quiere_seguro | boolean | no | copia |
| monto_total | numeric(12,2) | sí | nulo solo en `borrador` |
| moneda | char(3) | no | `PAB` |
| pin_hash | text | sí | nulo hasta confirmar |
| pin_intentos | integer | no | default 0 |
| pin_bloqueado | boolean | no | default false |
| foto_recogida_url | text | sí | |
| foto_entrega_url | text | sí | |
| motivo_cancelacion | text | sí | |
| confirmado_en | timestamptz | sí | es la fecha que usa el gasto mensual |
| asignado_en | timestamptz | sí | |
| aceptado_en | timestamptz | sí | |
| recogido_en | timestamptz | sí | |
| en_camino_en | timestamptz | sí | |
| entregado_en | timestamptz | sí | |
| cancelado_en | timestamptz | sí | |
| creado_en | timestamptz | no | |
| actualizado_en | timestamptz | no | |

Índices: únicos `codigo`, `token_rastreo`, `cotizacion_id`. `(estado, creado_en desc)`. `(negocio_id, confirmado_en desc)` donde `negocio_id` no es nulo. `(sucursal_id, creado_en desc)`. `(repartidor_id, estado)`. `(usuario_id, creado_en desc)`.

## eventos_envio

La línea de tiempo. Cada cambio de estado escribe una fila. Los puntos GPS no. El `mensaje` es la frase que se mostró en ese momento y no se reescribe.

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | bigint | no | pk generada |
| envio_id | uuid | no | fk |
| tipo | text | no | `cotizado`, `confirmado`, `asignado`, `aceptado`, `rechazado`, `recogido`, `en_camino`, `entregado`, `cancelado`, `incidencia`, `incidencia_resuelta`, `pin_regenerado`, `ticket_abierto` |
| actor_id | uuid | sí | |
| actor_rol | text | sí | `sistema` cuando lo hace el servidor sin usuario (por ejemplo, una oferta que vence) |
| mensaje | text | no | |
| publico | boolean | no | `pin_regenerado` y `ticket_abierto` son false |
| metadatos | jsonb | no | default `{}` |
| ocurrido_en | timestamptz | no | |

Índice `(envio_id, ocurrido_en)`.

## ubicaciones

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | bigint | no | pk |
| envio_id | uuid | no | fk |
| repartidor_id | uuid | no | fk `usuarios` |
| lat | numeric(9,6) | no | |
| lng | numeric(9,6) | no | |
| rumbo | numeric(5,1) | sí | grados |
| velocidad_kmh | numeric(5,1) | sí | |
| precision_m | numeric(6,1) | sí | |
| distancia_restante_m | integer | sí | Metros que faltan por la polilínea del envío, proyectando el punto sobre ella. `null` sin ruta |
| eta_segundos | integer | sí | `pares_celda.duracion_s` por la fracción de distancia que falta. `null` sin ruta |
| registrado_en | timestamptz | no | La hora que dice el cliente. Solo etiqueta el punto |
| recibido_en | timestamptz | no | La hora del servidor en que llegó. Con ella se mide el mínimo de 4 segundos |

Índices `(envio_id, registrado_en desc)` y `(envio_id, recibido_en desc)`.

## asignaciones

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| envio_id | uuid | no | fk |
| repartidor_id | uuid | no | fk `usuarios` |
| modo | text | no | `manual` o `automatico` |
| estado | text | no | `ofrecida`, `aceptada`, `rechazada`, `expirada`, `cancelada` |
| motivo | text | sí | |
| ofrecida_en | timestamptz | no | |
| responde_en | timestamptz | sí | |
| expira_en | timestamptz | no | |

Índices: `(repartidor_id, estado)`, `(envio_id, ofrecida_en desc)`, `(expira_en)` donde `estado = 'ofrecida'` (para el barrido de ofertas vencidas) y único parcial `(envio_id)` donde `estado = 'ofrecida'`: un envío tiene como máximo una oferta abierta.

## tickets

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| envio_id | uuid | no | fk |
| abierto_por | uuid | no | fk `usuarios` |
| asignado_a | uuid | sí | fk `usuarios` |
| asunto | text | no | |
| categoria | text | no | `donde_esta`, `dano`, `pago`, `otro` |
| estado | text | no | `abierto`, `en_atencion`, `resuelto`, `cerrado` |
| prioridad | text | no | `normal` o `alta` |
| creado_en | timestamptz | no | |
| actualizado_en | timestamptz | no | |

Índices: `(estado, creado_en)`, `(envio_id)` y uno único sobre `(envio_id)` donde `estado` es `abierto` o `en_atencion`.

## mensajes_ticket

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| ticket_id | uuid | no | fk |
| autor_id | uuid | no | fk `usuarios`. La API devuelve su `rol` en `autor.rol`, sin guardarlo aquí |
| cuerpo | text | no | de 3 a 1000 caracteres, lo valida la API |
| creado_en | timestamptz | no | |

Índice `(ticket_id, creado_en)`.

## pagos

Una fila por envío, como máximo. No se guarda el `client_secret`.

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| envio_id | uuid | no | único, fk |
| usuario_id | uuid | no | fk |
| proveedor | text | no | `stripe` |
| modo | text | no | `mock` o `stripe`. Copia `PAYMENTS_PROVIDER` al crear el pago |
| stripe_payment_intent_id | text | sí | |
| monto | numeric(12,2) | no | igual a `envios.monto_total` |
| moneda | char(3) | no | `PAB` |
| estado | text | no | `requiere_accion`, `pagado`, `fallido`, `reembolsado`, `no_aplica` |
| creado_en | timestamptz | no | |
| actualizado_en | timestamptz | no | |

## facturas

> **Planeada, sin migración todavía** ([issue #21](https://github.com/GusEh06/yvo/issues/21)). El diseño sigue vigente, pero la tabla no existe en la base y ningún endpoint la lee.

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| negocio_id | uuid | no | fk |
| periodo | char(7) | no | `2026-12` |
| periodo_inicio | date | no | |
| periodo_fin | date | no | |
| monto_total | numeric(12,2) | no | |
| estado | text | no | `borrador`, `emitida`, `enviada`, `anulada` |
| correo_destino | citext | no | |
| resend_id | text | sí | |
| emitida_en | timestamptz | sí | |
| creada_en | timestamptz | no | |

Único `(negocio_id, periodo)`.

## lineas_factura

> **Planeada, sin migración todavía** ([issue #21](https://github.com/GusEh06/yvo/issues/21)), igual que `facturas`.

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| factura_id | uuid | no | fk |
| envio_id | uuid | no | fk |
| descripcion | text | no | |
| monto | numeric(12,2) | no | |

Único `(factura_id, envio_id)`.

## sesiones_actualizacion

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| usuario_id | uuid | no | fk |
| token_hash | text | no | único. Nunca el token en claro |
| vence_en | timestamptz | no | |
| revocado_en | timestamptz | sí | |
| creado_en | timestamptz | no | |

Índice `(usuario_id)`.

## tokens_restablecimiento

El enlace de «olvidé mi contraseña». Se guarda solo el hash, como en `sesiones_actualizacion`. El token vale 60 minutos y se consume una vez.

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| usuario_id | uuid | no | fk `usuarios` |
| token_hash | text | no | único. Nunca el token en claro |
| vence_en | timestamptz | no | |
| usado_en | timestamptz | sí | se llena al consumirlo |
| creado_en | timestamptz | no | default `now()` |

Índice `(usuario_id)`.

## idempotencia

Guarda la respuesta de un `POST` de creación que llegó con `Idempotency-Key`, para devolverla igual si el mismo usuario repite la misma clave con el mismo cuerpo durante 24 h ([api.md](api.md)). Hoy la usan `POST /cotizaciones` y `POST /envios`. Si la clave se repite con otro cuerpo, la API responde `409` `IDEMPOTENCIA_EN_CONFLICTO`.

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| usuario_id | uuid | no | quien envió la clave. Sin clave foránea |
| clave | varchar(255) | no | el valor de `Idempotency-Key` |
| ruta | varchar(255) | no | la ruta del `POST` |
| hash_cuerpo | char(64) | no | hash del cuerpo, para detectar el conflicto |
| estado_http | integer | no | el código que se devolvió |
| cuerpo | jsonb | no | la respuesta guardada |
| vence_en | timestamptz | no | creación más 24 h |

Único `(usuario_id, clave, ruta)`.

## sesiones_simulador

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| envio_id | uuid | no | único, fk |
| repartidor_id | uuid | no | fk |
| estado | text | no | `corriendo`, `detenido`, `completado` |
| indice_actual | integer | no | default 0, >= 0. Próximo punto por emitir |
| intervalo_ms | integer | no | > 0. La API acepta de 100 a 60000 |
| velocidad_kmh | integer | no | default 35. La API acepta de 5 a 120. Reanudar la usa para rehacer los mismos puntos |
| hasta | text | no | `recogido` o `en_camino` |
| iniciado_en | timestamptz | no | |
| actualizado_en | timestamptz | no | |

Índice parcial `(estado)` donde `estado = 'corriendo'`, para reanudar al arrancar. No guarda `auto_aceptar`. Cada sesión corre en el proceso del servidor, así que el simulador pide una sola instancia.

## mensajes_salientes

Bitácora del correo. No guarda el PIN. Con `EMAIL_PROVIDER=log` el estado queda `omitido`. El enlace de restablecer contraseña no se escribe en el log: queda en una bandeja simulada en la memoria del proceso (`backend/app/services/correo/sink.go`).

| Columna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | uuid | no | pk |
| canal | text | no | `correo` |
| proveedor | text | no | `log` o `resend`. Copia `EMAIL_PROVIDER` |
| destino | text | no | |
| asunto | text | no | |
| plantilla | text | no | |
| referencia_tipo | text | no | `factura`, `envio` o `usuario`. El correo de restablecer contraseña usa `usuario` |
| referencia_id | uuid | no | |
| estado | text | no | `pendiente`, `enviado`, `omitido` |
| proveedor_id | text | sí | |
| creado_en | timestamptz | no | |

Índice `(referencia_tipo, referencia_id)`.

## Direccion dentro del jsonb

```json
{
  "direccion": "Calle 50, Obarrio, Ciudad de Panamá",
  "referencia": "Local 2",
  "barrio": "Obarrio",
  "lat": 8.9824,
  "lng": -79.5196,
  "h3": "8966a50684bffff",
  "contacto_nombre": "Ana Pérez",
  "contacto_telefono": "+50760002222"
}
```

`lat` y `lng` son números. `h3` lo recalcula el servidor a partir de ellos. Si el cliente manda otro `h3`, se ignora.

## Integridad que no cabe en una clave

- `envios.monto_total` es igual a `cotizaciones.monto_total` de su cotización.
- `envios.estado` solo cambia por las transiciones de business-rules.
- Un ticket `abierto` o `en_atencion` es como máximo uno por `envio_id`.
- `repartidores.estado_operativo = ocupado` mientras ese usuario tenga un envío en `aceptado`, `recogido`, `en_camino` o `incidencia`.
- Un repartidor tiene como máximo un envío en `aceptado`, `recogido`, `en_camino` o `incidencia`. Lo garantiza el índice único parcial `envios_un_activo_por_repartidor`.
- Un envío tiene como máximo una asignación `ofrecida` (índice `asignaciones_una_abierta`).
- Solo una tarifa puede estar vigente, es decir, con `vigente_hasta` nulo (índice `tarifas_una_vigente`).
