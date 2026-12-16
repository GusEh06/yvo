# Configuración de claves de API de Yvo

Esta guía te lleva, paso a paso, a conseguir el acceso a cada servicio externo que usa Yvo y a dejarlo configurado en el repo. Todo el proyecto **funciona sin ninguna clave** en modo simulado (mock), así que puedes avanzar y conseguir las claves después, sin bloquear a nadie.

> Fecha de revisión de pasos y nombres de panel: 14 dic 2026. Los paneles de Google, Stripe y Resend cambian de nombre con frecuencia; si algo no aparece donde dice la guía, usa el buscador del panel con el nombre en **negrita**.

## Resumen

| Servicio | Para qué lo usa Yvo | Costo | ¿Cuándo lo necesitas? | Variables (nombre) | Sin la clave real |
| --- | --- | --- | --- | --- | --- |
| Google Maps Platform | Mapa con estilo propio, rutas (distancia real para la tarifa), direcciones | Uso mensual gratis por SKU, **pide tarjeta** | Antes de la demo con mapa real | `GOOGLE_MAPS_SERVER_KEY`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAPS_MAP_ID`, `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` | `MAPS_PROVIDER=mock` |
| Stripe (modo de prueba) | Cobro del envío con tarjetas de prueba | Gratis en pruebas | Antes de la demo con pago | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `VITE_STRIPE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` | `PAYMENTS_PROVIDER=mock` |
| Resend | Facturas por correo | Plan gratis, **dominio propio** para enviar a clientes | Opcional (es lo primero que se recorta) | `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | `EMAIL_PROVIDER=log` |
| WhatsApp (enlace de seguimiento) | Compartir el enlace de tracking | Gratis | Nunca: no hay clave | Ninguna | No aplica |
| Expo / EAS | Probar en el celular y, si hace falta, compilar | Gratis (cuenta) | Para builds, no para Expo Go | `EXPO_TOKEN` (opcional) | No aplica |
| Base de datos y secretos propios | Postgres local, JWT, clave de la app | Gratis, local | Desde el día 1 | `DB_*`, `APP_KEY`, `JWT_SECRET` | No aplica |

**Orden recomendado:** primero los secretos locales (5 min), luego Google Maps (es el que más tarda por la tarjeta), después Stripe (10 min) y al final Resend (necesita dominio).

## Dónde va cada archivo

| Archivo | Se sube al repo | Para qué |
| --- | --- | --- |
| `backend/.env.example` | Sí, con valores vacíos | Plantilla del backend: `APP_KEY`, `JWT_SECRET`, `DB_*`, `MAIL_*` y las claves de terceros. Se copia a `backend/.env` |
| `backend/.env` | **No** | Valores reales del backend |
| `web/.env.example` → `web/.env.local` | El ejemplo sí, el real no | Variables públicas de la web (prefijo `VITE_`) |
| `mobile/.env.example` → `mobile/.env` | El ejemplo sí, el real no | Variables públicas de la app (prefijo `EXPO_PUBLIC_`) |

Regla de oro: **lo que empieza con `VITE_` o `EXPO_PUBLIC_` lo puede ver cualquiera** que abra la web o descompile la app. Ahí solo van claves públicas (de Maps con restricciones y la `pk_test_` de Stripe). Las claves secretas (`sk_test_`, `whsec_`, `re_`, la clave de servidor de Google) viven solo en el backend.

---

## 0. Secretos propios (sin terceros)

Estas no se piden a nadie; las generas tú.

1. Copia la plantilla del backend: `cp backend/.env.example backend/.env`.
2. Genera la clave de la app: dentro de `backend/` ejecuta `go run . artisan key:generate`. Se escribe sola en `APP_KEY`.
3. Genera `JWT_SECRET`: `openssl rand -base64 48`, y pega el resultado en `backend/.env` como `JWT_SECRET=...`. Debe ser distinto en cada entorno.
4. Base de datos local: `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` ya traen valores para el Postgres del `docker-compose.yml`; no hay que cambiar nada para desarrollar. En producción usa una contraseña propia.

**Probar sin nada más:** `make docker-up` y `curl http://localhost:3000/api/v1/health` debe responder `"database":"up"`.

