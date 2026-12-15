# Mocks

Respuestas literales de [specs/api.md](../../specs/api.md), para que la web (`VITE_USE_MOCKS=true`) y el móvil (`EXPO_PUBLIC_USE_MOCKS=true`) construyan sin la API. Los montos son los de [specs/business-rules.md](../../specs/business-rules.md).

`GET /api/v1/health` no usa el sobre `datos`. El resto de los archivos HTTP sí, o traen `error`.

| Archivo | Respuesta de |
| --- | --- |
| [health-ok.json](health-ok.json) | `GET /api/v1/health` → 200 |
| [health-degraded.json](health-degraded.json) | `GET /api/v1/health` → 503 |
| [config-publica.json](config-publica.json) | `GET /api/v1/config/publica` con proveedores en `mock` |
| [auth-login.json](auth-login.json) | `POST /api/v1/auth/login` de Ana. El token es un fixture, no una firma |
| [geo-ejemplos.json](geo-ejemplos.json) | Direcciones que resuelve `MAPS_PROVIDER=mock` |
| [cotizacion-obario-casco.json](cotizacion-obario-casco.json) | Cotización normativa, total `8.25`, con los 38 puntos |
| [cotizacion-corta.json](cotizacion-corta.json) | San Francisco → Obarrio, total `3.50` |
| [error-fuera-de-cobertura.json](error-fuera-de-cobertura.json) | Tocumen, `422` `FUERA_DE_COBERTURA` |
| [envio-en-camino.json](envio-en-camino.json) | `YVO-4K7M` |
| [envio-cotizado.json](envio-cotizado.json) | `YVO-2B9Q`, el de María |
| [envio-entregado.json](envio-entregado.json) | `YVO-8H2C`, total `4.75` |
| [envios-lista.json](envios-lista.json) | `GET /api/v1/envios` |
| [linea-de-tiempo-en-camino.json](linea-de-tiempo-en-camino.json) | Línea de tiempo de `YVO-4K7M` |
| [rastreo-publico.json](rastreo-publico.json) | `GET /api/v1/rastreo/trk_K7mQ2pL9xW4nR8sT1aB3cD` |
| [ruta-simulador-panama.json](ruta-simulador-panama.json) | Recorrido Obarrio → Casco Antiguo |
| [ticket.json](ticket.json) | Ayuda de `YVO-4K7M` |
| [resumen-mensual.json](resumen-mensual.json) | Diciembre 2026, `B/. 13.00` |
| [pago-intencion.json](pago-intencion.json) | `402` cuando `PAYMENTS_PROVIDER=stripe` |
| [factura.json](factura.json) | Factura con `EMAIL_PROVIDER=log` |
| [error-pin-invalido.json](error-pin-invalido.json) | `422` `PIN_INVALIDO` |
| [ws-eventos.json](ws-eventos.json) | Frames de ejemplo. No es un cuerpo HTTP |

El token de acceso del login es `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.demo` a propósito: no verifica una firma.
