import { describe, expect, it } from 'vitest'
import { seed } from './data/seed'
import { whatsappLink, whatsappNumber } from './whatsapp'

describe('WhatsApp numbers', () => {
  it('treats Indian mobiles as +91, however they are written', () => {
    for (const p of ['9876543210', '98765 43210', '098765-43210', '+91 98765 43210', '919876543210', ' (+91) 98765 43210'.replace('(+91)', '+91')])
      expect(whatsappNumber(p)).toEqual({ number: '919876543210' })
  })
  it('accepts another country only with its code', () => {
    expect(whatsappNumber('+44 7700 900123')).toEqual({ number: '447700900123' })
    expect(whatsappNumber('447700900123')).toHaveProperty('problem')
  })
  it('refuses the rest, and says why', () => {
    for (const p of ['5876543210', '98765', '9876543210 / 9876543211', 'ask Priya', '+91 12345 67890', '+9198765']) expect(whatsappNumber(p)).toHaveProperty('problem')
    expect(whatsappNumber(' ')).toEqual({ problem: 'No phone number is saved.' })
  })
  it('never opens a chat for a sample student', () => {
    for (const s of seed().students) expect(whatsappNumber(s.phone)).toHaveProperty('problem')
  })
  it('encodes the message', () => {
    expect(whatsappLink('919876543210', 'Fee & ₹500\n50%')).toBe('https://wa.me/919876543210?text=Fee%20%26%20%E2%82%B9500%0A50%25')
  })
})
