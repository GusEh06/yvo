import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@fontsource-variable/outfit/wght.css'

import { App } from '@/App'
import '@/index.css'

const root = document.getElementById('root')
if (!root) throw new Error('No está el contenedor de la aplicación.')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
