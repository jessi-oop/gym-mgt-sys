const encoder = new TextEncoder()

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function newPinSalt() {
  return hex(crypto.getRandomValues(new Uint8Array(16)))
}

export function isPin(pin: string) {
  return /^\d{4}$/.test(pin)
}

export async function hashPin(saltHex: string, pin: string) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(saltHex + pin))
  return hex(new Uint8Array(digest))
}

export function pinHashesEqual(actual: string, expected: string) {
  const a = encoder.encode(actual)
  const b = encoder.encode(expected)
  return a.length === b.length && crypto.subtle.timingSafeEqual(a, b)
}
