import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import { loadApi } from '@/api'
import type { YvoApi } from '@/api/types'

const ApiContext = createContext<YvoApi | null>(null)

export function ApiProvider({ children }: { children: ReactNode }) {
  const [client, setClient] = useState<YvoApi | null>(null)

  useEffect(() => {
    let live = true
    loadApi()
      .then((next) => {
        if (live) setClient(next)
      })
      .catch(() => {
        if (live) setClient(null)
      })
    return () => {
      live = false
    }
  }, [])

  if (!client) {
    return <p className="px-5 py-16 text-xl">Un momento.</p>
  }

  return <ApiContext.Provider value={client}>{children}</ApiContext.Provider>
}

export function useApi() {
  const client = useContext(ApiContext)
  if (!client) throw new Error('useApi tiene que usarse dentro de ApiProvider.')
  return client
}
