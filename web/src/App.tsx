import { BrowserRouter, Route, Routes } from 'react-router-dom'

import { ApiProvider } from '@/components/api/ApiProvider'
import { AppShell } from '@/components/layout/AppShell'
import { ThemeProvider } from '@/components/theme/ThemeProvider'
import { EnvioPage } from '@/pages/EnvioPage'
import { EnviarPage } from '@/pages/EnviarPage'
import { HomePage } from '@/pages/HomePage'
import { NegocioPage } from '@/pages/NegocioPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { SeguimientoPage } from '@/pages/SeguimientoPage'
import { SoportePage } from '@/pages/SoportePage'

export function App() {
  return (
    <ThemeProvider>
      <ApiProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
            <Route path="enviar" element={<EnviarPage />} />
            <Route path="envios/:envioId" element={<EnvioPage />} />
            <Route path="r/:token" element={<SeguimientoPage />} />
            <Route path="seguimiento/:token" element={<SeguimientoPage />} />
            <Route path="persona" element={<HomePage />} />
            <Route path="negocio" element={<NegocioPage />} />
            <Route path="soporte" element={<SoportePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
      </ApiProvider>
    </ThemeProvider>
  )
}
