# Yvo · identidad de marca (Magenta tropical)

- logo/      SVG + PNG. Recomendado: concepto A "Punto vivo" (yvo-a-*). B y C son conceptos descartados.
- tokens/    yvo-tokens.css (variables, shadcn/ui), index.css (Tailwind v4), tailwind.heroui.config.ts
- ui/        tracking.html (pantalla de seguimiento animable con #t=segundos&theme=dark) y capturas
- motion/    yvo-tracking-demo.mp4
- boards/    tableros usados en la guía
- src/       scripts que generan todo (build_logos.py, render.py, boards*.py) y el .canvas.tsx de la guía

## v2 (14 dic 2026)
- Logo D (recomendado, C de respaldo): logo/yvo-d-* (wordmark, symbol, icon, expr-*, animados).
- Modo oscuro azul noche (#0B1224): tokens/yvo-tokens.css, tailwind.heroui.config.ts. La berenjena solo queda como texto sobre claro y tinta del logo. --radius: .75rem.
- ui/dashboard-light|dark (panel de negocio), ui/tracking.html (JS por hash #t=segundos&theme=dark).
- boards/ regenerados con src/boards4-6.py; motion/ con yvo-d-comportamiento.mp4 y yvo-tracking-demo.mp4.
- Pagina: src/yvo-guide.canvas.tsx

## v3 (14 dic 2026)
- Wordmark: la "y" redibujada (src/build_logo_d.py, Y_PTS). Variantes regeneradas, incluida yvo-d-wordmark-animated(-dark).svg.
- Avatar vivo con 6 estados: avatar/ (YvoAvatar.tsx, yvo-avatar.css, svg/, demo.html). Se genera con src/build_avatar.py.
- Clip de estados: motion/yvo-d-estados.mp4 (src/avatar_video.py). Tableros: boards/avatar-estados*.png (src/avatar_boards.py).
