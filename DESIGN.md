# DESIGN.md — Marca y UI de Yvo

Reglas de marca y de interfaz para cualquier agente (Orca u otro) y para Gus. Si vas a tocar algo que se ve, lee esto primero. Las fuentes de verdad visuales están en `branding/`. Este archivo no las reemplaza: dice cómo usarlas.

> Yvo se lee «Ya voy». La marca es una gota magenta con ojos que sabe hacia dónde va. Todo entra por los ojos: si una pantalla se ve como cualquier dashboard hecho por IA, está mal aunque funcione.

## 1. Lo que nunca se hace (anti «look de IA»)

Estas reglas son estrictas. Un PR que las rompa se devuelve.

- **Nada de etiquetas chiquitas** encima de los títulos (eyebrow, kicker, «RESUMEN», «PASO 1») ni títulos pegados en las esquinas de las tarjetas.
- **Nada de pastillas ni burbujas de estado**: ni «En vivo», ni «Nuevo», ni «Beta», ni chips de colores con el estado del envío. El estado se dice con una frase: la `estado_texto` del contrato («José va en camino a Casco Antiguo.»).
- **Nada de dashboard genérico**: filas de tarjetas de KPI con un número y una flechita, gráficos de relleno, grids de iconos con títulos de dos palabras, degradados morados, glassmorphism.
- Nada de emoji como icono. Iconos de [Lucide](https://lucide.dev), pocos y con sentido.
- Nada de texto de relleno («Bienvenido a tu panel», «Gestiona tus envíos de forma eficiente»). Si una frase no ayuda a decidir o actuar, sobra.
- El naranja nunca es el color de entrada ni el principal, y nunca pinta botones ni enlaces.
- No copies a producción el HTML de `branding/ui` ni de `branding/boards`: son referencia visual.

## 2. Principios

1. **Una pantalla, un trabajo.** El botón principal dice el verbo exacto: «Crear envío», «Confirmar envío», «Aceptar envío», «Confirmar recogida», «Entregar».
2. **El estado se cuenta, no se etiqueta.** Frase + avatar en el estado correcto + mapa.
3. **El precio se ve antes de confirmar** y se escribe siempre `B/. 8.25` (DM Mono, dos decimales).
4. **Jerarquía por tamaño y peso**, no por cajas. Más aire, menos bordes.
5. **Vacío con alma**: avatar en `idle`, una frase corta y una acción.
6. **Móvil primero** para todo lo que ve quien recibe (`/r/:token`) y para el repartidor.

## 3. Paleta A «Magenta tropical»

| Rol | Color | Uso |
| --- | --- | --- |
| Magenta (marca) | `#E8317F` | Logo, avatar, punto del repartidor, ruta en el mapa, foco |
| Magenta acción (claro) | `#CC2C73` | Botones y enlaces en modo claro, texto blanco (5.0:1) |
| Magenta acción (oscuro) | `#FF5C9E` | Botones y enlaces en modo oscuro |
| Naranja | `#FF9A3D` | **Solo** para separar o destacar secciones. Texto naranja sobre claro: `#B55700` |
| Jade | `#14B8A6` | Entregado y éxito. Texto jade sobre claro: `#0E7E72` |
| Rubor | `#FFF4F7` | Fondo del modo claro |
| Berenjena | `#2A1230` | Texto sobre fondos claros y tinta del logo. No es fondo |
| Azul noche | `#0B1224` | Fondo del modo oscuro (tarjetas `#121B31`) |
| Error | `#B3261E` | Errores (rojo más naranja que el magenta, para no confundirlos) |

Modo oscuro: clase `.dark` en `<html>`. Magenta, naranja y jade no cambian de tono de marca; cambian los semánticos.

### Tokens

- Fuente: `branding/tokens/yvo-tokens.css` (variables compatibles con shadcn/ui y Tailwind v4), `branding/tokens/index.css`.
- Copias en uso: web `web/src/brand/yvo-tokens.css` y `web/src/brand/colors.ts`; móvil `mobile/src/tema/tokens.ts`.
- Si un token está mal, se corrige en `branding/` y luego en las copias, en el mismo PR.

Variables semánticas que debes usar en vez de colores sueltos: `--background`, `--foreground`, `--card`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`, `--success`, `--success-soft`, `--success-text`, `--brand`, `--highlight`.

Forma y movimiento: `--radius: .75rem` (12 px en botones y campos; 16 px en tarjetas), `--shadow-card`, `--shadow-pop`, curvas `--ease-out-soft`, `--ease-pop`, duraciones `--dur-quick` (200 ms), `--dur-base` (320 ms), `--dur-pulse` (2.4 s), `--dur-look` (6 s). Con `prefers-reduced-motion` las animaciones se apagan.

## 4. Tipografía

| Familia | Uso |
| --- | --- |
| **Bricolage Grotesque** | Display: títulos, el monto grande, la frase de estado principal |
| **Figtree** | Texto e interfaz: párrafos, botones, campos, navegación |
| **DM Mono** | Montos (`B/. 8.25`), códigos (`YVO-4K7M`), PIN, coordenadas |

Títulos con tracking ligeramente negativo y peso 600–700. Nada de mayúsculas sostenidas para etiquetas.

## 5. Logo D y avatar

- Logo D: la gota magenta con ojos. La punta de la gota apunta hacia donde va (dirección del viaje). Archivos en `branding/logo/yvo-d-*` (wordmark, symbol, icon, versiones oscuras, animadas y expresiones `expr-*`). Los conceptos A, B y C están descartados: no los uses.
- El avatar es el foco de la marca. Tiene que verse **perfecto, muy animado y vivo**: reposo que respira (pulso), mira a los lados, parpadea y reacciona al cambiar de estado (la reacción de entrada se reinicia y el color transiciona en 320 ms).
- Componente: `branding/avatar/YvoAvatar.tsx` + `branding/avatar/yvo-avatar.css` (copia web en `web/src/brand/avatar/`). SVG autocontenidos por estado en `branding/avatar/svg/`. Demo: `branding/avatar/demo.html`. Videos de referencia: `branding/motion/yvo-d-estados.mp4`, `yvo-d-comportamiento.mp4`, `yvo-tracking-demo.mp4`.

```tsx
<YvoAvatar state="enRoute" size={96} />
<YvoAvatar state="delivered" theme="dark" />
// props: state, theme ("light" | "dark"), size, label, paused, className, style
```

| `fase_mapa` (contrato) | `state` del avatar |
| --- | --- |
| `buscando` | `searching` |
| `va_al_origen`, `recogido`, `en_camino` | `enRoute` |
| `cerca` | `near` |
| `retraso` | `delayed` |
| `entregado` | `delivered` |
| `reposo` | `idle` |

Reglas del avatar: no lo deformes, no le cambies los colores, no lo pongas sobre naranja, no lo metas dentro de un círculo o una pastilla. En el mapa, el marcador del repartidor es la gota apuntando con su rumbo.

## 6. Componentes

Base: shadcn/ui en la web (`web/src/components/ui/`), componentes propios en el móvil (`mobile/src/componentes/`: `Boton`, `CampoPin`, `Estados`, `FotoCaptura`, `Mapa`, `Marca`, `Pantalla`, `Paradas`…). Antes de crear uno nuevo, busca si ya existe.

- **Botón primario**: fondo `--primary`, texto blanco, radio 12 px, verbo exacto. Uno por pantalla.
- **Botón secundario**: contorno o fantasma. Nunca naranja.
- **Campos**: etiqueta visible arriba (no solo placeholder), borde `--input`, error en `--destructive` con frase que diga qué hacer.
- **Tarjetas**: radio 16 px, `--shadow-card`, sin título en la esquina. El contenido manda.
- **Estado de un envío**: avatar + `estado_texto` en Bricolage + detalle en Figtree. Sin chip.
- **Monto**: DM Mono grande cuando es el dato principal (cotización, gasto del mes).
- **PIN**: 4 cajas grandes en DM Mono, teclado numérico, error que diga los intentos que quedan.
- **Listas**: filas aireadas, código en DM Mono, frase de estado; nada de tablas densas para el negocio.
- **Paradas (origen → destino)**: dos puntos unidos por una línea, barrio en negrita y dirección debajo.
- **Vacío**: avatar `idle` + frase + acción.
- **Carga**: el avatar en `searching` o esqueletos suaves; nada de spinners genéricos a pantalla completa.

## 7. Mapas

- Google Maps con **Map ID** cuando hay clave (web: `VITE_GOOGLE_MAPS_API_KEY` + `VITE_GOOGLE_MAPS_MAP_ID`; móvil: `EXPO_PUBLIC_GOOGLE_MAPS_*`). Sin clave: Leaflet con teselas CARTO en la web y la polilínea de `docs/mocks/ruta-simulador-panama.json`. La demo nunca se bloquea por la clave.
- Estilo del Map ID (se crea en Google Cloud, guía en `docs/api-keys-setup.md` §1.3): base desaturada y clara sobre rubor `#FFF4F7`; en oscuro, base `#0B1224`; puntos de interés y tránsito apagados; agua suave; etiquetas de calles legibles.
- Ruta en magenta `#E8317F` (grosor 5–6 px); tramo recorrido más tenue. Origen y destino con la gota pequeña; entregado en jade.
- Routes API (`computeRoutes`) y Places API (New). Nunca Directions ni Places legacy.

## 8. Texto

- Español de Panamá, de **tú**. «Celular», «envío», «repartidor», «correo», «enlace». Nunca «usted», «vosotros», «ordenador», «móvil» en el copy, ni el verbo «coger».
- Frases cortas, cálidas, directas. Errores que digan qué pasó y qué hacer: «Esa dirección queda fuera de la zona. Prueba con otra dentro de 15 km.»
- Fechas y horas en hora de Panamá.

## 9. Antes de abrir un PR que se ve

- [ ] Ninguna regla de la sección 1 se rompe.
- [ ] Modo claro y oscuro revisados.
- [ ] Probado en ancho de celular.
- [ ] Capturas en el PR.
- [ ] Contraste AA en texto y botones.
