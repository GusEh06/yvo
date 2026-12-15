import { BrowserRouter, Route, Routes } from 'react-router-dom'

import { ApiProvider } from '@/components/api/ApiProvider'
import { AppShell } from '@/components/layout/AppShell'
import { ThemeProvider } from '@/components/theme/ThemeProvider'
import { HomePage } from '@/pages/HomePage'
import { NegocioPage } from '@/pages/NegocioPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { SoportePage } from '@/pages/SoportePage'

export function App() {
  return (
    <ThemeProvider>
      <ApiProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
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
