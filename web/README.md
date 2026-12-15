# Web

Cliente de Asiscode 2. Todavía no hay aplicación en esta rama.

Stack, cuando se arme: React, Vite y shadcn/ui. Persona, negocio, soporte, admin y la página pública `/r/:token`.

```bash
cd web
npm install
npm run dev
```

`VITE_USE_MOCKS=true` es el defecto: la UI lee [docs/mocks/](../docs/mocks/README.md) y no llama a la API. Las claves, si más adelante hacen falta, están en [docs/api-keys-setup.md](../docs/api-keys-setup.md). El contrato es [specs/api.md](../specs/api.md).