---

## 1. Google Maps Platform

Yvo usa estas APIs de Google:

| API | Dónde | Para qué |
| --- | --- | --- |
| Maps JavaScript API | web | Mapa con estilo de marca (Map ID) |
| Maps SDK for Android / Maps SDK for iOS | móvil (react-native-maps) | Mapa en la app |
| **Routes API** (`computeRoutes`) | backend, `POST /api/v1/geo/ruta` | Distancia real de la ruta para el recargo por desvío de la tarifa. Solo metros, sin tráfico |
| Geocoding API | backend, `POST /api/v1/geo/geocodificar` | Convertir direcciones en coordenadas con `GOOGLE_MAPS_SERVER_KEY` |
| Places API (New) | web y móvil | Autocompletar direcciones |

> **Importante:** la **Directions API** (la antigua) pasó a estado *Legacy* el 1 de marzo de 2025 y **no se puede activar en proyectos nuevos**. Para la ruta usa **Routes API**. Lo mismo con Places: usa **Places API (New)**, no la legacy. Fuente: <https://developers.google.com/maps/legacy>.

Google da un uso mensual gratis por SKU, pero **exige una cuenta de facturación con tarjeta**. Recomendación: crea una alerta de presupuesto (paso 4) para dormir tranquilo.

### 1.1 Proyecto, facturación y APIs

1. Entra a <https://console.cloud.google.com> con tu cuenta de Google.
2. Arriba, en el selector de proyecto, pulsa **Proyecto nuevo**. Nombre: `yvo`. Pulsa **Crear** y selecciónalo.
3. Menú ☰ → **Facturación** (Billing). Pulsa **Vincular una cuenta de facturación** y crea una nueva con tu tarjeta. Sin esto, las claves devuelven `REQUEST_DENIED`.
4. En **Facturación → Presupuestos y alertas** crea un presupuesto de, por ejemplo, 5 USD con alertas al 50 % y 100 %.
5. Menú ☰ → **APIs y servicios → Biblioteca**. Busca y pulsa **Habilitar** en cada una:
   - Maps JavaScript API
   - Maps SDK for Android
   - Maps SDK for iOS
   - Routes API
   - Geocoding API
   - Places API (New)

### 1.2 Crear las tres claves (separadas y con restricciones)

Ve a **APIs y servicios → Credenciales → Crear credenciales → Clave de API**. Crea **tres** claves, una por uso, y ponles nombre. Para cada una pulsa **Restringir clave**.

**Clave del servidor** (nombre: `yvo-server`), la usa solo el backend.
1. **Restricciones de la aplicación:** *Direcciones IP* y agrega la IP del servidor. En desarrollo local puedes dejar *Ninguna* temporalmente, pero entonces es obligatoria la restricción de API de abajo.
2. **Restricciones de API:** *Restringir clave* y marca **Routes API** y **Geocoding API**.
3. Guardar. Copia el valor (empieza con `AIza`) y pégalo en `backend/.env`:
   `GOOGLE_MAPS_SERVER_KEY=AIza...`

**Clave del navegador** (nombre: `yvo-web`), para la web.
1. **Restricciones de la aplicación:** *Sitios web (referentes HTTP)*. Agrega `http://localhost:5173/*` para desarrollo y, cuando exista, el dominio de producción (`https://tu-dominio.com/*`).
2. **Restricciones de API:** Maps JavaScript API y Places API (New).
3. Copia el valor en `web/.env.local`:
   `VITE_GOOGLE_MAPS_API_KEY=AIza...`

**Clave del móvil** (nombre: `yvo-mobile`).
- *Android:* **Restricciones de la aplicación → Aplicaciones Android**. Agrega el nombre de paquete (el de `android.package` en `app.config`) y la huella **SHA-1** del certificado de firma. La SHA-1 sale de `eas credentials` (Android → Keystore) o de `keytool -list -v -keystore <tu.keystore>`. En Expo Go no coincide con tu paquete, así que para probar en Expo Go usa una clave de desarrollo **sin restricción de aplicación** pero con restricción de API (Maps SDK for Android, Maps SDK for iOS, Places API (New)) y bórrala o restríngela después de la entrega.
- *iOS:* **Aplicaciones iOS** con el *bundle identifier* (`ios.bundleIdentifier`).
- **Restricciones de API:** Maps SDK for Android, Maps SDK for iOS, Places API (New).
- Copia el valor en `mobile/.env`:
  `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=AIza...`
  Para builds con claves separadas por plataforma usa `EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY` y `EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY`.

