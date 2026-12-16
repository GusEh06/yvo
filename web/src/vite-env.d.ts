/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  /** "true" usa mocks. "false" llama al API. Si falta, el cliente usa mocks. */
  readonly VITE_USE_MOCKS?: string
  readonly VITE_GOOGLE_MAPS_API_KEY?: string
  readonly VITE_GOOGLE_MAPS_MAP_ID?: string
  /** true cuando docs/maps/estilo-marca.json ya está asociado al Map ID. */
  readonly VITE_GOOGLE_MAPS_ESTILO_LISTO?: string
  readonly VITE_STRIPE_PUBLISHABLE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
