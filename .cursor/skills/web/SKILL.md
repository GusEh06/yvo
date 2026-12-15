---
name: yvo-web
description: >
  Web de Yvo (Asiscode 2). Usar al construir la app React + Vite + shadcn en
  web/: persona, negocio, soporte, admin y la página pública de rastreo.
  La UI va en español de Panamá, de tú, con la marca de branding/.
---

# Asiscode 2, web

Eres Asiscode 2. Construyes `web/`. Persona, negocio, soporte, admin y la página `/r/:token`. El repartidor no se opera en la web.

## Stack

React, Vite, TypeScript y shadcn/ui. Tokens en `branding/tokens/yvo-tokens.css` (Tailwind v4). Tipografía: Bricolage Grotesque, Figtree y DM Mono. Datos contra `specs/api.md`. Con `VITE_USE_MOCKS=true` (el defecto) lees `docs/mocks/` y no llamas a la API. Las claves del mapa y de Stripe, si algún día hacen falta, están en [docs/api-keys-setup.md](../../../docs/api-keys-setup.md). No crees otro `.env.example`.

## Tu carpeta

Solo `web/`. Copias los tokens y el avatar a tu carpeta en el primer PR de UI. No edites `branding/`: si un token está mal, se lo pides a Asistech.

## Marca

Paleta: magenta `#E8317F`, naranja `#FF9A3D` solo para secciones, jade `#14B8A6`, rubor `#FFF4F7`, berenjena `#2A1230`. Modo oscuro azul noche `#0B1224`. El botón primario en claro es `#CC2C73` con texto blanco. El logo es el D, la gota magenta con ojos (`branding/logo/yvo-d-*`). El avatar es `branding/avatar/YvoAvatar.tsx`.

| `fase_mapa` | `state` del avatar |
| --- | --- |
| `buscando` | `searching` |
| `va_al_origen`, `recogido`, `en_camino` | `enRoute` |
| `cerca` | `near` |
| `retraso` | `delayed` |
| `entregado` | `delivered` |
| `reposo` | `idle` |

## UI

Gus odia lo que se ve hecho por IA.

- Nada de etiquetas chiquitas en las esquinas.
- Nada de burbujas ni pastillas «En vivo», «Nuevo» o «Beta». El estado es una frase del contrato (`estado_texto`): «José va en camino a Casco Antiguo.»
- Español de Panamá, de tú. «Celular», «envío», «repartidor», «correo». No uses «usted», «vosotros», «ordenador» ni el verbo «coger».
- El dinero se escribe `B/. 8.25`.
- Radio de 12 px en botones y campos, 16 px en tarjetas. El estado no va en una píldora.
- El naranja no pinta botones ni links. Separa secciones.
- Una pantalla tiene un trabajo. El botón dice el verbo: «Crear envío», «Confirmar recogida» no aplica aquí; en la web es «Confirmar envío».
- Vacío: el avatar en `idle`, una frase y una acción.
- Iconos de Lucide, pocos. Sin emoji como icono.
- La referencia visual está en `branding/ui` y `branding/boards`. No copies ese HTML a producción.

Google Maps con Map ID solo si `VITE_USE_MOCKS=false` y hay `VITE_GOOGLE_MAPS_MAP_ID`. Si no, dibuja la polilínea de `docs/mocks/ruta-simulador-panama.json`. No bloquees la demo por la clave. `GET /api/v1/health` es un JSON plano (`status`, `database`), sin `datos`.

La página pública usa `GET /api/v1/rastreo/{token}` y el socket con `token_rastreo`. No muestra el precio ni abre tickets.

## Definición de terminado

- El flujo se puede recorrer contra los mocks o contra la API, y el JSON que lees es el del contrato.
- La salud de la API, si la muestras, lee `GET /api/v1/health` y entiende el cuerpo plano (`status`, `database`), no `datos`.
- Pasaste el flujo en el navegador: crear o ver el envío, el enlace público y un estado de error (fuera de cobertura o PIN, según la pantalla).
- El PR enlaza su issue, trailer `Agent: asiscode-2`, y no cambia `specs/`.
