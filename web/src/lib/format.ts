export function formatMoney(amount: number) {
  const [whole, fraction] = amount.toFixed(2).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `B/. ${grouped}.${fraction}`
}

export function digitsOnly(value: string) {
  return value.replace(/\D/g, '')
}

export function formatPhone(value: string) {
  const digits = digitsOnly(value).slice(0, 8)
  if (digits.length <= 4) return digits
  return `${digits.slice(0, 4)}-${digits.slice(4)}`
}

export function isPanamaMobile(value: string) {
  return /^6\d{7}$/.test(digitsOnly(value))
}

export function normalizeCode(input: string) {
  const compact = input.trim().toUpperCase().replace(/\s+/g, '')
  const match = compact.match(/^(?:YVO-?)?(\d{4})$/)
  if (!match) return null
  return `YVO-${match[1]}`
}

/** El siguiente código público. Solo cuatro dígitos: si no, normalizeCode no lo encuentra. */
export function nextTrackingCode(existing: string[]) {
  const max = existing.reduce((best, code) => {
    const normalized = normalizeCode(code)
    if (!normalized) return best
    return Math.max(best, Number(normalized.slice(4)))
  }, 1000)
  const next = max + 1
  if (next > 9999) {
    throw new Error('No quedan códigos de cuatro dígitos.')
  }
  return `YVO-${next}`
}

export function formatWhen(iso: string) {
  return new Intl.DateTimeFormat('es-PA', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}

/** Día y hora en Panamá, por ejemplo «15 dic, 2:24 p. m.». */
export function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat('es-PA', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Panama',
  }).format(new Date(iso))
}

export function formatMonth(date: Date) {
  return new Intl.DateTimeFormat('es-PA', {
    month: 'long',
    year: 'numeric',
  }).format(date)
}
