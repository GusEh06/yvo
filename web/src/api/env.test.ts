import { describe, expect, it } from 'vitest'

import { toWebsocketBase } from '@/api/env'

describe('toWebsocketBase', () => {
  it('cambia el protocolo y conserva la ruta base', () => {
    expect(toWebsocketBase('https://host/yvo')).toBe('wss://host/yvo')
    expect(toWebsocketBase('https://host/yvo/')).toBe('wss://host/yvo')
    expect(toWebsocketBase('http://localhost:3000')).toBe('ws://localhost:3000')
  })
})
