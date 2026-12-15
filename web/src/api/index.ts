import { usarMocks } from '@/api/env'
import type { YvoApi } from '@/api/types'

let pending: Promise<YvoApi> | null = null
let client: YvoApi | null = null

/**
 * El adaptador mock se importa solo si VITE_USE_MOCKS no es false.
 * Así el store no arranca ni escribe localStorage cuando el API es real.
 */
export function loadApi(): Promise<YvoApi> {
  if (client) return Promise.resolve(client)
  if (!pending) {
    pending = (
      usarMocks()
        ? import('@/api/mock/adapter').then((mod) => mod.createMockApi())
        : import('@/api/http/adapter').then((mod) => mod.createHttpApi())
    ).then((next) => {
      client = next
      return next
    })
  }
  return pending
}

export type { YvoApi } from '@/api/types'
