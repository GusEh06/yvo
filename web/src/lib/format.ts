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

export function formatWhen(iso: string) {
  return new Intl.DateTimeFormat('es-PA', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function formatMonth(date: Date) {
  return new Intl.DateTimeFormat('es-PA', {
    month: 'long',
    year: 'numeric',
  }).format(date)
}
