import { usarMocks } from '@/api/env'
import { createHttpApi } from '@/api/http/adapter'
import { createMockApi } from '@/api/mock/adapter'
import type { YvoApi } from '@/api/types'

export function createApi(): YvoApi {
  if (usarMocks()) return createMockApi()
  return createHttpApi()
}

export const api = createApi()

export type { YvoApi } from '@/api/types'
