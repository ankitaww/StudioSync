/** The number in the form wa.me wants, or why there isn't one. */
export function whatsappNumber(phone: string): { number: string } | { problem: string } {
  const typed = phone.trim()
  if (!typed) return { problem: 'No phone number is saved.' }
  const bad = { problem: `${typed} isn’t a valid mobile number.` }
  if (!/^\+?[\d\s().-]+$/.test(typed)) return bad
  const digits = typed.replace(/\D/g, '')
  // Another country's number, only when written with its + code.
  if (typed.startsWith('+') && !digits.startsWith('91')) return /^[1-9]\d{8,14}$/.test(digits) ? { number: digits } : bad
  const mobile = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.length === 11 && digits.startsWith('0') ? digits.slice(1) : digits
  return /^[6-9]\d{9}$/.test(mobile) ? { number: `91${mobile}` } : bad
}

export const whatsappLink = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`
