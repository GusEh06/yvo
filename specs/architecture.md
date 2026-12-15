# Arquitectura

Yvo es un monorepo. El prototipo usa el stack que cerró Gus: backend en Go con Goravel, web en React + Vite + shadcn/ui, móvil en Expo, PostgreSQL, WebSockets en el mismo proceso Go, Google Maps con Map ID. No hay Rust.

El dibujo aprobado se conserva tal cual en [docs/architecture/](../docs/architecture/README.md). Este documento es la arquitectura con la que se construye. Donde el dibujo y este texto difieren, manda este texto.

## Diagrama original

![Arquitectura de alto nivel aprobada](../docs/architecture/arquitectura-yvo-original.png)

Fuente editable: [arquitectura-yvo-original.drawio](../docs/architecture/arquitectura-yvo-original.drawio).

Ese dibujo ya separaba clientes, API Go, PostgreSQL, WebSockets, mapas y un pago opcional. El prototipo mantiene esas capas y concreta las herramientas.

## Qué cambió respecto al dibujo aprobado

| En el diagrama aprobado | En el prototipo |
| --- | --- |
| Web de negocios con React, Vite y TanStack | React, Vite y shadcn/ui. Los datos pueden usar la librería que elija web, sin cambiar el contrato |
| Enlace de rastreo con TanStack Start y SSR | Ruta pública `/r/:token` en la web, y enlace universal a Expo. Sin SSR en esta entrega |
| PWA del mensajero, sin app nativa | App Expo para persona, negocio y repartidor. El GPS es el del celular |
| API REST en Go | Go 1.25 + Goravel 1.18. REST y WebSockets en el mismo proceso. El scaffold ya está en el [PR #28](https://github.com/GusEh06/yvo/pull/28) |
| Supabase Auth | JWT propio (acceso y actualización), roles en la API |
| PostgreSQL, por ejemplo Supabase | PostgreSQL 16. El proveedor de hospedaje no se cierra en F0 |
| WebSockets en Go | Se mantiene, dentro del proceso de la API |
| Correo y Web Push | Correo con Resend para facturas y avisos. Push queda fuera |
| Google Maps o Mapbox | Google Maps con Map ID. Sin clave, se dibuja la polilínea de ejemplo |
| Pagos opcionales y punteados | Entran: Stripe en modo prueba y un seguro ficticio |
| Solo negocios y mensajeros | También persona, sucursales, soporte y admin |
| Vercel, Netlify, Fly, Railway o Render | Sin decisión de hospedaje. En local la API escucha en el puerto 3000 |

## Vista del prototipo

```mermaid
flowchart TB
  subgraph clientes [Clientes]
    web["Web React Vite shadcn"]
    movil["Expo persona negocio y repartidor"]
    publico["Pagina publica /r/token"]
  end
  subgraph api [Proceso Go Goravel]
    rest["REST /api/v1"]
    salud["GET /api/v1/health"]
    ws["WebSockets /api/v1/ws"]
    sim["Simulador de ruta"]
  end
  pg[("PostgreSQL")]
  maps["Google Maps o polilinea de ejemplo"]
  stripe["Stripe solo si PAYMENTS_PROVIDER=stripe"]
  resend["Resend solo si EMAIL_PROVIDER=resend"]

  web --> rest
  movil --> rest
  publico --> rest
  web --> ws
  movil --> ws
  publico --> ws
  rest --> pg
  salud --> pg
  ws --> pg
  sim --> ws
  rest --> maps
  rest --> stripe
  rest --> resend
```

`GET /api/v1/health` no lleva autenticación. Responde 200 solo si PostgreSQL contesta el ping, y 503 si no. El cuerpo es plano (`status`, `service`, `database`), como ya lo implementa el PR #28. El resto de la API usa el sobre descrito en [api.md](api.md).

## Componentes

| Pieza | Carpeta | Responsabilidad |
| --- | --- | --- |
| API | `backend/` | Tarifa, envíos, auth, asignación, fotos, PIN, tickets, pagos, facturas, simulador y WebSockets. Dueño: Asiscode 1 |
| Web | `web/` | Persona, negocio, soporte, admin y la página pública del enlace. Dueño: Asiscode 2 |
| Móvil | `mobile/` | Persona, negocio y repartidor. Dispara el simulador y dibuja el GPS. Dueño: Asiscode 3 |
| Contrato y mocks | `specs/`, `docs/` | Lo que web y móvil pueden construir hoy. Dueño: Asistech |
| Marca | `branding/` | Logo, avatar, tokens y guía. No se reescribe desde web o móvil |

La web no implementa el flujo del repartidor. El móvil no implementa soporte ni admin. Persona y negocio existen en los dos clientes.

## Flujos

### Cotizar y confirmar

```mermaid
sequenceDiagram
  participant C as Cliente
  participant API as API Go
  participant PG as PostgreSQL
  C->>API: POST /cotizaciones
  API->>API: Celdas H3 y anillo
  API->>PG: Par de celdas de esta version
  API-->>C: Total fijo
  C->>API: POST /envios
  API->>PG: Envio cotizado con el monto copiado
  C->>API: POST /envios/id/confirmar
  alt Persona o negocio por envio
    API-->>C: 402 con intencion de Stripe
    C->>API: Pago de prueba o simulacion
    C->>API: Confirmar de nuevo
  else Negocio mensual
    API->>PG: confirmado, pago no aplica
  end
  API-->>C: PIN una sola vez y enlace
```

### Asignar, recoger y entregar

```mermaid
sequenceDiagram
  participant S as Soporte o sistema
  participant API as API Go
  participant R as Repartidor
  participant P as Enlace publico
  S->>API: POST asignar manual o automatico
  API-->>R: Oferta por WebSocket
  R->>API: Aceptar
  R->>API: Foto de recogida
  R->>API: Ubicacion por REST
  API-->>P: envio.ubicacion por WebSocket
  R->>API: PIN y foto de entrega
  API-->>P: envio.estado entregado
```

La ubicación sube por REST, autenticada, y baja por WebSocket. Así hay un solo lugar que valida y guarda el punto.

### Ayuda

Quien participa en el envío abre un ticket. Soporte lo ve en el canal `soporte`. El ticket no mueve el estado del paquete. Si el problema es en la calle y el paquete ya se recogió, soporte pasa el envío a `incidencia` y después lo devuelve a `en_camino`.

### Simulador

Admin inicia el simulador sobre un envío confirmado. El servidor avanza la polilínea de Ciudad de Panamá, acepta, pone la foto de ejemplo y publica las mismas eventos que un repartidor real. Se queda en `en_camino`. La entrega sigue pidiendo PIN.

## Estados

```mermaid
stateDiagram-v2
  [*] --> borrador
  borrador --> cotizado
  borrador --> cancelado
  cotizado --> confirmado
  cotizado --> cancelado
  confirmado --> asignado
  confirmado --> cancelado
  asignado --> aceptado
  asignado --> confirmado
  asignado --> cancelado
  aceptado --> recogido
  aceptado --> confirmado
  aceptado --> cancelado
  recogido --> en_camino
  recogido --> incidencia
  en_camino --> entregado
  en_camino --> incidencia
  incidencia --> en_camino
  incidencia --> cancelado
  entregado --> [*]
  cancelado --> [*]
```

Las guardas, y quién puede dar cada salto, están en [business-rules.md](business-rules.md). `cotizado` puede reemplazar su cotización y seguir en `cotizado`.

## Tiempo real

Conexión: `GET /api/v1/ws`, con el JWT o con el token del enlace. El servidor empuja estado, línea de tiempo, ubicación, ofertas y tickets. El catálogo de canales y payloads está en [api.md](api.md).

## Integraciones

Por defecto todo va simulado. Los interruptores y la guía para conseguir las claves están en [docs/api-keys-setup.md](../docs/api-keys-setup.md) (PR #30). Este documento no trae `.env.example`.

| Interruptor | Defecto | Si se apaga el simulado |
| --- | --- | --- |
| `MAPS_PROVIDER` | `mock` | `google`: Routes API y Geocoding con `GOOGLE_MAPS_SERVER_KEY`. En mock, la ruta de un par nuevo es la recta × `MAPS_MOCK_DETOUR_FACTOR` (`1.3`) y la demo de Obarrio a Casco usa la polilínea guardada |
| `PAYMENTS_PROVIDER` | `mock` | `stripe`: solo claves de prueba. En mock, confirmar deja el pago `pagado` sin llamar a Stripe |
| `EMAIL_PROVIDER` | `log` | `resend`: factura por correo. En `log`, el texto sale en el log y el correo queda `omitido` |
| `VITE_USE_MOCKS` | `true` | La web lee `docs/mocks/` y no llama a la API |
| `EXPO_PUBLIC_USE_MOCKS` | `true` | El móvil hace lo mismo |

Ninguna integración puede meter tráfico en el precio. H3 es una librería del backend, no un servicio externo.

## Datos

PostgreSQL es la fuente de los envíos, la tarifa versionada, los pares de celdas, el PIN hasheado y la línea de tiempo. El modelo está en [data-model.md](data-model.md).

El scaffold del PR #28 ya crea la tabla `jobs` de Goravel. No es del dominio. Las tablas de este documento llegan con las migraciones de F1.

## Hospedaje

F0 no elige proveedor. Para desarrollar:

- API en `http://localhost:3000`, como el `APP_PORT` del scaffold.
- Postgres 16 en `localhost:5432`, base `yvo`.
- Web, cuando exista, en el puerto de Vite.
- Expo en el puerto de su dev server.

## Carpetas

```
backend/     API. No la toca este PR de specs
web/         cliente web
mobile/      cliente Expo y el botón del simulador
specs/       contrato y reglas
docs/        diagrama original y mocks
branding/    marca
```

## Decisiones cerradas

- Un solo proceso Go sirve REST, la sonda de salud y los WebSockets.
- El precio se congela al confirmar y se copia desde la cotización.
- La sonda `GET /api/v1/health` se queda como está en el PR #28.
- No hay servicio en Rust, ni Mapbox, ni Supabase Auth.
