import { describe, expect, it } from 'vitest'
import { addPayment, markLeft, toggleAbsent, type StudioData } from '../rules'
import { createStore } from '../state/store'
import { emptyData } from './empty'
import { localRepository } from './localStorage'
import { applyChanges, diff } from './repository'
import { seed, SEED_TODAY as T } from './seed'
import { validate } from './validate'

function fakeStorage(full = { value: false }) {
  const map = new Map<string, string>()
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { if (full.value) throw new Error('Storage is full.'); map.set(k, v) } }
}
/** Row order carries no meaning, so compare without it. */
const sorted = (d: StudioData) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Array.isArray(v) ? v.map((r) => JSON.stringify(r)).sort() : v]))

describe('unique checks', () => {
  it('refuses a second row for the same class, term or credit', () => {
    const d = seed()
    expect(() => validate({ ...d, attendance: [...d.attendance, d.attendance[0]!] })).toThrow('attendance')
    expect(() => validate({ ...d, terms: [...d.terms, d.terms[0]!] })).toThrow('terms')
    const used = d.attendance.find((a) => a.creditKey)!
    const other = d.sessions.find((s) => !d.attendance.some((a) => a.sessionId === s.id && a.studentId === used.studentId))!
    expect(() => validate({ ...d, attendance: [...d.attendance, { ...used, sessionId: other.id }] })).toThrow('credit')
  })
  it('refuses part rupees', () => {
    const d = seed()
    expect(() => validate({ ...d, payments: [{ ...d.payments[0]!, amount: 10.5 }] })).toThrow('whole rupees')
  })
})

describe('changes', () => {
  it('go forward and back', () => {
    const a = seed()
    const b = markLeft(addPayment(toggleAbsent(a, 'b1', T, 's1'), 'x', 's2', 500, 'Cash', T), T, 's3')
    expect(sorted(applyChanges(a, diff(a, b)))).toEqual(sorted(b))
    expect(sorted(applyChanges(b, diff(b, a)))).toEqual(sorted(a))
  })
})

describe('the store', () => {
  it('saves, reloads and undoes', async () => {
    const storage = fakeStorage()
    const store = await createStore(localRepository('k', storage), T, seed)
    store.act('Paid', (d) => addPayment(d, 'x', 's2', 3000, 'UPI', T))
    await store.saved()
    expect((await createStore(localRepository('k', storage), T, seed)).get().book.ledger('s2').balance).toBe(0)
    store.undo()
    await store.saved()
    expect((await localRepository('k', storage).load())!.payments).toHaveLength(29)
    expect(store.get().book.ledger('s2').balance).toBe(3000)
  })
  it('opens new terms when the month turns, and undoes a jump in date', async () => {
    const store = await createStore(localRepository('k', fakeStorage()), T, seed)
    store.act('Jump', (d) => d, '2027-02-01')
    expect(store.get().book.data.terms).toHaveLength(64)
    store.undo()
    expect([store.get().book.today, store.get().book.data.terms.length]).toEqual([T, 32])
  })
  it('puts the screen back and says so when saving fails', async () => {
    const full = { value: false }
    const store = await createStore(localRepository('k', fakeStorage(full)), T, seed)
    full.value = true
    store.act('Paid', (d) => addPayment(d, 'x', 's2', 3000, 'UPI', T))
    await store.saved()
    expect(store.get().book.ledger('s2').balance).toBe(3000)
    expect(store.get().toast).toMatchObject({ text: 'Not saved. Storage is full.', canUndo: false })
  })
  it('does not overwrite records it cannot read', async () => {
    const storage = fakeStorage()
    storage.setItem('k', '{"settings":{}}')
    await expect(createStore(localRepository('k', storage), T, () => emptyData('2027-01'))).rejects.toThrow('incomplete')
    expect(storage.getItem('k')).toBe('{"settings":{}}')
  })
})
