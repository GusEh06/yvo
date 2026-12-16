# Contrato HTTP y WebSocket — `/api/v1`

Fuente de verdad para que web y móvil construyan contra mocks hoy. La tarifa y los estados se definen en [business-rules.md](business-rules.md). Las tablas, en [data-model.md](data-model.md). Los cuerpos literales de la demo están en [docs/mocks/](../docs/mocks/README.md).

Si un ejemplo de este archivo contradice una regla de negocio, manda `business-rules.md` y este archivo se corrige en el mismo PR. Un cambio de este contrato va en un PR propio, sin feature de web, móvil o backend mezclada.

## Ya implementado

`GET /api/v1/health` está en el [PR #28](https://github.com/GusEh06/yvo/pull/28). El cuerpo de abajo es el de ese handler. No se envuelve en `datos` y no se renombra.

## Convenciones

- Base local: `http://localhost:3000`. Puerto `APP_PORT` del scaffold.
- Toda ruta de este archivo es absoluta y empieza por `/api/v1`. No hay alias en la raíz ni en `/api` sin versión. El WebSocket también vive ahí: el upgrade es `GET /api/v1/ws`.
- JSON `application/json; charset=utf-8`, salvo la foto, que es `multipart/form-data`.
- Fechas en ISO-8601 con offset `-05:00` (America/Panamá).
- Montos, kilómetros y multiplicadores: string. Latitud y longitud: número.
- IDs: UUID. Código de envío: `YVO-` + 4 caracteres. Token público: `trk_` + 22 caracteres url-safe.
- Listas: `?pagina=1&por_pagina=20` (máximo 100) y `?orden=creado_en&dir=desc`.
- Crear un recurso acepta `Idempotency-Key`. La misma clave, el mismo usuario y el mismo cuerpo devuelven la respuesta original durante 24 h. La misma clave con otro cuerpo responde `409` `IDEMPOTENCIA_EN_CONFLICTO`.
- Un envío que el llamador no puede ver responde `404`, no `403`.

### Sobre de respuesta

Todo lo que no sea `GET /api/v1/health` usa uno de estos dos cuerpos.

Éxito de un recurso:

```json
{ "datos": {} }
```

Lista:

```json
{
  "datos": [],
  "meta": { "pagina": 1, "por_pagina": 20, "total": 0, "paginas": 0 }
}
```

Error:

```json
{
  "error": {
    "codigo": "VALIDACION",
    "mensaje": "Revisa los campos marcados.",
    "detalles": { "campos": [{ "campo": "correo", "mensaje": "Ese correo ya tiene cuenta." }] }
  }
}
```

El `mensaje` está en español de Panamá, de tú, y se puede mostrar tal cual.

### Auth

`Authorization: Bearer <jwt>`. El acceso dura `JWT_TTL` minutos. En el scaffold ese valor es `60`, o sea 3600 segundos. La actualización dura `JWT_REFRESH_TTL` minutos (`20160`, 14 días). Esos nombres ya están en `backend/.env.example`.

Claims:

```json
{
  "sub": "a1000002-0000-4000-8000-000000000002",
  "rol": "negocio",
  "negocio_id": "b2000001-0000-4000-8000-000000000001",
  "sucursal_ids": [],
  "iss": "yvo-api",
  "iat": 1765818000,
  "exp": 1765821600
}
```

`negocio_id` va solo en roles `negocio` y `sucursal`. `sucursal_ids` va en `sucursal`. El token de acceso es stateless: logout revoca el token de actualización, no el acceso, que muere al expirar.

Roles: `persona`, `negocio`, `sucursal`, `repartidor`, `soporte`, `admin`.

### Catálogo de errores

| HTTP | Código | Cuándo |
| --- | --- | --- |
| 401 | `NO_AUTENTICADO` | Falta el Bearer |
| 401 | `TOKEN_INVALIDO` | Firma o forma inválida |
| 401 | `TOKEN_VENCIDO` | El acceso expiró |
| 402 | `PAGO_REQUERIDO` | Confirmar un envío por cobro sin pago. `detalles.pago` trae la intención |
| 403 | `PROHIBIDO` | Rol incorrecto, u otra sucursal |
| 403 | `CUENTA_PENDIENTE` | Repartidor todavía no aprobado |
| 404 | `NO_ENCONTRADO` | No existe, o no lo puede ver |
| 409 | `TRANSICION_INVALIDA` | Salto de estado prohibido. `detalles.desde`, `detalles.hacia`. En tickets, también escribir en un `cerrado` (solo `detalles.desde`) |
| 409 | `COTIZACION_VENCIDA` | Pasaron los 30 minutos |
| 409 | `COTIZACION_DESACTUALIZADA` | La cotización no corresponde a esas puertas, tamaño o seguro |
| 409 | `SIN_REPARTIDOR` | Automático y no hay nadie disponible |
| 409 | `CONFLICTO` | Duplicado que no es de validación (correo), o reabrir un ticket cuando el envío ya tiene otro `abierto` o `en_atencion` (`detalles.ticket_id` es ese). Pedir ayuda con un ticket abierto no es conflicto: devuelve el existente |
| 409 | `IDEMPOTENCIA_EN_CONFLICTO` | Misma Idempotency-Key, otro cuerpo |
| 422 | `VALIDACION` | Campos |
| 422 | `FUERA_DE_COBERTURA` | Recta mayor a 15 km. `detalles.km_recta`, `detalles.km_max` |
| 422 | `PIN_INVALIDO` | PIN mal. `detalles.intentos_restantes` |
| 423 | `PIN_BLOQUEADO` | Se acabaron los 5 intentos |
| 429 | `DEMASIADAS_SOLICITUDES` | Login: 10 intentos por correo cada 10 minutos. Rastreo público: 60 por minuto y token |
| 503 | `PROVEEDOR_NO_DISPONIBLE` | El proveedor está en `google`, `stripe` o `resend` y la llamada externa falla |

La sonda de salud no usa esta tabla. Su fallo es HTTP 503 con el JSON plano de abajo.

## Catálogo de rutas

| Método y ruta | Auth |
| --- | --- |
| `GET /api/v1/health` | no |
| `GET /api/v1/config/publica` | no |
| `POST /api/v1/auth/registro` | no |
| `POST /api/v1/auth/login` | no |
| `POST /api/v1/auth/refresh` | no. Lleva el token de actualización |
| `POST /api/v1/auth/logout` | sí |
| `GET /api/v1/auth/yo` | sí |
| `POST /api/v1/auth/olvide-contrasena` | no |
| `POST /api/v1/auth/restablecer-contrasena` | no |
| `GET /api/v1/negocios/mio` | negocio |
| `PATCH /api/v1/negocios/mio` | negocio |
| `GET /api/v1/negocios/mio/sucursales` | negocio, sucursal |
| `POST /api/v1/negocios/mio/sucursales` | negocio |
| `GET /api/v1/negocios/mio/sucursales/{sucursal_id}` | negocio, sucursal de esa |
| `PATCH /api/v1/negocios/mio/sucursales/{sucursal_id}` | negocio |
| `GET /api/v1/negocios/mio/miembros` | negocio |
| `POST /api/v1/negocios/mio/miembros` | negocio |
| `DELETE /api/v1/negocios/mio/miembros/{usuario_id}` | negocio |
| `GET /api/v1/negocios/mio/resumen` | negocio, sucursal. Soporte y admin: `404` `NO_ENCONTRADO` (no tienen negocio) |
| `POST /api/v1/geo/geocodificar` | cualquier autenticado menos repartidor, que recibe `403` `PROHIBIDO` |
| `POST /api/v1/geo/ruta` | igual que geocodificar: el repartidor recibe `403` `PROHIBIDO` |
| `POST /api/v1/cotizaciones` | persona, negocio, sucursal, soporte, admin |
| `GET /api/v1/cotizaciones/{cotizacion_id}` | el dueño de la cotización, soporte, admin |
| `POST /api/v1/envios` | persona, negocio, sucursal, admin |
| `GET /api/v1/envios` | según visibilidad |
| `GET /api/v1/envios/{envio_id}` | participantes, soporte, admin |
| `PATCH /api/v1/envios/{envio_id}` | creador, hasta donde permita el estado |
| `POST /api/v1/envios/{envio_id}/cotizar` | creador |
| `POST /api/v1/envios/{envio_id}/confirmar` | creador, admin |
| `POST /api/v1/envios/{envio_id}/cancelar` | según la matriz |
| `GET /api/v1/envios/{envio_id}/linea-de-tiempo` | participantes, soporte, admin |
| `POST /api/v1/envios/{envio_id}/asignar` | soporte, admin |
| `POST /api/v1/envios/{envio_id}/recogida` | repartidor asignado |
| `POST /api/v1/envios/{envio_id}/en-camino` | repartidor asignado |
| `POST /api/v1/envios/{envio_id}/ubicacion` | repartidor asignado |
| `POST /api/v1/envios/{envio_id}/entrega` | repartidor asignado |
| `POST /api/v1/envios/{envio_id}/incidencia` | repartidor asignado, soporte, admin |
| `POST /api/v1/envios/{envio_id}/incidencia/resolver` | soporte, admin |
| `POST /api/v1/envios/{envio_id}/pin/regenerar` | soporte, admin |
| `POST /api/v1/envios/{envio_id}/ayuda` | participantes |
| `GET /api/v1/rastreo/{token}` | no |
| `GET /api/v1/repartidor/yo` | repartidor |
| `PATCH /api/v1/repartidor/disponibilidad` | repartidor |
| `GET /api/v1/repartidor/ofertas` | repartidor |
| `POST /api/v1/repartidor/ofertas/{envio_id}/aceptar` | ese repartidor |
| `POST /api/v1/repartidor/ofertas/{envio_id}/rechazar` | ese repartidor |
| `GET /api/v1/repartidor/envio-activo` | repartidor |
| `GET /api/v1/archivos/fotos/{nombre}` | no. El nombre es un UUID aleatorio |
| `GET /api/v1/tickets` | según visibilidad |
| `GET /api/v1/tickets/{ticket_id}` | participantes del envío, soporte, admin |
| `POST /api/v1/tickets/{ticket_id}/mensajes` | igual |
| `PATCH /api/v1/tickets/{ticket_id}` | soporte, admin |
| `POST /api/v1/pagos/intencion` | creador del envío |
| `GET /api/v1/pagos/{pago_id}` | creador, negocio del envío, soporte, admin |
| `POST /api/v1/webhooks/stripe` | firma de Stripe, no JWT. Solo si `PAYMENTS_PROVIDER=stripe` |
| `GET /api/v1/facturas` | negocio, soporte, admin |
| `GET /api/v1/facturas/{factura_id}` | igual, acotado al negocio |
| `POST /api/v1/facturas/generar` | negocio, admin |
| `GET /api/v1/demo/ruta-ciudad-de-panama` | cualquier autenticado |
| `POST /api/v1/demo/simulador/iniciar` | admin |
| `POST /api/v1/demo/simulador/detener` | admin |
| `GET /api/v1/demo/simulador/{envio_id}` | admin |
| `GET /api/v1/admin/envios` | admin, soporte |
| `GET /api/v1/admin/usuarios` | admin |
| `POST /api/v1/admin/usuarios` | admin |
| `PATCH /api/v1/admin/repartidores/{usuario_id}` | admin |
| `GET /api/v1/admin/repartidores/disponibles` | soporte, admin |
| `GET /api/v1/admin/tarifas` | admin, soporte |
| `GET /api/v1/admin/tarifas/vigente` | admin, soporte |
| `POST /api/v1/admin/tarifas` | admin |
| `GET /api/v1/ws` | JWT o `token_rastreo` |

Soporte, en las rutas de admin de envíos y tarifas, es solo lectura. `POST` y `PATCH` de admin responden `403` a soporte.

## Salud

### `GET /api/v1/health`

Sin autenticación. No usa el sobre `datos` ni el sobre `error`. Sirve para saber si la API puede usar PostgreSQL.

`200` si el ping responde:

```json
{
  "status": "ok",
  "service": "yvo-api",
  "database": "up"
}
```

`503` si falta el host, el ping falla o tarda más de 2 segundos:

```json
{
  "status": "degraded",
  "service": "yvo-api",
  "database": "down"
}
```

Solo esas tres claves. `service` es siempre `yvo-api`. `status` es `ok` o `degraded`. `database` es `up` o `down`. Con la base caída, `status` es `degraded`, no `ok`.

Los mocks son [health-ok.json](../docs/mocks/health-ok.json) y [health-degraded.json](../docs/mocks/health-degraded.json).

## Configuración pública

### `GET /api/v1/config/publica`

`200`:

```json
{
  "datos": {
    "moneda": "PAB",
    "simbolo": "B/.",
    "mapa": {
      "proveedor": "mock",
      "map_id": null,
      "usa_datos_ejemplo": true
    },
    "pagos": {
      "proveedor": "mock",
      "clave_publicable": null
    },
    "cobertura_km_max": "15.000",
    "km_cerca": "0.400",
    "tamanos": [
      { "valor": "sobre", "etiqueta": "Sobre", "multiplicador": "1.00" },
      { "valor": "pequeno", "etiqueta": "Pequeño", "multiplicador": "1.20" },
      { "valor": "mediano", "etiqueta": "Mediano", "multiplicador": "1.50" },
      { "valor": "grande", "etiqueta": "Grande", "multiplicador": "2.00" }
    ]
  }
}
```

`proveedor` del mapa copia `MAPS_PROVIDER` (`mock` o `google`). El de pagos copia `PAYMENTS_PROVIDER` (`mock` o `stripe`). `map_id` y `clave_publicable` salen de la config pública. `null` significa que el cliente usa los datos de ejemplo. Cómo se consiguen las claves está en [docs/api-keys-setup.md](../docs/api-keys-setup.md). Ese archivo llega con el [PR #30](https://github.com/GusEh06/yvo/pull/30); este PR no lo duplica.

## Esquemas

### Usuario

```json
{
  "id": "a1000002-0000-4000-8000-000000000002",
  "nombre": "Ana",
  "apellido": "Pérez",
  "correo": "ana@ferreteriaelpuente.pa",
  "telefono": "+50760002222",
  "rol": "negocio",
  "estado": "activo",
  "negocio_id": "b2000001-0000-4000-8000-000000000001",
  "sucursal_ids": [],
  "creado_en": "2026-12-01T09:00:00-05:00"
}
```

No se devuelve el hash. `sucursal_ids` va vacío salvo en el rol `sucursal`.

### Direccion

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

El servidor recalcula `h3`. El del cliente no se confía.

### Sesion

```json
{
  "token_acceso": "<jwt>",
  "token_actualizacion": "<opaco>",
  "expira_en": 3600,
  "tipo_token": "Bearer",
  "usuario": {}
}
```

`usuario` es un Usuario. `expira_en` son segundos del acceso.

### Cotizacion

El cuerpo completo del ejemplo Obarrio → Casco, con los 38 puntos, es [cotizacion-obario-casco.json](../docs/mocks/cotizacion-obario-casco.json). Aquí está el mismo objeto con la ruta recortada al inicio y al fin. Los montos no están recortados.

```json
{
  "id": "e5000001-0000-4000-8000-000000000001",
  "tarifa_id": "d4000001-0000-4000-8000-000000000001",
  "tarifa_version": 1,
  "par_celda_id": "d4000002-0000-4000-8000-000000000002",
  "estado": "vigente",
  "vence_en": "2026-12-15T14:32:00-05:00",
  "moneda": "PAB",
  "tamano": "mediano",
  "multiplicador": "1.50",
  "valor_declarado": "80.00",
  "quiere_seguro": true,
  "km_recta": "3.892",
  "km_ruta": "6.076",
  "km_umbral": "5.449",
  "km_exceso": "0.627",
  "monto_anillo": "4.50",
  "monto_recargo": "0.2195",
  "monto_tamano": "7.0793",
  "monto_seguro": "1.20",
  "monto_crudo": "8.2793",
  "monto_total": "8.25",
  "h3_origen": "8966a50684bffff",
  "h3_destino": "8966a504c47ffff",
  "dentro_de_cobertura": true,
  "origen": {
    "direccion": "Calle 50, Obarrio, Ciudad de Panamá",
    "referencia": "Frente al local 2",
    "barrio": "Obarrio",
    "lat": 8.9824,
    "lng": -79.5196,
    "h3": "8966a50684bffff",
    "contacto_nombre": null,
    "contacto_telefono": null
  },
  "destino": {
    "direccion": "Plaza de la Independencia, Casco Antiguo, Ciudad de Panamá",
    "referencia": null,
    "barrio": "Casco Antiguo",
    "lat": 8.9521,
    "lng": -79.5347,
    "h3": "8966a504c47ffff",
    "contacto_nombre": null,
    "contacto_telefono": null
  },
  "ruta": [
    { "lat": 8.9824, "lng": -79.5196 },
    { "lat": 8.9521, "lng": -79.5347 }
  ],
  "creado_en": "2026-12-15T14:02:00-05:00"
}
```

### Envio

Mock literal del que va en camino: [envio-en-camino.json](../docs/mocks/envio-en-camino.json).

```json
{
  "id": "f6000001-0000-4000-8000-000000000001",
  "codigo": "YVO-4K7M",
  "token_rastreo": "trk_K7mQ2pL9xW4nR8sT1aB3cD",
  "cotizacion_id": "e5000001-0000-4000-8000-000000000001",
  "tarifa_version": 1,
  "estado": "en_camino",
  "fase_mapa": "en_camino",
  "estado_texto": "Ricardo va en camino a Casco Antiguo.",
  "usuario_id": "a1000002-0000-4000-8000-000000000002",
  "negocio_id": "b2000001-0000-4000-8000-000000000001",
  "sucursal_id": "c3000001-0000-4000-8000-000000000001",
  "repartidor": {
    "id": "a1000008-0000-4000-8000-000000000008",
    "nombre": "Ricardo",
    "vehiculo": "moto"
  },
  "origen": {},
  "destino": {},
  "destinatario_nombre": "Luis Gómez",
  "destinatario_telefono": "+50760003333",
  "contenido": "Caja con tornillos",
  "notas": null,
  "tamano": "mediano",
  "valor_declarado": "80.00",
  "quiere_seguro": true,
  "monto_total": "8.25",
  "moneda": "PAB",
  "pin_bloqueado": false,
  "pin_intentos": 0,
  "foto_recogida_url": "https://archivos.demo.yvo/recogida-yvo-4k7m.jpg",
  "foto_entrega_url": null,
  "enlace": "http://localhost:5173/r/trk_K7mQ2pL9xW4nR8sT1aB3cD",
  "ubicacion_actual": {
    "lat": 8.9748,
    "lng": -79.5382,
    "rumbo": 200.0,
    "heading": 200.0,
    "velocidad_kmh": 28.0,
    "precision_m": 8.0,
    "distancia_restante_m": 2350,
    "eta_segundos": 395,
    "registrado_en": "2026-12-15T14:24:00-05:00"
  },
  "ruta": {
    "polyline": [
      { "lat": 8.9824, "lng": -79.5196 },
      { "lat": 8.9748, "lng": -79.5382 },
      { "lat": 8.9521, "lng": -79.5347 }
    ],
    "duracion_s": 1020,
    "distancia_m": 6076
  },
  "confirmado_en": "2026-12-15T14:05:00-05:00",
  "creado_en": "2026-12-15T14:02:00-05:00",
  "actualizado_en": "2026-12-15T14:24:00-05:00"
}
```

`origen` y `destino` son Direccion. El GET nunca incluye el PIN.

`ruta` es opcional y puede ser `null`. Solo viene en `GET /api/v1/envios/{envio_id}`, en cada oferta de `GET /api/v1/repartidor/ofertas` y en `GET /api/v1/repartidor/envio-activo`. En los listados y en un `borrador` sin cotización es `null`.
- `ruta.polyline` es un arreglo de `{lat, lng}` en grados decimales, ordenado de origen a destino. No va codificado ni en GeoJSON. Es la polilínea de la ruta de calle que guardó la cotización (con `MAPS_PROVIDER=google`, la de Routes API), con la puerta de origen al principio y la de destino al final.
- `ruta.duracion_s` es la duración de esa ruta en segundos, sin tráfico. Con `mock` se estima a 25 km/h. Es `null` si no se conoce.
- `ruta.distancia_m` es el largo de la polilínea en metros.
- Solo con `MAPS_PROVIDER=mock` y fuera de los pares de la demo la polilínea puede ser una recta de dos puntos.

En una ubicación (`ubicacion_actual`, el `POST /ubicacion` y `envio.ubicacion`), todos estos campos son opcionales y pueden ser `null`:
- `heading` va de 0 a 360 grados y es el mismo valor que `rumbo`. Si el cliente no lo manda, lo calcula el servidor con el punto anterior, o con el tramo de la polilínea si no hay punto anterior.
- `distancia_restante_m` son los metros que faltan por la polilínea desde el punto proyectado sobre ella.
- `eta_segundos` es `ruta.duracion_s` por la fracción de distancia que falta.
- Sin ruta, `distancia_restante_m` y `eta_segundos` son `null`. `repartidor` es `null` antes de aceptar. `token_rastreo` y `enlace` son `null` antes de confirmar. `monto_total` es `null` en `borrador`.

## Auth

### `POST /api/v1/auth/registro`

`tipo` es `persona`, `negocio` o `repartidor`. `soporte` y `admin` responden `422`.

Persona:

```json
{
  "tipo": "persona",
  "nombre": "María",
  "apellido": "Delgado",
  "correo": "maria@ejemplo.pa",
  "telefono": "+50760001111",
  "contrasena": "clave-demo-123"
}
```

Negocio. Crea usuario `negocio`, el negocio y la sucursal principal.

```json
{
  "tipo": "negocio",
  "nombre": "Ana",
  "apellido": "Pérez",
  "correo": "ana@ferreteriaelpuente.pa",
  "telefono": "+50760002222",
  "contrasena": "clave-demo-123",
  "negocio": {
    "nombre_comercial": "Ferretería El Puente",
    "ruc": "1555555-1-555555",
    "modo_facturacion": "mensual",
    "correo_facturacion": "facturas@ferreteriaelpuente.pa"
  },
  "sucursal": {
    "nombre": "Obarrio",
    "direccion": "Calle 50, Obarrio, Ciudad de Panamá",
    "referencia": "Local 2",
    "barrio": "Obarrio",
    "lat": 8.9824,
    "lng": -79.5196
  }
}
```

Repartidor: el mismo cuerpo de la persona más `"tipo": "repartidor"` y `"placa": "M123456"`. Queda `estado: pendiente`.

`201` con Sesion. El repartidor pendiente igual recibe tokens. Las rutas de oferta responden `403` `CUENTA_PENDIENTE` hasta que admin lo active.

Errores: `422`, `409` si el correo existe.

### `POST /api/v1/auth/login`

```json
{ "correo": "ana@ferreteriaelpuente.pa", "contrasena": "clave-demo-123" }
```

`200` Sesion. `401` con mensaje «Correo o contraseña no cuadran.» sin decir cuál falló. `429` al décimo intento.

Mock: [auth-login.json](../docs/mocks/auth-login.json). El mock trae el literal `token_acceso` `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.demo` para que el cliente lo detecte como fixture. No es una firma válida.

### `POST /api/v1/auth/refresh`

```json
{ "token_actualizacion": "<opaco>" }
```

`200` Sesion nueva. Rota el opaco. El anterior queda revocado. `401` si está revocado o vencido.

### `POST /api/v1/auth/logout`

```json
{ "token_actualizacion": "<opaco>" }
```

`200` `{ "datos": { "cerrada": true } }`.

### `GET /api/v1/auth/yo`

`200` `{ "datos": { ...Usuario } }`.

### `POST /api/v1/auth/olvide-contrasena`

```json
{ "correo": "maria@ejemplo.pa" }
```

`200` siempre, exista o no el correo: `{ "datos": { "aceptado": true } }`. Si hay Resend, manda el enlace. Si no, el mensaje saliente queda `omitido`.

### `POST /api/v1/auth/restablecer-contrasena`

```json
{ "token": "<opaco>", "contrasena": "otra-clave-123" }
```

`200` Sesion. `422` si el token no sirve.

## Negocio y sucursales

### `GET /api/v1/negocios/mio`

`200`:

```json
{
  "datos": {
    "id": "b2000001-0000-4000-8000-000000000001",
    "nombre_comercial": "Ferretería El Puente",
    "ruc": "1555555-1-555555",
    "modo_facturacion": "mensual",
    "correo_facturacion": "facturas@ferreteriaelpuente.pa",
    "dueno_id": "a1000002-0000-4000-8000-000000000002"
  }
}
```

La sucursal también puede leerlo. No puede hacer `PATCH`.

### `PATCH /api/v1/negocios/mio`

```json
{ "correo_facturacion": "facturas@ferreteriaelpuente.pa", "modo_facturacion": "mensual" }
```

`200` el negocio. Cambiar a `por_envio` no toca envíos ya confirmados.

### `GET /api/v1/negocios/mio/sucursales`

Lista. Un usuario `sucursal` solo recibe las suyas.

### `POST /api/v1/negocios/mio/sucursales`

Solo el dueño (`rol` `negocio`):

```json
{
  "nombre": "San Francisco",
  "direccion": "Vía España, San Francisco, Ciudad de Panamá",
  "referencia": null,
  "barrio": "San Francisco",
  "lat": 8.9925,
  "lng": -79.5078,
  "es_principal": false
}
```

`201` con la sucursal, incluido `h3` `8966a5068d7ffff`.

### `GET /api/v1/negocios/mio/sucursales/{sucursal_id}`

`200` la sucursal. `404` si no es de ese negocio, o si el rol `sucursal` no pertenece a ella.

### `PATCH /api/v1/negocios/mio/sucursales/{sucursal_id}`

Solo el dueño. Campos: `nombre`, `referencia`, `activa`, `es_principal`. `200` la sucursal.

### `GET /api/v1/negocios/mio/miembros`

`200` lista de Usuario con `rol` `sucursal`.

### `POST /api/v1/negocios/mio/miembros`

```json
{
  "nombre": "Luis",
  "apellido": "Chen",
  "correo": "luis@ferreteriaelpuente.pa",
  "telefono": "+50760004444",
  "sucursal_ids": ["c3000001-0000-4000-8000-000000000001"]
}
```

`201` Usuario con `rol: sucursal`. La contraseña temporal se manda por correo si hay Resend. Si no, `detalles` no va en el 201: la respuesta incluye `"clave_temporal": "demo-luis-123"` solo cuando `APP_ENV=local`, para la demo. Fuera de local ese campo no existe y el correo es obligatorio de verdad.

### `DELETE /api/v1/negocios/mio/miembros/{usuario_id}`

`204` sin cuerpo. No borra sus envíos.

### `GET /api/v1/negocios/mio/resumen?mes=2026-12`

`mes` es `AAAA-MM`. Default: el mes en curso de Panamá.

`200`. Mock: [resumen-mensual.json](../docs/mocks/resumen-mensual.json).

```json
{
  "datos": {
    "mes": "2026-12",
    "moneda": "PAB",
    "monto_total": "13.00",
    "envios_contados": 2,
    "por_sucursal": [
      {
        "sucursal_id": "c3000001-0000-4000-8000-000000000001",
        "nombre": "Obarrio",
        "monto": "13.00",
        "envios": 2
      },
      {
        "sucursal_id": "c3000002-0000-4000-8000-000000000002",
        "nombre": "San Francisco",
        "monto": "0.00",
        "envios": 0
      }
    ]
  }
}
```

Esos `13.00` son el envío en camino de `8.25` más el entregado de `4.75`. Un usuario `sucursal` recibe solo sus filas y el total de esas filas. `mio` es el negocio de quien llama: soporte y admin no tienen negocio, así que reciben `404` `NO_ENCONTRADO` y no ven el resumen de otro.

## Geo

### `POST /api/v1/geo/geocodificar`

```json
{ "consulta": "Calle 50, Obarrio, Ciudad de Panamá" }
```

`200` `{ "datos": { ...Direccion } }`.

Con `MAPS_PROVIDER=mock` (el defecto) solo resuelve estas consultas, que están en [geo-ejemplos.json](../docs/mocks/geo-ejemplos.json):

- `Calle 50, Obarrio, Ciudad de Panamá`
- `Plaza de la Independencia, Casco Antiguo, Ciudad de Panamá`
- `Vía España, San Francisco, Ciudad de Panamá`
- `Aeropuerto Internacional de Tocumen, Panamá`

Cualquier otra, en `mock`, es `503` `PROVEEDOR_NO_DISPONIBLE` con mensaje «Sin clave de mapas. Usa una dirección de la demo.» Con `MAPS_PROVIDER=google` se llama a Geocoding. La clave es `GOOGLE_MAPS_SERVER_KEY`. Con `google`, una consulta sin resultados es `422` `VALIDACION` con `detalles.campos` en `consulta` y el mensaje «No encontramos esa dirección en Panamá.». Si la llamada a Google falla, `503` `PROVEEDOR_NO_DISPONIBLE`.

### `POST /api/v1/geo/ruta`

```json
{
  "origen": { "lat": 8.9824, "lng": -79.5196 },
  "destino": { "lat": 8.9521, "lng": -79.5347 }
}
```

`200`:

```json
{
  "datos": {
    "km_recta": "3.892",
    "km_ruta": "6.076",
    "dentro_de_cobertura": true,
    "ruta": []
  }
}
```

`ruta` es la polilínea guardada del par, o la de demo. No viene duración ni tráfico. Si la recta pasa de 15 km, `dentro_de_cobertura` es false, `km_ruta` es null y `ruta` es `[]`. Esta ruta no cobra. Cobrar es cotizar.

Con `MAPS_PROVIDER=mock`, un par que todavía no está guardado ni es la polilínea de Obarrio a Casco usa `km_ruta = q3(km_recta × MAPS_MOCK_DETOUR_FACTOR)`. El factor por defecto es `1.3`, así que el exceso sale `0.000` (el recargo pide más de 1.4 veces la recta). La polilínea de demo, de 6.076 km, es la excepción: ese par se siembra con esos puntos para que el simulador y el ejemplo de B/. 8.25 no dependan del factor. Para probar el recargo en un par cualquiera, un test puede subir el factor a `1.5`. Con `MAPS_PROVIDER=google` la distancia sale de Routes API (`computeRoutes`), solo metros, sin tráfico, y se guarda en el par.

## Cotizaciones

### `POST /api/v1/cotizaciones`

```json
{
  "origen": {
    "direccion": "Calle 50, Obarrio, Ciudad de Panamá",
    "referencia": "Frente al local 2",
    "barrio": "Obarrio",
    "lat": 8.9824,
    "lng": -79.5196
  },
  "destino": {
    "direccion": "Plaza de la Independencia, Casco Antiguo, Ciudad de Panamá",
    "referencia": null,
    "barrio": "Casco Antiguo",
    "lat": 8.9521,
    "lng": -79.5347
  },
  "tamano": "mediano",
  "valor_declarado": "80.00",
  "quiere_seguro": true,
  "sucursal_id": "c3000001-0000-4000-8000-000000000001"
}
```

`sucursal_id` es obligatorio para `sucursal` y opcional para `negocio`. La persona no lo manda.

`201` Cotizacion. Repetir el mismo par, tamaño, seguro y versión devuelve los mismos montos, con otro `id` si la anterior ya no está vigente.

`422` `FUERA_DE_COBERTURA`:

```json
{
  "error": {
    "codigo": "FUERA_DE_COBERTURA",
    "mensaje": "Esa ruta se pasa de 15 km en línea recta. Por ahora no la cubrimos.",
    "detalles": {
      "km_recta": "17.445",
      "km_max": "15.000",
      "h3_origen": "8966a50684bffff",
      "h3_destino": "8966a5aaed3ffff"
    }
  }
}
```

Mock: [error-fuera-de-cobertura.json](../docs/mocks/error-fuera-de-cobertura.json). La corta, total `3.50`, es [cotizacion-corta.json](../docs/mocks/cotizacion-corta.json).

### `GET /api/v1/cotizaciones/{cotizacion_id}`

`200` Cotizacion.

## Envíos

### `POST /api/v1/envios`

Con cotización, nace `cotizado`. Sin ella, nace `borrador` y no lleva `cotizacion_id`.

```json
{
  "cotizacion_id": "e5000001-0000-4000-8000-000000000001",
  "destinatario_nombre": "Luis Gómez",
  "destinatario_telefono": "+50760003333",
  "contenido": "Caja con tornillos",
  "notas": null
}
```

`201` Envio. El monto es el de la cotización. Errores: `409` `COTIZACION_VENCIDA`, `409` `COTIZACION_DESACTUALIZADA` si la cotización es de otro usuario, `422` si el contenido está vacío.

### `GET /api/v1/envios`

Filtros: `estado`, `sucursal_id`, `desde`, `hasta` (fechas `AAAA-MM-DD` inclusive, hora de Panamá), `q` (código).

`200` lista de Envio. Mock: [envios-lista.json](../docs/mocks/envios-lista.json).

### `GET /api/v1/envios/{envio_id}`

`200` Envio.

### `PATCH /api/v1/envios/{envio_id}`

Antes de confirmar se pueden cambiar `destinatario_nombre`, `destinatario_telefono`, `contenido` y `notas`. Origen, destino, tamaño, valor y seguro no se parchan: se manda otra cotización a `POST /api/v1/envios/{envio_id}/cotizar`. Después de `recogido`, `PATCH` responde `409` `TRANSICION_INVALIDA`.

### `POST /api/v1/envios/{envio_id}/cotizar`

```json
{ "cotizacion_id": "e5000001-0000-4000-8000-000000000001" }
```

`200` Envio en `cotizado`, con el monto nuevo. Desde `borrador` o `cotizado`.

### `POST /api/v1/envios/{envio_id}/confirmar`

Cuerpo vacío `{}`.

Con `PAYMENTS_PROVIDER=mock` (el defecto) no se llama a Stripe. Confirmar un envío `por_envio` crea el pago en `pagado` y responde el mismo `200` de abajo, con el envío ya `confirmado`.

Con `PAYMENTS_PROVIDER=stripe`, si hace falta pagar:

`402`

```json
{
  "error": {
    "codigo": "PAGO_REQUERIDO",
    "mensaje": "Para confirmar este envío falta el pago.",
    "detalles": {
      "pago": {
        "id": "88000001-0000-4000-8000-000000000001",
        "estado": "requiere_accion",
        "monto": "3.50",
        "moneda": "PAB",
        "proveedor": "stripe",
        "client_secret": "pi_test_secret_yvo2b9q"
      }
    }
  }
}
```

El envío sigue `cotizado`. Mock: [pago-intencion.json](../docs/mocks/pago-intencion.json).

Si el negocio es mensual, o el pago ya está `pagado`:

`200` Envio en `confirmado`, más el PIN una sola vez:

```json
{
  "datos": {
    "envio": {},
    "pin": "4821",
    "pin_aviso": "Díselo solo a quien recibe. No vuelve a mostrarse."
  }
}
```

`envio` es el Envio, ya con `token_rastreo` y `enlace`. `409` si la cotización venció.

### `POST /api/v1/envios/{envio_id}/cancelar`

```json
{ "motivo": "El cliente ya no lo necesita" }
```

`200` Envio `cancelado`. `409` si el salto no está permitido para ese rol.

### `GET /api/v1/envios/{envio_id}/linea-de-tiempo`

`200`. Mock: [linea-de-tiempo-en-camino.json](../docs/mocks/linea-de-tiempo-en-camino.json).

```json
{
  "datos": [
    {
      "id": "1",
      "tipo": "en_camino",
      "mensaje": "Ricardo va en camino a Casco Antiguo.",
      "publico": true,
      "actor_rol": "repartidor",
      "ocurrido_en": "2026-12-15T14:19:00-05:00",
      "metadatos": {}
    }
  ]
}
```

Orden: `ocurrido_en` ascendente. Incluye los no públicos. El enlace anónimo no usa esta ruta.

### `POST /api/v1/envios/{envio_id}/asignar`

```json
{ "modo": "automatico" }
```

o

```json
{ "modo": "manual", "repartidor_id": "a1000004-0000-4000-8000-000000000004" }
```

`200` Envio `asignado`. `409` `SIN_REPARTIDOR` si el automático no encuentra a nadie. El estado no cambia en ese caso.

### `POST /api/v1/envios/{envio_id}/recogida`

`multipart/form-data`: campo `foto` (jpeg o png, máximo 5 MB), `lat`, `lng`.

`200` Envio `recogido` con `foto_recogida_url`, que apunta a [`GET /api/v1/archivos/fotos/{nombre}`](#get-apiv1archivosfotosnombre). Si la foto no es jpeg ni png, pesa más de 5 MB o falta, `422` `VALIDACION` con el campo `foto`.

### `POST /api/v1/envios/{envio_id}/en-camino`

Cuerpo vacío. `200` Envio `en_camino`. También ocurre solo con la primera ubicación si todavía está `recogido`.

### `POST /api/v1/envios/{envio_id}/ubicacion`

```json
{
  "lat": 8.9748,
  "lng": -79.5382,
  "heading": 200,
  "velocidad_kmh": 28,
  "precision_m": 8,
  "registrado_en": "2026-12-15T14:24:00-05:00"
}
```

`200`:

```json
{ "datos": { "guardada": true, "ubicacion": {} } }
```

`lat` y `lng` son obligatorios. `heading` (o su alias anterior `rumbo`) es opcional y va de 0 a 360; fuera de rango, `422` `VALIDACION` con ese campo. Si falta, el servidor lo calcula. La `ubicacion` de la respuesta trae `heading`, `distancia_restante_m` y `eta_segundos`, como Envio. `registrado_en` es opcional y por defecto es la hora del servidor. Es la hora que el cliente dice que tomó el punto: solo etiqueta el punto. Si viene más de 30 segundos en el futuro, `422` `VALIDACION` con el campo `registrado_en`.

Si el punto anterior se guardó hace menos de 4 segundos, `guardada` es false y `motivo` es `demasiado_pronto`. El intervalo se mide con la hora del servidor, contra la hora en que llegó el último punto guardado. `registrado_en` no lo cambia. No se emite evento.

Si `registrado_en` no es más nuevo que el mayor `registrado_en` ya guardado para ese envío (una ubicación antigua, por ejemplo una que llega tarde o en desorden), el punto se guarda igual y la respuesta es `guardada: true` con el punto en `ubicacion`. Pero no cuenta como posición actual: no mueve la posición del repartidor, no cambia `ubicacion_actual` del envío ni del enlace público, no se emite `envio.ubicacion` y no puede disparar la fase `cerca`. Con el mismo `registrado_en` que el último, gana el que se guardó primero. Si es la primera ubicación guardada con el envío `recogido`, sigue pasando a `en_camino`. La respuesta no dice si el punto es el actual. El cliente reparte envía como mucho cada 4 segundos y como poco cada 15, mientras el envío está `aceptado`, `recogido` o `en_camino`. El simulador no usa este límite.

`409` `TRANSICION_INVALIDA` (con `desde` igual a `hacia`) si el envío no está en uno de esos tres estados. Para un repartidor que no es el asignado, el envío no existe: `404`. La primera ubicación guardada con el envío `recogido` lo pasa a `en_camino`.

### `POST /api/v1/envios/{envio_id}/entrega`

`multipart/form-data`: `foto`, `lat`, `lng`, `pin`.

`200` Envio `entregado`.

`422` `PIN_INVALIDO`:

```json
{
  "error": {
    "codigo": "PIN_INVALIDO",
    "mensaje": "Ese PIN no es. Te quedan 4 intentos.",
    "detalles": { "intentos_restantes": 4 }
  }
}
```

`423` `PIN_BLOQUEADO` al quinto fallo. Mock: [error-pin-invalido.json](../docs/mocks/error-pin-invalido.json).

### `POST /api/v1/envios/{envio_id}/incidencia`

```json
{ "motivo": "Se pinchó la llanta" }
```

`motivo` es opcional y llega a 280 caracteres (más, `422` `VALIDACION`). Lo puede mandar el repartidor asignado, soporte o admin. Un repartidor que no es el asignado no ve el envío: `404`. Persona, negocio y sucursal reciben `403` `PROHIBIDO`.

`200` Envio `incidencia` (`fase_mapa` `retraso`). Solo desde `recogido` o `en_camino`: desde otro estado, `409` `TRANSICION_INVALIDA`. El precio no cambia. El repartidor sigue `ocupado` con el mismo envío. La línea de tiempo suma un evento `incidencia` con `metadatos.motivo`, si lo hubo. Mientras dure, no se aceptan ubicaciones.

### `POST /api/v1/envios/{envio_id}/incidencia/resolver`

```json
{ "motivo": "Cambió la llanta" }
```

Solo soporte o admin (los demás, `403` `PROHIBIDO`). `motivo` es opcional, hasta 280 caracteres.

`200` Envio `en_camino`, con el mismo repartidor. No hay reasignación después de recoger. Solo desde `incidencia`: desde otro estado, `409` `TRANSICION_INVALIDA`. La línea de tiempo suma un evento `incidencia_resuelta` con `metadatos.motivo`, si lo hubo.

### `POST /api/v1/envios/{envio_id}/pin/regenerar`

Cuerpo vacío. Solo soporte o admin (los demás, `403` `PROHIBIDO`). Se puede desde `confirmado` hasta `en_camino`, incluidos `asignado`, `aceptado`, `recogido` e `incidencia`. Desde `borrador`, `cotizado`, `entregado` o `cancelado`, `409` `TRANSICION_INVALIDA`. `200`:

```json
{
  "datos": {
    "pin": "9033",
    "pin_aviso": "Díselo solo a quien recibe. No vuelve a mostrarse."
  }
}
```

Pone `pin_bloqueado` en false e intentos en 0. El PIN anterior deja de servir. El PIN nuevo se muestra solo aquí: no sale en ninguna lectura del envío ni en el enlace público. La línea de tiempo suma un evento `pin_regenerado` con `publico` false, sin el PIN en `metadatos`.

### `POST /api/v1/envios/{envio_id}/ayuda`

```json
{
  "categoria": "donde_esta",
  "mensaje": "Lleva un rato sin moverse en el mapa."
}
```

`201` Ticket nuevo, o `200` el ticket que ya estaba `abierto` o `en_atencion`.

`categoria` (`donde_esta`, `dano`, `pago` u `otro`) y `mensaje` (de 3 a 1000 caracteres, sin espacios en los bordes) son obligatorios; si no, `422` `VALIDACION`. En el `200` el `mensaje` de esta petición no se guarda: quien quiera añadir algo escribe en ese ticket. Soporte y admin responden `403` `PROHIBIDO`; quien no participa en el envío, `404`. Abrir un ticket no cambia el estado del envío y escribe en su línea de tiempo un evento `ticket_abierto` privado: `publico` es false, el `mensaje` es «Se pidió ayuda con este envío.» y `metadatos` trae `ticket_id` y `categoria`.

## Rastreo público

### `GET /api/v1/rastreo/{token}`

Sin JWT. `200`. Mock: [rastreo-publico.json](../docs/mocks/rastreo-publico.json).

```json
{
  "datos": {
    "codigo": "YVO-4K7M",
    "estado": "en_camino",
    "fase_mapa": "en_camino",
    "estado_texto": "Ricardo va en camino a Casco Antiguo.",
    "origen": { "barrio": "Obarrio", "lat": 8.9824, "lng": -79.5196 },
    "destino": { "barrio": "Casco Antiguo", "lat": 8.9521, "lng": -79.5347 },
    "repartidor": { "nombre": "Ricardo", "vehiculo": "moto" },
    "ubicacion_actual": {
      "lat": 8.9748,
      "lng": -79.5382,
      "rumbo": 200.0,
      "heading": 200.0,
      "velocidad_kmh": 28.0,
      "distancia_restante_m": 2350,
      "eta_segundos": 395,
      "registrado_en": "2026-12-15T14:24:00-05:00"
    },
    "distancia_restante_m": 2350,
    "eta_segundos": 395,
    "ruta": [],
    "linea_de_tiempo": [],
    "actualizado_en": "2026-12-15T14:24:00-05:00"
  }
}
```

`ruta` es la polilínea completa: el mismo arreglo de `{lat, lng}` que `Envio.ruta.polyline`, ordenado de origen a destino. Aquí se queda como arreglo para no romper a los clientes que ya lo leen (la app móvil y la web). `distancia_restante_m` y `eta_segundos` repiten los de `ubicacion_actual`, y son `null` sin ubicación o sin ruta. `linea_de_tiempo` solo trae eventos con `publico: true`. No viene monto, contenido, PIN, teléfonos ni el id interno del repartidor.

`404` si el token no existe. Antes de confirmar el token todavía no existe.

## Repartidor

### `GET /api/v1/repartidor/yo`

```json
{
  "datos": {
    "usuario_id": "a1000004-0000-4000-8000-000000000004",
    "nombre": "José",
    "vehiculo": "moto",
    "placa": "M123456",
    "estado_operativo": "disponible",
    "es_simulado": true
  }
}
```

### `PATCH /api/v1/repartidor/disponibilidad`

```json
{ "estado_operativo": "disponible", "lat": 8.9830, "lng": -79.5190 }
```

Valores que él puede poner: `disponible` o `fuera_de_turno`. `ocupado` lo pone el servidor. Otro valor, `422` `VALIDACION`.

`lat` y `lng` son opcionales y van juntos. Guardan su última posición conocida, la que usa la asignación automática. Si solo viene uno, o están fuera de rango, `422` `VALIDACION`. Sin ellos, la posición no cambia.

`200` el mismo perfil de `GET /api/v1/repartidor/yo`. `409` `CONFLICTO` si tiene un envío activo, sea cual sea el valor que pide. `403` `CUENTA_PENDIENTE` si aún no lo aprobaron. Al ponerse `fuera_de_turno` se retiran sus ofertas abiertas: cada envío vuelve a `confirmado` y la oferta queda con motivo `fuera_de_turno`.

### `GET /api/v1/repartidor/ofertas`

Lista envíos en oferta para él, cada uno con el Envio y `expira_en`.

### `POST /api/v1/repartidor/ofertas/{envio_id}/aceptar`

Cuerpo vacío `{}`. `200` Envio `aceptado`.

### `POST /api/v1/repartidor/ofertas/{envio_id}/rechazar`

```json
{ "motivo": "Estoy lejos" }
```

`200` `{ "datos": { "rechazada": true } }`. El envío vuelve a `confirmado`.

Si la oferta ya venció (180 segundos), aceptar o rechazar responde `409` `TRANSICION_INVALIDA` con el mensaje "La oferta ya venció.". El servidor retira solo la oferta que vence. En la línea de tiempo queda como un evento de tipo `rechazado` con `metadatos.motivo` `expirada` y `actor_rol` `sistema`. No existe un tipo `vencida`.

### `GET /api/v1/repartidor/envio-activo`

`200` Envio, o `200` con `"datos": null` si no tiene.

## Archivos

### `GET /api/v1/archivos/fotos/{nombre}`

Sin autenticación: es la URL que traen `foto_recogida_url` y `foto_entrega_url`. El nombre es `recogida-{uuid}.{ext}` o `entrega-{uuid}.{ext}` (`jpg` o `png`), con un UUID aleatorio, así que no se puede adivinar.

`200` el archivo, con su `Content-Type` de imagen. No va envuelto en `datos`. `404` `NO_ENCONTRADO` si el nombre no tiene esa forma o la foto no existe.

Las fotos se suben por `POST /api/v1/envios/{envio_id}/recogida` y `.../entrega`: jpeg o png, máximo 5 MB, y el tipo se comprueba por el contenido, no por el nombre.

## Tickets

### Ticket

```json
{
  "id": "77000001-0000-4000-8000-000000000001",
  "envio_id": "f6000001-0000-4000-8000-000000000001",
  "codigo_envio": "YVO-4K7M",
  "asunto": "Ayuda con YVO-4K7M",
  "categoria": "donde_esta",
  "estado": "abierto",
  "prioridad": "normal",
  "abierto_por": {
    "id": "a1000002-0000-4000-8000-000000000002",
    "nombre": "Ana"
  },
  "asignado_a": null,
  "mensajes": [
    {
      "id": "77000002-0000-4000-8000-000000000002",
      "autor": { "id": "a1000002-0000-4000-8000-000000000002", "nombre": "Ana", "rol": "persona" },
      "cuerpo": "Lleva un rato sin moverse en el mapa.",
      "creado_en": "2026-12-15T14:30:00-05:00"
    }
  ],
  "creado_en": "2026-12-15T14:30:00-05:00",
  "actualizado_en": "2026-12-15T14:30:00-05:00"
}
```

Mock: [ticket.json](../docs/mocks/ticket.json).

Abre un ticket quien participa en el envío: el creador, el negocio, un miembro de la sucursal y el repartidor asignado (una oferta sin aceptar no cuenta). Ven un ticket y escriben en él esos mismos, quien lo abrió, soporte y admin. A quien no lo ve, `404` `NO_ENCONTRADO`. El enlace público no tiene ruta de ayuda y el token de rastreo no sirve como JWT.

`GET /api/v1/tickets` trae cada ticket con sus `mensajes`. Filtros: `estado` (uno o varios, separados por coma) y `envio_id`. Orden: `orden` (`creado_en`, `actualizado_en`, `estado` o `prioridad`; por defecto `creado_en`) y `dir`. Paginación y `meta` como las demás listas. Cada rol ve los tickets de sus envíos; soporte y admin, todos.

`POST /api/v1/tickets/{ticket_id}/mensajes` lleva `{ "cuerpo": "Ya lo estoy viendo." }`, de 3 a 1000 caracteres sin los espacios de los bordes (si no, `422` `VALIDACION`). Responde `201` con el mensaje (`id`, `autor`, `cuerpo`, `creado_en`); para ver el estado nuevo el cliente lee el ticket otra vez.

En cada mensaje, `autor` lleva `id`, `nombre` y `rol`: el rol del usuario (`persona`, `negocio`, `sucursal`, `repartidor`, `soporte` o `admin`), para que el cliente sepa quién respondió. Va en el mensaje del ticket, en la respuesta de escribir y en `ticket.mensaje`. `abierto_por` y `asignado_a` siguen con `id` y `nombre`.

- Si lo escribe soporte o admin y el ticket estaba `abierto`, pasa a `en_atencion`. Escribir en un `en_atencion`, o en un `resuelto` quien no lo abrió, no cambia el estado.
- Si lo escribe quien lo abrió en un `resuelto` o `cerrado`, lo reabre: queda `abierto`, con la misma prioridad y asignación. Si el envío ya tiene otro ticket `abierto` o `en_atencion`, `409` `CONFLICTO` con `detalles.ticket_id` del que está abierto, y el mensaje no se guarda.
- En un `cerrado`, quien no lo abrió (otro participante, soporte o admin) recibe `409` `TRANSICION_INVALIDA` con `detalles.desde` en `"cerrado"`, sin `hacia`.

`PATCH /api/v1/tickets/{ticket_id}` cambia estado, prioridad o asignación. Solo soporte y admin; los demás, `403` `PROHIBIDO`. El permiso se revisa antes que el cuerpo: quien no es soporte ni admin recibe `403` aunque mande un campo que no existe o un valor inválido, nunca `422`.

`PATCH`:

```json
{ "estado": "resuelto", "prioridad": "alta", "asignado_a": "a1000005-0000-4000-8000-000000000005" }
```

Hay que mandar al menos un campo y solo estos tres (otro, `422` `VALIDACION`, solo para soporte y admin). Responde `200` con el ticket completo, mensajes incluidos.

- `estado` solo avanza: `abierto` a `en_atencion` o `resuelto`, `en_atencion` a `resuelto`, `resuelto` a `cerrado`. Otro cambio, `409` `TRANSICION_INVALIDA` con `detalles.desde` y `detalles.hacia`. Reabrir no se hace por aquí, sino escribiendo.
- `prioridad` es `normal` o `alta`.
- `asignado_a` es el id de quien llama, o `null` para soltar el ticket. Asignarlo a otra persona es `403` `PROHIBIDO`, exista o no. Un valor que no es UUID ni `null`, `422`. Tomar un ticket que atiende otra persona se permite; soltar uno ajeno, `403`, salvo admin.
- Si algo se rechaza, no se aplica nada de lo demás del mismo cuerpo. Si nada cambia, `200` igual, sin tocar `actualizado_en` ni emitir evento.

## Pagos

### `POST /api/v1/pagos/intencion`

```json
{ "envio_id": "f6000002-0000-4000-8000-000000000002" }
```

Solo con `PAYMENTS_PROVIDER=stripe`. `201` el objeto `pago` del 402 de confirmar, dentro de `datos`. Si ya existe, `200` el mismo, con un `client_secret` nuevo. Con `PAYMENTS_PROVIDER=mock` responde `404`: confirmar ya dejó el pago en `pagado`.

### `GET /api/v1/pagos/{pago_id}`

`200` pago, sin `client_secret`.

### `POST /api/v1/webhooks/stripe`

Cuerpo crudo de Stripe. Header `Stripe-Signature`. Solo existe si `PAYMENTS_PROVIDER=stripe`: la firma (`STRIPE_WEBHOOK_SECRET`) es obligatoria. Con `PAYMENTS_PROVIDER=mock` esta ruta responde `404`, porque el pago simulado ya quedó `pagado` al confirmar. El evento que importa es `payment_intent.succeeded`: el pago pasa a `pagado`. Respuesta `200` `{ "datos": { "recibido": true } }` también si el evento ya se había aplicado. El reenvío local está en la guía: `stripe listen --forward-to localhost:3000/api/v1/webhooks/stripe`.

## Facturas

### `POST /api/v1/facturas/generar`

```json
{ "periodo": "2026-12" }
```

Incluye los envíos del negocio con `confirmado_en` en ese mes y estado distinto de `cancelado`. `201` la primera vez, `200` si ya existía.

```json
{
  "datos": {
    "id": "99000001-0000-4000-8000-000000000001",
    "periodo": "2026-12",
    "monto_total": "13.00",
    "moneda": "PAB",
    "estado": "emitida",
    "correo_destino": "facturas@ferreteriaelpuente.pa",
    "correo": {
      "estado": "omitido",
      "resend_id": null,
      "asunto": "Tu factura Yvo de diciembre 2026"
    },
    "lineas": [
      {
        "envio_id": "f6000001-0000-4000-8000-000000000001",
        "descripcion": "YVO-4K7M · Obarrio a Casco Antiguo",
        "monto": "8.25"
      },
      {
        "envio_id": "f6000003-0000-4000-8000-000000000003",
        "descripcion": "YVO-8H2C · Obarrio a Casco Antiguo",
        "monto": "4.75"
      }
    ]
  }
}
```

Con `EMAIL_PROVIDER=log` (el defecto) no se llama a Resend: `correo.estado` es `omitido`, `resend_id` es null y el texto se escribe en el log. Con `EMAIL_PROVIDER=resend`, `correo.estado` es `enviado` y `resend_id` trae el id. El remitente es `RESEND_FROM_EMAIL`. El texto trata de tú y lista las líneas. Mock: [factura.json](../docs/mocks/factura.json).

`GET /api/v1/facturas` lista sin el cuerpo del correo. `GET /api/v1/facturas/{factura_id}` es el objeto de arriba.

## Demo

### `GET /api/v1/demo/ruta-ciudad-de-panama`

`200` el objeto de [ruta-simulador-panama.json](../docs/mocks/ruta-simulador-panama.json).

### `POST /api/v1/demo/simulador/iniciar`

```json
{
  "envio_id": "f6000001-0000-4000-8000-000000000001",
  "auto_aceptar": true,
  "intervalo_ms": 2000,
  "velocidad_kmh": 35,
  "hasta": "en_camino"
}
```

`202`:

```json
{
  "datos": {
    "envio_id": "f6000001-0000-4000-8000-000000000001",
    "estado": "corriendo",
    "intervalo_ms": 2000,
    "hasta": "en_camino",
    "puntos": 38
  }
}
```

El envío tiene que estar `confirmado` o `asignado` al repartidor simulado. El servidor acepta, sube la foto de ejemplo y publica `envio.ubicacion` hasta el final de la polilínea. No llama a entrega.

El simulador recorre la polilínea de ese envío (`Envio.ruta.polyline`), no una ruta fija. La interpola en pasos de `velocidad_kmh` × max(`intervalo_ms`, 2000 ms), así que avanza por las calles sin saltar tramos. Cada punto lleva `heading` hacia el siguiente y `velocidad_kmh`. Si el envío no tiene polilínea, usa la ruta publicada de la demo. `puntos` es la cantidad de puntos interpolados. `velocidad_kmh` es opcional, va de 5 a 120 y por defecto es 35; fuera de ese rango, `422` `VALIDACION` con el campo.

Todos los campos salvo `envio_id` son opcionales. Por defecto `auto_aceptar` es true, `intervalo_ms` 2000 y `hasta` `en_camino`. `intervalo_ms` va de 100 a 60000. Fuera de ese rango, un `envio_id` que no es uuid o un `hasta` distinto de `recogido` o `en_camino`: `422` `VALIDACION` con el campo. Un envío que no existe: `404` `NO_ENCONTRADO`.

El repartidor simulado es un repartidor activo con `es_simulado`. Con el envío `confirmado` se toma uno `disponible` primero y, entre iguales, el de menor `usuario_id`, y el servidor se lo ofrece con la asignación manual a nombre del admin. Con el envío `asignado` la oferta abierta tiene que ser de un repartidor simulado. Errores:

- `409` `SIN_REPARTIDOR`: el envío está `confirmado` y no hay ningún repartidor simulado activo.
- `409` `CONFLICTO`: el envío está en otro estado, o está `asignado` a un repartidor que no es simulado.
- `409` `CONFLICTO`: el repartidor simulado no puede tomar la oferta (por ejemplo, está `ocupado` con otro envío). No es `422` con `repartidor_id`, porque este endpoint no tiene ese campo.
- `409` `CONFLICTO`: ya hay una simulación corriendo para ese envío.

Con `auto_aceptar` true el servidor acepta y sube la foto antes de responder el `202`, así que un rechazo (oferta vencida, repartidor ocupado) le llega al que llamó. Los puntos siguen en segundo plano. Con false solo ofrece (si estaba `confirmado`) y espera mientras la oferta esté abierta. Si alguien la acepta, por ejemplo el repartidor desde la app, sigue con la foto y los puntos. Si la oferta vence, la sesión queda `detenido`. `auto_aceptar` no se guarda: si el servidor se reinicia, la sesión que se reanuda se porta como `auto_aceptar` false. No acepta ofertas por su cuenta, pero si el envío ya está aceptado sigue con la foto y los puntos.

La sesión vive en el proceso del servidor. Al arrancar se reanudan las sesiones `corriendo` desde `indice_actual`. Por eso el simulador pide una sola instancia del servidor, como el hub del WebSocket y el barrido de ofertas.

### `POST /api/v1/demo/simulador/detener`

```json
{ "envio_id": "f6000001-0000-4000-8000-000000000001" }
```

`200` `{ "datos": { "estado": "detenido" } }`.

### `GET /api/v1/demo/simulador/{envio_id}`

`200` con `estado`, `indice_actual` y `hasta`. También trae `envio_id`, `intervalo_ms` y `puntos` (el total de puntos de la ruta):

```json
{
  "datos": {
    "envio_id": "f6000001-0000-4000-8000-000000000001",
    "estado": "corriendo",
    "indice_actual": 12,
    "intervalo_ms": 2000,
    "hasta": "en_camino",
    "puntos": 38
  }
}
```

`indice_actual` es el índice del próximo punto por emitir: 0 al empezar y 38 al terminar. Un `envio_id` que no es uuid, o un envío sin sesión: `404` `NO_ENCONTRADO`.

## Admin

### `GET /api/v1/admin/envios`

Misma lista que `GET /api/v1/envios`, sin el filtro de visibilidad. Soporte también entra.

### `GET /api/v1/admin/usuarios`

Solo admin. Filtros: `rol` (uno de los seis roles) y `estado` (`activo`, `pendiente` o `suspendido`), un valor cada uno. Orden: solo `orden=creado_en` (con `dir`). Un valor que no existe, o cualquier otro `orden`, es `422` `VALIDACION`.

### `POST /api/v1/admin/usuarios`

Crea `soporte` o `admin`.

```json
{
  "rol": "soporte",
  "nombre": "Carla",
  "apellido": "Ruiz",
  "correo": "carla@yvo.pa",
  "telefono": "+50760005555",
  "contrasena": "clave-demo-123"
}
```

`201` Usuario. La cuenta nace `activo`. `telefono` es obligatorio y va en formato E.164. `contrasena` tiene de 8 a 72 caracteres.

### `PATCH /api/v1/admin/repartidores/{usuario_id}`

```json
{ "estado": "activo", "estado_operativo": "disponible" }
```

`200` el perfil de repartidor. Es la aprobación.

El cuerpo lleva los dos campos: `estado` `activo` y `estado_operativo` `disponible`. Otro valor, o que falte uno, es `422` `VALIDACION`. Aprobar a quien no está `pendiente` es `409` `TRANSICION_INVALIDA`, con `detalles.desde` y `detalles.hacia`. Un `usuario_id` que no es uuid es `404` `NO_ENCONTRADO`.

### `GET /api/v1/admin/repartidores/disponibles?lat=8.9824&lng=-79.5196`

`200` lista ordenada por distancia a ese punto. Cada item: perfil del repartidor más `distancia_km`.

### Tarifas

`GET /api/v1/admin/tarifas/vigente` devuelve la versión 1 con la `configuracion` de business-rules.

`GET /api/v1/admin/tarifas` lista versiones, la más nueva primero.

`POST /api/v1/admin/tarifas` crea la siguiente versión. No edita la anterior. Cierra `vigente_hasta` de la que estaba abierta.

```json
{
  "vigente_desde": "2026-12-16T00:00:00-05:00",
  "configuracion": {}
}
```

`configuracion` tiene que traer las claves de precio. `201` la tarifa nueva. Los pares de celdas empiezan vacíos para esa versión.

## WebSocket — `GET /api/v1/ws`

El upgrade es exactamente `GET /api/v1/ws`. No hay socket en `/ws` ni en `/api/ws`.

`GET /api/v1/ws?access_token=<jwt>` o `GET /api/v1/ws?token_rastreo=<token>`.

El query lleva el secreto porque el navegador no manda `Authorization` en el upgrade. El token de rastreo solo puede quedar suscrito a `rastreo.{token}`.

Mensajes del cliente:

```json
{ "accion": "suscribir", "canal": "envio.f6000001-0000-4000-8000-000000000001" }
```

```json
{ "accion": "desuscribir", "canal": "envio.f6000001-0000-4000-8000-000000000001" }
```

```json
{ "accion": "ping" }
```

La ubicación no se manda por el socket. Sube por `POST /ubicacion`.

Sobre de todo lo que baja:

```json
{
  "tipo": "envio.ubicacion",
  "canal": "rastreo.trk_K7mQ2pL9xW4nR8sT1aB3cD",
  "ocurrido_en": "2026-12-15T14:24:00-05:00",
  "datos": {}
}
```

Si el cliente no manda `ping` en 60 segundos, el servidor cierra con código `4001`.

Cada conexión puede estar suscrita a 100 canales como máximo. Con el canal 101, el servidor responde `suscripcion.rechazada` con código `DEMASIADAS_SOLICITUDES` y no suscribe. Volver a pedir un canal que ya escucha no cuenta como uno nuevo, y `desuscribir` libera el lugar.

El servidor responde a `suscribir` con `suscripcion.ok` o con `suscripcion.rechazada`. `suscripcion.rechazada` baja en estos casos, y la conexión sigue abierta:

- El nombre del canal no tiene forma válida (tipo desconocido, id que no es UUID, token de rastreo mal formado). Es `PROHIBIDO`, igual que un canal al que no tiene derecho: no se distingue, para no revelar qué canales existen.
- El canal es válido pero esa sesión no puede escucharlo, por ejemplo el socket público pidiendo otro canal que su `rastreo.{token}`. Es `PROHIBIDO`.
- Ya tiene 100 canales. Es `DEMASIADAS_SOLICITUDES`.
- Falló la comprobación de permisos por un error del servidor. Es `ERROR_INTERNO`.

Los mensajes que no son JSON, no son texto o traen una acción que no existe se ignoran sin respuesta. Un mensaje de más de 4096 bytes cierra la conexión.

### Canales

| Canal | Quién puede suscribirse |
| --- | --- |
| `usuario.{usuarioId}` | ese usuario |
| `envio.{envioId}` | participantes, soporte, admin |
| `rastreo.{token}` | quien tenga el token. El socket público queda suscrito solo |
| `repartidor.{usuarioId}` | ese repartidor |
| `negocio.{negocioId}` | el dueño, soporte, admin |
| `sucursal.{sucursalId}` | miembros de esa sucursal, el dueño, soporte, admin |
| `ticket.{ticketId}` | participantes del envío, quien lo abrió, soporte, admin. Soporte y admin entran a cualquier id; para los demás, un ticket que no existe es `PROHIBIDO` |
| `soporte` | soporte, admin |

### Eventos

| `tipo` | Canales | `datos` |
| --- | --- | --- |
| `conexion.lista` | el socket, sin canal | `{ "servicio": "yvo-api" }` |
| `suscripcion.ok` | el canal | `{ "canal": "..." }` |
| `suscripcion.rechazada` | el canal | `{ "canal": "...", "codigo": "PROHIBIDO", "mensaje": "No puedes escuchar ese canal." }`. `canal` repite el pedido, con los UUID en minúsculas, o el texto recibido si no tiene forma de canal (hasta 200 caracteres). `codigo` es `PROHIBIDO`, `DEMASIADAS_SOLICITUDES` ("Ya escuchas demasiados canales.") o `ERROR_INTERNO` ("No pudimos suscribirte. Inténtalo de nuevo."). Los casos están en [Mensajes del cliente](#websocket--get-apiv1ws) |
| `pong` | el socket | `{ "ahora": "2026-12-15T14:24:00-05:00" }` |
| `envio.estado` | `envio`, `rastreo`, `negocio`, `sucursal`, `soporte` | Envio. En `rastreo`, el recorte público |
| `envio.timeline` | igual | un evento de la línea de tiempo. En `rastreo`, solo si `publico` |
| `envio.ubicacion` | `envio`, `rastreo`, `repartidor` | el punto guardado, con `heading`, `distancia_restante_m` y `eta_segundos` (pueden ser `null`) |
| `envio.asignacion` | `envio`, `negocio`, `sucursal`, `soporte`, `repartidor` | `{ "envio_id", "modo", "estado", "repartidor_id" }` |
| `repartidor.oferta` | `repartidor.{id}` | Envio de la oferta y `expira_en` |
| `repartidor.oferta_retirada` | `repartidor.{id}` | `{ "envio_id", "motivo": "expirada" }` |
| `ticket.creado` | `soporte`, `envio`, `ticket` | Ticket completo, con sus `mensajes` |
| `ticket.mensaje` | `ticket`, `soporte` | el mensaje y `ticket_id` |
| `ticket.estado` | `ticket`, `soporte` | Ticket completo. Sale al cambiar estado, prioridad o asignación, y cuando un mensaje cambia el estado |
| `pago.actualizado` | `usuario.{creador}`, `envio` | pago sin `client_secret` |

En el canal `rastreo`, `envio.estado` y `envio.ubicacion` usan el mismo recorte que `GET /api/v1/rastreo/{token}`. No se cuela el monto ni el PIN.

Ejemplos de frames: [ws-eventos.json](../docs/mocks/ws-eventos.json).

## Enlaces

| Uso | Forma |
| --- | --- |
| HTTPS, la que se comparte por WhatsApp | `{URL_PUBLICA}/r/{token}` |
| App | `yvo://rastreo/{token}` |
| API pública | `GET /api/v1/rastreo/{token}` |

`URL_PUBLICA` en local es `http://localhost:5173`. Los archivos de universal link (`assetlinks.json`, `apple-app-site-association`) los agregan web y móvil cuando exista el dominio. F0 solo reserva las URLs.

Texto listo para compartir, no es una ruta:

`Tu envío YVO-4K7M va en camino. Síguelo aquí: http://localhost:5173/r/trk_K7mQ2pL9xW4nR8sT1aB3cD`

## Variables

Las plantillas `.env.example` y el paso a paso de cada clave están en el [PR #30](https://github.com/GusEh06/yvo/pull/30), guía [docs/api-keys-setup.md](../docs/api-keys-setup.md). Este contrato no crea otro `.env.example`.

Los interruptores salen en modo simulado. Nadie necesita una clave para desarrollar.

| Variable | Dónde | Defecto | Efecto |
| --- | --- | --- | --- |
| `MAPS_PROVIDER` | backend | `mock` | `google` usa Routes API y Geocoding con `GOOGLE_MAPS_SERVER_KEY` |
| `MAPS_MOCK_DETOUR_FACTOR` | backend | `1.3` | En `mock`, la ruta de un par nuevo es la recta por este factor. No dispara el recargo |
| `PAYMENTS_PROVIDER` | backend | `mock` | `stripe` usa `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET` |
| `EMAIL_PROVIDER` | backend | `log` | `resend` usa `RESEND_API_KEY` y `RESEND_FROM_EMAIL`. `log` solo escribe la factura en el log |
| `VITE_USE_MOCKS` | web | `true` | `true` lee `docs/mocks/` y no llama a la API. `VITE_API_URL` apunta al backend cuando es `false` |
| `EXPO_PUBLIC_USE_MOCKS` | móvil | `true` | Igual que la web, con `EXPO_PUBLIC_API_URL` |

La base y el JWT siguen en `backend/.env.example` del PR #28: `APP_PORT`, `DB_*`, `JWT_SECRET`, `JWT_TTL`, `JWT_REFRESH_TTL`. `URL_PUBLICA` del enlace, si no se define, es `http://localhost:5173`. Las claves públicas del mapa y de Stripe en el cliente son `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAPS_MAP_ID`, `VITE_STRIPE_PUBLISHABLE_KEY` y las `EXPO_PUBLIC_` del mismo nombre. Vacías, el cliente dibuja la polilínea de ejemplo.

No se commitean valores reales. `MAIL_*` de Goravel no se usa: el correo sale por `EMAIL_PROVIDER`.

## Reparto de la demo

| Quién | Id | Correo |
| --- | --- | --- |
| María Delgado, persona | `a1000001-0000-4000-8000-000000000001` | `maria@ejemplo.pa` |
| Ana Pérez, dueña | `a1000002-0000-4000-8000-000000000002` | `ana@ferreteriaelpuente.pa` |
| Luis Chen, sucursal Obarrio | `a1000003-0000-4000-8000-000000000003` | `luis@ferreteriaelpuente.pa` |
| José Mendoza, repartidor simulado | `a1000004-0000-4000-8000-000000000004` | `jose.mendoza@yvo.pa` |
| Carla Ruiz, soporte | `a1000005-0000-4000-8000-000000000005` | `carla@yvo.pa` |
| Admin de la demo | `a1000006-0000-4000-8000-000000000006` | `admin@yvo.pa` |
| Pedro Castillo, repartidor | `a1000007-0000-4000-8000-000000000007` | `pedro.castillo@yvo.pa` |
| Ricardo Vega, repartidor | `a1000008-0000-4000-8000-000000000008` | `ricardo.vega@yvo.pa` |

Negocio Ferretería El Puente: `b2000001-0000-4000-8000-000000000001`. Sucursal Obarrio: `c3000001-0000-4000-8000-000000000001`. Sucursal San Francisco: `c3000002-0000-4000-8000-000000000002`.

Repartidores: José es el simulado (`es_simulado`) y el simulador de ruta lo usa, así que `make seed` lo deja `disponible`, sin envío activo y en Obarrio. Ricardo, que no es simulado, lleva `YVO-4K7M` y queda `ocupado`. Pedro queda `disponible` cerca de Obarrio para asignarle un envío a mano. `YVO-8H2C` lo entregó José.

Envíos del contrato: `YVO-4K7M` en camino con Ricardo (`8.25`, PIN `4821`), `YVO-2B9Q` cotizado de María (`3.50`), `YVO-8H2C` entregado por José (`4.75`).

Envíos extra del mes, que no cambian el resumen mensual (`13.00`, 2 envíos):

| Código | Estado | Monto | De quién | Repartidor |
| --- | --- | --- | --- | --- |
| `YVO-7R3D` | `confirmado`, sin asignar, PIN `3917` | `4.25` | María, San Francisco a Obarrio | ninguno: es el que el simulador le ofrece a José |
| `YVO-5N8W` | `cotizado` | `4.25` | Ana, sucursal San Francisco | ninguno |
| `YVO-3T6P` | `cancelado` | `4.75` | Ana, sucursal Obarrio | ninguno |

Las cotizaciones de `YVO-2B9Q` y `YVO-5N8W` se reabren 24 horas en cada `make seed`, para poder confirmarlos en la demo.