En el `app.config.ts` de Expo, las claves se pasan al mapa nativo así (el scaffold móvil decide el archivo exacto):

```ts
android: { config: { googleMaps: { apiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY ?? process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY } } },
ios: { config: { googleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY ?? process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY } },
```

> Nota Expo: Expo Go en iOS usa Apple Maps por defecto; para ver Google Maps en iOS necesitas un development build. Confirma el detalle vigente en la documentación de react-native-maps de Expo.

### 1.3 Map ID con el estilo de marca

1. Consola de Google Cloud → **Google Maps Platform → Gestión de mapas** (*Map Management*).
2. **Crear ID de mapa**. Nombre: `yvo-web`. **Tipo de mapa:** *JavaScript* (elige *Vector* si quieres inclinación y rotación; *Raster* también sirve). Guardar.
3. Repite para móvil si quieres el mismo estilo: crea otro con tipo *Android* y otro *iOS* (Google separa los Map ID por plataforma).
4. Ve a **Estilos de mapa** (*Map Styles*) → **Crear estilo**, personalízalo con los colores de la marca (magenta `#E8317F`, fondo rubor `#FFF4F7`, oscuro `#0B1224`) y publícalo.
5. Abre el Map ID y, en **Estilo de mapa**, asocia el estilo que acabas de publicar.
6. Copia el **ID de mapa** (una cadena hexadecimal) en `web/.env.local`:
   `VITE_GOOGLE_MAPS_MAP_ID=xxxxxxxxxxxxxxxx`
   y, si lo usas en móvil, en `mobile/.env` como `EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID`.

Los mapas con Map ID cuentan contra el SKU *Dynamic Maps*. Esos usos entran en el cupo gratis mensual de Google; revisa el cupo vigente en <https://mapsplatform.google.com/pricing/>.

### 1.4 Probar sin la clave real

Pon `MAPS_PROVIDER=mock` en `backend/.env` (es el valor por defecto de la plantilla).
- **Distancia de ruta simulada:** `POST /api/v1/geo/ruta`. Un par nuevo usa la recta (haversine) por `MAPS_MOCK_DETOUR_FACTOR` (por defecto `1.3`). Con 1.3 el exceso es 0: el recargo pide más de 1.4 veces la recta. La excepción es el par de demo Obarrio → Casco Antiguo, que usa la polilínea guardada de 6.076 km. Para probar el recargo en un par cualquiera, un test puede subir el factor a `1.5`.
- **Direcciones simuladas:** `POST /api/v1/geo/geocodificar` solo resuelve las consultas de `docs/mocks/geo-ejemplos.json` (Calle 50 en Obarrio, Casco Antiguo, Vía España y Tocumen). Cualquier otra responde `503` `PROVEEDOR_NO_DISPONIBLE`.
- **Mapa en web y móvil:** con `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAPS_MAP_ID` o las `EXPO_PUBLIC_` del mismo nombre vacías, el cliente dibuja la polilínea de ejemplo, no un mapa de Google. `GET /api/v1/config/publica` responde `mapa.proveedor=mock` y `map_id` null.
- Las tarifas, los anillos H3 y el simulador de repartidor funcionan igual en mock.

Con clave real: `MAPS_PROVIDER=google` y verifica con:

```bash
curl -X POST "https://routes.googleapis.com/directions/v2:computeRoutes" \
  -H "Content-Type: application/json" \
  -H "X-Goog-Api-Key: $GOOGLE_MAPS_SERVER_KEY" \
  -H "X-Goog-FieldMask: routes.distanceMeters,routes.duration" \
  -d '{"origin":{"location":{"latLng":{"latitude":8.9824,"longitude":-79.5199}}},"destination":{"location":{"latLng":{"latitude":9.0,"longitude":-79.5}}},"travelMode":"DRIVE"}'
```

