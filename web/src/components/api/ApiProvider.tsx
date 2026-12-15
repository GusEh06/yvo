import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import { loadApi } from '@/api'
import type { YvoApi } from '@/api/types'
import { YvoAvatar } from '@/brand/avatar/YvoAvatar'
import { useTheme } from '@/components/theme/ThemeProvider'

const ApiContext = createContext<YvoApi | null>(null)

export function ApiProvider({ children }: { children: ReactNode }) {
  const [client, setClient] = useState<YvoApi | null>(null)
  const [fallo, setFallo] = useState(false)
  const { theme } = useTheme()

  useEffect(() => {
    let live = true
    loadApi()
      .then((next) => {
        if (live) setClient(next)
      })
      .catch(() => {
        if (live) setFallo(true)
      })
    return () => {
      live = false
    }
  }, [])

  if (!client) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-5 text-center" role={fallo ? 'alert' : 'status'}>
        <YvoAvatar state={fallo ? 'idle' : 'searching'} theme={theme} size={96} />
        <p className="text-xl">{fallo ? 'No pudimos abrir Yvo. Recarga la página y prueba otra vez.' : 'Un momento.'}</p>
      </div>
    )
  }

  return <ApiContext.Provider value={client}>{children}</ApiContext.Provider>
}

export function useApi() {
  const client = useContext(ApiContext)
  if (!client) throw new Error('useApi tiene que usarse dentro de ApiProvider.')
  return client
}
