import { BrowserRouter, Route, Routes } from 'react-router-dom'

import { ApiProvider } from '@/components/api/ApiProvider'
import { AppShell } from '@/components/layout/AppShell'
import { RutaProtegida } from '@/components/session/RutaProtegida'
import { SesionProvider } from '@/components/session/SesionProvider'
import { ThemeProvider } from '@/components/theme/ThemeProvider'
import { AdminPage } from '@/pages/AdminPage'
import { EntrarPage } from '@/pages/EntrarPage'
import { EnvioPage } from '@/pages/EnvioPage'
import { EnviarPage } from '@/pages/EnviarPage'
import { HomePage } from '@/pages/HomePage'
import { NegocioPage } from '@/pages/NegocioPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { RegistroPage } from '@/pages/RegistroPage'
import { RepartidorPage } from '@/pages/RepartidorPage'
import { SeguimientoPage } from '@/pages/SeguimientoPage'
import { SoportePage } from '@/pages/SoportePage'

export function App() {
  return (
    <ThemeProvider>
      <ApiProvider>
        <BrowserRouter>
          <SesionProvider>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<HomePage />} />
                <Route path="entrar" element={<EntrarPage />} />
                <Route path="registro" element={<RegistroPage />} />
                <Route path="r/:token" element={<SeguimientoPage />} />
                <Route path="seguimiento/:token" element={<SeguimientoPage />} />
                <Route
                  path="enviar"
                  element={
                    <RutaProtegida area="enviar">
                      <EnviarPage />
                    </RutaProtegida>
                  }
                />
                <Route
                  path="envios/:envioId"
                  element={
                    <RutaProtegida area="envios">
                      <EnvioPage />
                    </RutaProtegida>
                  }
                />
                <Route
                  path="negocio"
                  element={
                    <RutaProtegida area="negocio">
                      <NegocioPage />
                    </RutaProtegida>
                  }
                />
                <Route
                  path="soporte"
                  element={
                    <RutaProtegida area="soporte">
                      <SoportePage />
                    </RutaProtegida>
                  }
                />
                <Route
                  path="admin"
                  element={
                    <RutaProtegida area="admin">
                      <AdminPage />
                    </RutaProtegida>
                  }
                />
                <Route path="repartidor" element={<RepartidorPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </SesionProvider>
        </BrowserRouter>
      </ApiProvider>
    </ThemeProvider>
  )
}