Debe responder `distanceMeters`. Si recibes `REQUEST_DENIED` o `PERMISSION_DENIED`: revisa que la facturación esté vinculada, que Routes API esté habilitada y que la restricción de IP/API de la clave lo permita. Yvo usa `DRIVE`: con `TWO_WHEELER` Routes API responde `{}` en Panamá. Solo usa distancia, no tráfico.

### 1.5 Verificado con Google real (15 de diciembre de 2026)

Se probó el backend en local con `MAPS_PROVIDER=google` y la clave de servidor (Geocoding API y Routes API habilitadas), contra Postgres 16 en Docker. Solo en local: CI y e2e siguen en mock y ninguna clave está en el repo.

| Prueba | Resultado |
| --- | --- |
| `POST /geo/geocodificar` con Calle 50 en Obarrio, Plaza de la Independencia, Vía España, Multiplaza Pacific, Albrook Mall, Hospital Punta Pacífica y Tocumen | `200` con `direccion`, `lat`, `lng` y `h3`. De 114 a 387 ms |
| Consulta sin sentido, o una dirección de otro país | `422` `VALIDACION` en `consulta`: «No encontramos esa dirección en Panamá.» |
| `POST /geo/ruta` Calle 50 → Plaza de la Independencia | `km_ruta` 6.686 (Google: 6686 m) con 123 puntos de polilínea |
| `POST /cotizaciones` Calle 50 → Albrook Mall, mediano, valor 80.00, con seguro | `km_recta` 4.103, `km_ruta` 6.678, exceso 0.934 km, total B/. 8.50 |
| `GET /config/publica` con `PAYMENTS_PROVIDER=stripe` | `mapa.proveedor` `google`, `map_id` y `clave_publicable` `pk_test_…`. Sin claves secretas |
| Flujo completo por API (negocio cotiza, crea y confirma; soporte asigna; repartidor acepta, recoge con foto, manda ubicaciones por REST; el rastreo público las recibe por WebSocket; entrega con PIN) | Todos los pasos en `2xx`. El PIN malo da `422` `PIN_INVALIDO` |

Lo que falló y se corrigió en este paso:

- Routes API respondía `{}` a `TWO_WHEELER` en Panamá, así que toda ruta nueva daba `503`. Ahora usa `DRIVE`.
- Sin `polylineEncoding: GEO_JSON_LINESTRING` la respuesta trae `encodedPolyline` y la ruta quedaba sin puntos. Ahora se pide GeoJSON.
- Con `components=country:PA`, Geocoding no da `ZERO_RESULTS` para una consulta que no entiende: da el centroide del país. Ahora un resultado de país, provincia, distrito o ciudad es el `422` de arriba.
- Google antepone a veces un Plus Code («XF28+X4M …») a la dirección. Ahora se quita.

Pendiente: `GOOGLE_MAPS_MAP_ID` (y los `VITE_GOOGLE_MAPS_*` y `EXPO_PUBLIC_GOOGLE_MAPS_*`) no estaban en el `.env` con el que se probó, así que el Map ID real y el mapa dibujado en web y móvil no se verificaron. Google casi nunca devuelve `barrio` en direcciones de calle: la API lo deja `null`.

---

## 2. Stripe (solo modo de prueba)

> **Stripe no atiende a comercios de Panamá.** Aquí se usa únicamente para el proyecto, en modo de prueba (sandbox), sin dinero real. Para comercializar Yvo habrá que cambiar de pasarela; por eso el pago va detrás de `PAYMENTS_PROVIDER`.

### 2.1 Cuenta y claves de prueba

