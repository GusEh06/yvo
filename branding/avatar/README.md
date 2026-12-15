# Yvo · avatar D (SVG + CSS, y componente React)

Un solo CSS (yvo-avatar.css) anima todos los estados. El estado se elige con data-state en el <svg class="yvo-avatar">.

| state | cuándo |
|---|---|
| searching | buscando repartidor |
| enRoute | en camino |
| near | llegando |
| delayed | retraso |
| delivered | entregado |
| idle | reposo / vacío |

## React
    import { YvoAvatar } from "./avatar/YvoAvatar";
    <YvoAvatar state="enRoute" size={96} />
    <YvoAvatar state="delivered" theme="dark" />
Props: state, theme ("light" | "dark"), size, label, paused, className, style.
Cambiar state reinicia la reacción de entrada de ese estado y transiciona el color en 320 ms.

## SVG autocontenido
svg/yvo-avatar-<estado>.svg y -dark.svg llevan el CSS adentro; sirven en <img>, en CSS background o inline.
yvo-avatar.svg es la versión en camino. demo.html muestra todos los estados con botones.

## Notas
- Usa @property (Chrome 85+, Safari 16.4+, Firefox 128+) para animar mirada y párpados. En un navegador sin soporte la mirada salta sin suavizar, pero todo funciona.
- prefers-reduced-motion apaga todas las animaciones y deja la pose de cada estado.
- data-paused="true" (o paused en React) congela la animación.
- Se regenera con src/build_avatar.py.
