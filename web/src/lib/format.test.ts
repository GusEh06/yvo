import { describe, expect, it } from 'vitest'

import { formatMoney, isPanamaMobile, nextTrackingCode, normalizeCode } from '@/lib/format'

describe('formatMoney', () => {
  it('usa balboas con dos decimales', () => {
    expect(formatMoney(3.5)).toBe('B/. 3.50')
    expect(formatMoney(1234.5)).toBe('B/. 1,234.50')
  })
})

describe('isPanamaMobile', () => {
  it('acepta un celular de 8 dígitos que empieza con 6', () => {
    expect(isPanamaMobile('6234-8810')).toBe(true)
    expect(isPanamaMobile('62348810')).toBe(true)
  })

  it('rechaza fijos y números cortos', () => {
    expect(isPanamaMobile('51234567')).toBe(false)
    expect(isPanamaMobile('6234881')).toBe(false)
  })
})

describe('normalizeCode', () => {
  it('acepta el código con o sin prefijo', () => {
    expect(normalizeCode('yvo 1048')).toBe('YVO-1048')
    expect(normalizeCode('1048')).toBe('YVO-1048')
    expect(normalizeCode('YVO-1048')).toBe('YVO-1048')
  })

  it('rechaza un código de más de cuatro dígitos', () => {
    expect(normalizeCode('YVO-12345')).toBeNull()
  })
})

describe('nextTrackingCode', () => {
  it('sigue la secuencia de cuatro dígitos', () => {
    expect(nextTrackingCode(['YVO-1048', 'YVO-2219'])).toBe('YVO-2220')
  })

  it('no genera un código que normalizeCode no pueda leer', () => {
    expect(() => nextTrackingCode(['YVO-9999'])).toThrow(/cuatro dígitos/)
  })
})