1. Entra a <https://dashboard.stripe.com/register> y crea la cuenta con tu correo. No necesitas activar la cuenta ni dar datos del negocio para probar.
2. En el panel, confirma que estás en **modo de prueba / Sandbox** (aparece el aviso o el selector de entorno arriba a la izquierda). Si ves "Sandbox" o "Entorno de prueba", usa esa; Stripe ahora crea las pruebas en un *sandbox*, y sus claves también empiezan con `pk_test_` y `sk_test_`. **Nunca** uses claves `pk_live_` o `sk_live_`.
3. Ve a **Developers → API keys** (Desarrolladores → Claves de API).
4. Copia la **Publishable key** (`pk_test_...`):
   - `web/.env.local` → `VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...`
   - `mobile/.env` → `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...`
5. Pulsa **Reveal test key** en la **Secret key** (`sk_test_...`) y copia el valor en `backend/.env`:
   `STRIPE_SECRET_KEY=sk_test_...`
   Es secreta: nunca en web ni móvil.

### 2.2 Webhook local (para confirmar pagos)

1. Instala el Stripe CLI: <https://docs.stripe.com/stripe-cli> (en Linux/Mac con Homebrew: `brew install stripe/stripe-cli/stripe`).
2. Inicia sesión: `stripe login` y confirma en el navegador.
3. Con el backend corriendo, reenvía al webhook de `specs/api.md` (`POST /api/v1/webhooks/stripe`):
   `stripe listen --forward-to localhost:3000/api/v1/webhooks/stripe`
   El backend solo usa `payment_intent.succeeded` (pago `pagado`) y `payment_intent.payment_failed` (pago `fallido`); para reenviar solo esos:
   `stripe listen --forward-to localhost:3000/api/v1/webhooks/stripe --events payment_intent.succeeded,payment_intent.payment_failed`
4. El comando imprime `Your webhook signing secret is whsec_...`. Cópialo en `backend/.env`:
   `STRIPE_WEBHOOK_SECRET=whsec_...`
   Ese valor es distinto en cada máquina y puede cambiar; si falla la firma, vuelve a ejecutar el paso 3 y copia el nuevo.
5. En otra terminal dispara un evento de prueba: `stripe trigger payment_intent.succeeded`. Ese PaymentIntent no es de ningún envío: el backend responde `200` y no cambia nada. Para el flujo real, confirma un envío de una persona (`402` con el `client_secret`) y paga ese PaymentIntent con `4242 4242 4242 4242` o `pm_card_visa`.

### 2.3 Tarjetas de prueba

| Caso | Número | Resto de datos |
| --- | --- | --- |
| Pago exitoso | `4242 4242 4242 4242` | Cualquier fecha futura, CVC de 3 dígitos, cualquier código postal |
| Pago rechazado | `4000 0000 0000 0002` | Igual |
| Pide autenticación 3D Secure | `4000 0025 0000 3155` | Igual |

Lista completa: <https://docs.stripe.com/testing>.

### 2.4 Probar sin la clave real

Con `PAYMENTS_PROVIDER=mock` (valor por defecto):
- El backend **no llama a Stripe**. Confirmar un envío `por_envio` deja el pago en `pagado` y el envío en `confirmado`.
- `POST /api/v1/webhooks/stripe` y `POST /api/v1/pagos/intencion` responden `404` en este modo.
- Web y móvil, sin `pk_test_`, muestran un formulario de tarjeta simulado (no hay Stripe.js real) y el flujo sigue hasta "pagado".
- El seguro ficticio y la tarifa se calculan igual; solo cambia quién cobra.

Con `PAYMENTS_PROVIDER=stripe`, confirmar sin un pago ya respondido deja el envío en `cotizado` y responde `402` `PAGO_REQUERIDO`. El evento `payment_intent.succeeded` en `POST /api/v1/webhooks/stripe` pasa el pago a `pagado`. La firma usa `STRIPE_WEBHOOK_SECRET`: sin ese valor el webhook responde `503` `PROVEEDOR_NO_DISPONIBLE` (la API arranca igual y lo avisa en el log) y con una firma mala `400` `FIRMA_INVALIDA`. Si el webhook no llegó, volver a confirmar lee el PaymentIntent en Stripe y, si ya está `succeeded`, el envío se confirma.

---

## 3. Resend (facturas por correo)

Es lo primero que se recorta si falta tiempo. Sin Resend, las facturas se **escriben en los logs** del backend.

### 3.1 Cuenta y clave

