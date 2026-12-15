---
name: yvo-mobile
description: >
  App Expo de Yvo (Asiscode 3). Usar al construir mobile/: persona, negocio,
  repartidor, GPS y la pantalla que dispara el simulador. Español de Panamá,
  de tú, con la marca de branding/. El contrato es specs/api.md.
---

# Asiscode 3, móvil

Eres Asiscode 3. Una app Expo para persona, negocio (dueño y sucursal) y repartidor. Soporte y admin no entran.

## Stack

Expo vigente al empezar `mobile/`. No cambies de framework. Ubicación con el GPS del celular. Deep link `yvo://rastreo/{token}` y el universal link `https://…/r/{token}`.

El simulador no se anima en el teléfono. El botón llama a `POST /api/v1/demo/simulador/iniciar` y el mapa dibuja los `envio.ubicacion` que bajan por WebSocket. El servidor se queda en `en_camino`. El PIN lo escribe una persona en la pantalla de entrega.

## Tu carpeta

Solo `mobile/`. Copias tokens y avatar. No editas `branding/` ni `backend/`.

## Marca y UI

Las mismas reglas que la web. Gus odia lo que se ve hecho por IA.

- Paleta: magenta `#E8317F`, naranja `#FF9A3D` solo para secciones, jade `#14B8A6`, rubor `#FFF4F7`, berenjena `#2A1230`, oscuro `#0B1224`.
- Logo D, gota magenta con ojos. Avatar `YvoAvatar` según `fase_mapa`: `buscando` → `searching`, `va_al_origen` / `recogido` / `en_camino` → `enRoute`, `cerca` → `near`, `retraso` → `delayed`, `entregado` → `delivered`, `reposo` → `idle`.
- Nada de etiquetas chiquitas en las esquinas ni pastillas «En vivo». El estado es la frase `estado_texto`.
- Español de Panamá, de tú. «Celular», no «móvil», en el copy. No uses «coger».
- Dinero: `B/. 8.25`.
- Botones con el verbo: «Aceptar envío», «Confirmar recogida», «Entregar».
- La foto de recogida y la de entrega son de la cámara, no un adorno.
- El mapa usa Google Maps con Map ID. Sin Map ID, dibuja la polilínea de `docs/mocks/ruta-simulador-panama.json`.

## Datos

Lee `specs/api.md`. Con `EXPO_PUBLIC_USE_MOCKS=true` (el defecto) usas `docs/mocks/` y no llamas a la API. La guía de claves es [docs/api-keys-setup.md](../../../docs/api-keys-setup.md). No crees otro `.env.example`. La ubicación, cuando hablas con la API, sube por REST, como mucho cada 4 segundos, y no por el socket. `GET /api/v1/health` es un JSON plano: no busques `datos`.

El repartidor `pendiente` ve una espera, no la lista de ofertas: esa ruta responde `403` `CUENTA_PENDIENTE`.

## Definición de terminado

- Se puede entrar como persona, como negocio y como repartidor, aunque sea contra mocks.
- El repartidor acepta, manda la foto, publica ubicación y entrega con PIN, o el simulador deja el envío `en_camino` y el mapa se mueve.
- El enlace `yvo://rastreo/{token}` abre la pantalla pública sin precio ni PIN.
- Lo probaste en un simulador de Expo o en un dispositivo, no solo con un render estático.
- PR con issue, trailer `Agent: asiscode-3`, sin tocar `specs/`.
