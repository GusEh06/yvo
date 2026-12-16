# Estilo de marca del mapa de Google

Los colores salen de `branding/ui/tracking.html`: tierra casi blanca con un toque cálido, calles blancas, agua jade suave, y puntos de interés y transporte apagados. La ruta y los marcadores no van en el estilo: los dibuja la web encima (lo recorrido sólido en magenta, lo que falta punteado, el origen naranja, la casita del destino y el avatar del repartidor).

| Archivo | Esquema |
|---|---|
| `estilo-marca.json` | Claro: tierra `#FAF7F8`, manzanas `#F3EEF0`, calles `#FFFFFF`, calles locales `#FDF0F5`, agua `#CDEEEA` |
| `estilo-marca-oscuro.json` | Oscuro: tierra `#101B36`, manzanas `#0D1630`, calles `#233360`, calles locales `#1A284C`, agua `#0E3C47` |

## Asociarlo al Map ID

1. En Google Cloud Console, abre **Google Maps Platform → Estilos de mapa** (Map Styles) y crea un estilo nuevo.
2. Elige **Importar JSON** y pega `estilo-marca.json`. Guarda y publica.
3. Si el estilo permite variante oscura, importa `estilo-marca-oscuro.json` como esquema oscuro; la web pide `colorScheme` oscuro con el tema oscuro.
4. En **Map Management**, abre el Map ID de `VITE_GOOGLE_MAPS_MAP_ID` (tipo JavaScript, vectorial) y asócialo a ese estilo.
5. Pon `VITE_GOOGLE_MAPS_ESTILO_LISTO=true` en `web/.env` (o como build arg de Docker) para quitar el tinte que la web pone mientras tanto.

Mientras el estilo no esté asociado, la web tiñe el mapa de Google con un filtro CSS (`.yvo-gmap-tinte` en `web/src/index.css`) con un tinte casi neutro. Es una aproximación: no apaga los puntos de interés.