1. Crea la cuenta en <https://resend.com/signup>.
2. En el panel ve a **API Keys → Create API Key**.
3. Nombre: `yvo-backend`. Permiso: **Sending access** (solo enviar). Si ya tienes dominio verificado, restringe la clave a ese dominio.
4. Pulsa **Add** y **copia la clave ahora**: Resend solo la muestra una vez. Empieza con `re_`.
5. Pégala en `backend/.env`:
   `RESEND_API_KEY=re_...`
6. Remitente por ahora: `RESEND_FROM_EMAIL=onboarding@resend.dev`.

**Limitación sin dominio:** el remitente `onboarding@resend.dev` solo puede enviar al correo con el que creaste tu cuenta de Resend. Sirve para la demo si el cliente de prueba usa ese mismo correo; para enviar a cualquier cliente necesitas un dominio verificado.

### 3.2 Verificar un dominio (cuando lo compres)

Sirve cualquier dominio barato (por ejemplo, un `.com` o `.app`) en cualquier registrador que te deje editar los DNS.
1. Resend → **Domains → Add Domain**. Escribe el dominio o un subdominio (recomendado: `mail.tudominio.com`) y elige la región más cercana.
2. Resend te muestra una tabla de registros DNS. Cópialos **tal cual** en el panel DNS de tu registrador:
   - **SPF:** un registro `TXT` y, según el caso, un `MX` en el subdominio `send`.
   - **DKIM:** un registro `TXT` (o `CNAME`) con nombre parecido a `resend._domainkey`.
   - **DMARC (opcional, recomendado):** un `TXT` en `_dmarc` con el valor `v=DMARC1; p=none;`.
3. Pulsa **Verify DNS Records**. Puede tardar desde unos minutos hasta unas horas por la propagación del DNS.
4. Cuando el dominio diga **Verified**, cambia en `backend/.env`:
   `RESEND_FROM_EMAIL=facturas@mail.tudominio.com`
5. Opcional: crea otra clave de **Sending access** restringida a ese dominio y reemplaza la anterior.

El backend trae también variables `MAIL_*` (el módulo de correo SMTP de Goravel). Yvo envía por **Resend**, así que esas `MAIL_*` pueden quedar vacías.

### 3.3 Probar sin la clave real

Con `EMAIL_PROVIDER=log` (valor por defecto) el backend **no envía nada**: imprime en consola el destinatario, el asunto y el cuerpo de la factura (la plantilla se renderiza igual). Así puedes revisar el diseño de la factura sin cuenta ni dominio.

---

## 4. Otros servicios del proyecto

### 4.1 Enlace de seguimiento por WhatsApp (sin API)

No hay clave ni cuenta. El enlace que se comparte es `{URL_PUBLICA}/r/{token}`. En local `URL_PUBLICA` es `http://localhost:5173` (está en `backend/.env.example`). El botón abre:

```text
https://wa.me/?text=<mensaje codificado con ese enlace>
```

(El texto va con `encodeURIComponent`.) Solo se prueba abriendo el enlace en un navegador o celular con WhatsApp. La API pública del mismo seguimiento es `GET /api/v1/rastreo/{token}`.

### 4.2 Enlace profundo (deep link) a la app

1. **Sin dominio (ya funciona):** el esquema es `yvo://rastreo/{token}`, definido en la clave `scheme` de `app.config`. La página web es `{URL_PUBLICA}/r/{token}`. Si la app no está instalada, el usuario se queda en esa página.
2. **Con dominio (opcional):** *universal links* (iOS) y *App Links* (Android) publican `apple-app-site-association` y `assetlinks.json`. `specs/api.md` solo reserva esas URLs hasta que exista el dominio.

### 4.3 Expo / EAS

1. Crea una cuenta gratis en <https://expo.dev/signup>.
2. Para probar en el celular solo necesitas **Expo Go** y `npx expo start`; no hace falta cuenta para eso.
3. Solo si compilas una app instalable (EAS Build): `npm i -g eas-cli`, `eas login`, `eas build:configure`.
4. Opcional, para CI: en <https://expo.dev/settings/access-tokens> crea un token y guárdalo como secreto de GitHub (**Settings → Secrets and variables → Actions → `EXPO_TOKEN`**). No lo pongas en ningún `.env` que se suba.

---

## 5. Seguridad

1. **Nunca subas un `.env` con valores reales.** Solo se suben los `.env.example` con valores vacíos. El `.gitignore` de la raíz ya ignora `.env` y `.env.*` (menos `.env.example`).
2. **Comprueba antes de cada commit:**
   - `git status`: no debe aparecer ningún `.env`.
   - `git check-ignore -v backend/.env web/.env.local mobile/.env`: los tres deben salir como ignorados.
   - `git diff --cached | grep -E "AIza|sk_test_|sk_live_|whsec_|re_[A-Za-z0-9]{10,}"`: no debe devolver nada.
3. **Secretos del lado servidor:** `GOOGLE_MAPS_SERVER_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `JWT_SECRET`, `APP_KEY`, `EXPO_TOKEN`. Nunca con prefijo `VITE_` o `EXPO_PUBLIC_`.
4. **Las claves públicas** (`VITE_GOOGLE_MAPS_API_KEY`, `EXPO_PUBLIC_*`, `pk_test_`) se pueden ver, por eso van **siempre con restricción** (referrer, paquete/SHA-1, bundle id y lista de APIs).
5. **Si una clave se filtró** (la subiste a GitHub, la pegaste en un chat, la mostraste en pantalla):
   1. Revócala **ya**: Google Cloud → Credenciales → la clave → **Eliminar** (o regenerar); Stripe → Developers → API keys → **Roll key**; Resend → API Keys → **Delete**.
   2. Crea una nueva y actualiza tu `.env` local.
   3. Quitar el archivo del último commit **no basta**: queda en el historial de Git. Considera la clave quemada y rótala siempre.
   4. Revisa el uso en el panel (Google: **APIs y servicios → Métricas**; Stripe: **Workbench / logs**) por si alguien la usó.
6. Repo privado no es excusa: cualquier agente o colaborador con acceso la vería. Los agentes del equipo trabajan con mocks y **no necesitan** las claves reales.
7. Para CI de GitHub, usa **Settings → Secrets and variables → Actions** y no el repo.

## 6. Lista rápida para el día de la demo

- [ ] `backend/.env` con `APP_KEY`, `JWT_SECRET` y la base de datos arriba.
- [ ] Google: proyecto con facturación, 6 APIs habilitadas, 3 claves restringidas, Map ID con estilo asociado.
- [ ] Stripe: `pk_test_` en web y móvil, `sk_test_` y `whsec_` en backend, `stripe listen` corriendo.
- [ ] Resend: clave `re_`; sin dominio solo envía a tu propio correo.
- [ ] Si algo falta, cambia ese proveedor a `mock` / `log` y la demo sigue funcionando.

## Nota para quienes implementan

Los nombres de las variables y los valores `mock` / `log` son el contrato de configuración que usa esta guía, y viven en `backend/.env.example`. El scaffold de Goravel en `main` (`backend/config/*.go`) ya lee `APP_KEY`, `JWT_SECRET`, `DB_*` y `MAIL_*` (SMTP: `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`). No define otros nombres para Maps, Stripe ni Resend. `specs/api.md` usa los mismos: `MAPS_PROVIDER`, `PAYMENTS_PROVIDER`, `EMAIL_PROVIDER`, `GOOGLE_MAPS_SERVER_KEY`, `MAPS_MOCK_DETOUR_FACTOR`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `URL_PUBLICA`, `VITE_USE_MOCKS` y `EXPO_PUBLIC_USE_MOCKS`. El webhook es `POST /api/v1/webhooks/stripe`. El seguimiento público es `{URL_PUBLICA}/r/{token}`, la app `yvo://rastreo/{token}` y la API `GET /api/v1/rastreo/{token}`. Las implementaciones viven en los issues del backend (tarifa, envíos, Stripe, Resend) y en el cliente API con mocks de web y móvil. Si un scaffold elige otro nombre (por ejemplo, otro interruptor de mocks en web o móvil), actualicen esta guía y los `.env.example` en el mismo PR.
