import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { sample } from '../data/sample'
import { seed, SEED_TODAY as T } from '../data/seed'
import { supabaseRepository } from '../data/supabase'
import { OWNER, testDatabase } from '../data/testDatabase'
import {
  addStudent, addPayment, changeBillingStart, changeRules, editStudent, lend, recordPayment, returnPieces, saveAttendance, toggleAbsent, type ISODate, type StudioData,
} from '../rules'
import { emptyData } from '../data/empty'
import { createStore, loansAre, type Store } from './store'

let base: Awaited<ReturnType<typeof testDatabase>>
beforeAll(async () => { base = await testDatabase() }, 30_000)
beforeEach(() => base.reset())

/** One of the owner's devices, with live updates unless told otherwise. */
async function device({ live = true, today = T as ISODate, fresh = seed as () => StudioData } = {}) {
  const api = base.device(OWNER)
  const repo = supabaseRepository(api)
  const store = await createStore(repo, today, fresh)
  if (live) repo.subscribe(() => void store.reload())
  return { api, store }
}
const settled = async (...stores: Store[]) => { for (let i = 0; i < 4; i++) for (const s of stores) await s.saved() }
const pay = (store: Store, id: string, student: string, amount = 100) => store.act('Paid', (d, today) => recordPayment(d, today, id, student, { amount, mode: 'UPI', paidOn: T }))
const phone = (store: Store, value: string) => store.act('Saved', (d) => editStudent(d, 's1', { phone: value }))
const toast = (s: Store) => s.get().toast?.text ?? ''
const numbers = (s: Store) => Object.fromEntries(s.get().book.data.payments.slice(29).map((p) => [p.id, p.receiptNo]))

describe('two devices', () => {
  it('both record a payment at once: both are saved, with their own receipt numbers', async () => {
    const [a, b] = [(await device()).store, (await device()).store]
    pay(a, 'pa', 's2')
    pay(b, 'pb', 's2')
    expect([...b.get().unconfirmed]).toEqual(['pb'])
    await settled(a, b)
    const n = numbers(a)
    expect(numbers(b)).toEqual(n)
    expect(Object.keys(n).sort()).toEqual(['pa', 'pb'])
    expect(Object.values(n).sort()).toEqual([30, 31])
    for (const s of [a, b]) {
      expect(s.get().book.ledger('s2').received).toBe(200)
      expect(s.get()).toMatchObject({ saving: false, unconfirmed: new Set(), toast: { text: 'Paid' } })
    }
  })
  it('keep up over many quick changes', async () => {
    const [a, b] = [(await device()).store, (await device()).store]
    for (let i = 0; i < 6; i++) { pay(a, `a${i}`, 's2'); pay(b, `b${i}`, 's3') }
    await settled(a, b)
    expect(Object.values(numbers(a)).sort()).toEqual(Array.from({ length: 12 }, (_, i) => 30 + i))
    expect(numbers(b)).toEqual(numbers(a))
  })
  it('see each other’s changes', async () => {
    const [a, b] = [(await device()).store, (await device()).store]
    phone(a, '111')
    await settled(a, b)
    expect(b.get().book.student('s1').phone).toBe('111')
  })
  it('change the same record: the second is refused, told, and shown the latest', async () => {
    const [a, b] = [(await device({ live: false })).store, (await device({ live: false })).store]
    phone(a, '111')
    await settled(a)
    phone(b, '222')
    await settled(b)
    expect(b.get().book.student('s1').phone).toBe('111')
    expect(toast(b)).toContain('Another device changed the same record first')
    expect(b.get().toast?.canUndo).toBe(false)
    await a.reload()
    expect(a.get().book.student('s1').phone).toBe('111')
  })
  it('make the same change: nothing to complain about', async () => {
    const [a, b] = [(await device({ live: false })).store, (await device({ live: false })).store]
    for (const s of [a, b]) { s.act('Saved', (d) => toggleAbsent(d, 'b1', T, 's1')); await settled(s) }
    expect(toast(b)).toBe('Saved')
    expect(b.get().book.isAbsent('b1', T, 's1')).toBe(true)
  })
  it('open the same monthly terms without a clash, a duplicate or a message', async () => {
    const [a, b] = [(await device()).store, (await device()).store]
    a.setToday('2027-02-01')
    b.setToday('2027-02-01')
    await settled(a, b)
    for (const s of [a, b]) {
      expect(s.get().book.data.terms).toHaveLength(64)
      expect(s.get()).toMatchObject({ toast: null, saving: false })
    }
    expect((await base.db.query('select 1 from public.terms')).rows).toHaveLength(64)
  })
  it('change a rule on one and open terms on the other: the new terms follow the new rule', async () => {
    const [a, b] = [(await device({ live: false })).store, (await device({ live: false })).store]
    a.act('Fee', (d, today) => changeRules(d, today, { termFee: 3500 }))
    await settled(a)
    b.setToday('2027-02-01')
    pay(b, 'pb', 's2')
    await settled(b)
    expect(b.get().book.data.terms.filter((t) => t.billingMonth === '2027-02').every((t) => t.fee === 3500)).toBe(true)
    expect(numbers(b)).toEqual({ pb: 30 })
  })
  it('do not undo over the other’s change', async () => {
    const [a, b] = [(await device()).store, (await device()).store]
    phone(a, '111')
    await settled(a, b)
    phone(b, '222')
    await settled(a, b)
    a.undo()
    await settled(a, b)
    expect(toast(a)).toContain('Not undone')
    expect(a.get().book.student('s1').phone).toBe('222')
  })
  it('do not save a form that was open while the other changed the same student', async () => {
    const [a, b] = [(await device()).store, (await device()).store]
    const seen = b.get().book.data
    phone(a, '111')
    await settled(a, b)
    expect(b.act('Saved', (d) => editStudent(d, 's1', { name: 'Typed', phone: 'old' }), T, seen)).toBe(false)
    expect(toast(b)).toContain('while the form was open')
    expect(b.act('Saved', (d) => editStudent(d, 's4', { phone: '444' }), T, seen)).toBe(true)
    await settled(a, b)
    expect([a.get().book.student('s1').phone, a.get().book.student('s4').phone]).toEqual(['111', '444'])
  })
  it('undo a payment without giving its number out again', async () => {
    const [a, b] = [(await device()).store, (await device()).store]
    pay(a, 'pa', 's2')
    await settled(a, b)
    a.undo()
    await settled(a, b)
    pay(b, 'pb', 's2')
    await settled(a, b)
    expect(numbers(a)).toEqual({ pb: 31 })
  })
  it('do not mark a student the person never saw', async () => {
    const [a, b] = [(await device({ live: false })).store, (await device({ live: false })).store]
    a.act('Added', (d) => addStudent(d, { id: 'new', name: 'New', phone: '', joinDate: T, openingBalance: 0, openingCredits: 0 }, 'b1', 'enew'))
    await settled(a)
    b.act('Marked', (d, today) => saveAttendance(d, today, 'b1', T))
    await settled(b)
    expect(toast(b)).toContain('Not saved')
    expect(b.get().book.session('b1', T).marked).toBe(false)
  })
  it('do not move the billing start once the other has recorded a payment', async () => {
    const begin = () => addStudent({ ...seed(), students: [], enrolments: [], terms: [], payments: [], attendance: [], sessions: [], settings: emptyData('2027-01').settings },
      { id: 's2', name: 'New', phone: '', joinDate: '2026-01-01', openingBalance: 0, openingCredits: 0 }, 'b1', 'e')
    const [a, b] = [(await device({ live: false, fresh: begin })).store, (await device({ live: false })).store]
    pay(a, 'pa', 's2')
    await settled(a)
    b.act('Moved', (d, today) => changeBillingStart(d, today, '2027-02'))
    await settled(b)
    expect(toast(b)).toContain('a payment is recorded')
    expect(b.get().book.settings.billingStartMonth).toBe('2027-01')
  })
  it('lend the last piece at once: one succeeds, the other is told', async () => {
    const [a, b] = [(await device({ fresh: sample })).store, (await device({ fresh: sample })).store]
    const take = (s: Store, id: string, studentId: string) => s.act('Lent', (d, today) => lend(d, today, [{ id, itemId: 'i3', studentId, quantity: 2 }], { lentOn: T, dueOn: T, eventName: '' }))
    expect([take(a, 'x', 's1'), take(b, 'y', 's2')]).toEqual([true, true])
    await settled(a, b)
    const told = [a, b].filter((s) => toast(s).includes('Only 0 of Temple jewellery set can be lent now'))
    expect(told).toHaveLength(1)
    for (const s of [a, b]) {
      expect(s.get().book.lending().stock('i3').available).toBe(0)
      expect(s.get().book.data.loans.filter((l) => l.id === 'x' || l.id === 'y')).toHaveLength(1)
    }
  })
  it('only call a loan saved once the database has it, and keep the reason if it is refused', async () => {
    const [a, b] = [(await device({ fresh: sample, live: false })).store, (await device({ fresh: sample, live: false })).store]
    const take = (s: Store, id: string) => s.act('Lent', (d, today) => lend(d, today, [{ id, itemId: 'i3', studentId: 's1', quantity: 2 }], { lentOn: T, dueOn: T, eventName: '' }))
    const seen: string[] = []
    a.subscribe(() => seen.push(loansAre(['x'], a.get())))
    take(a, 'x')
    expect(loansAre(['x'], a.get())).toBe('saving')
    await settled(a)
    expect(loansAre(['x'], a.get())).toBe('saved')
    expect(seen).not.toContain('gone')
    // B still thinks two are free.
    const states: string[] = []
    b.subscribe(() => states.push(loansAre(['y'], b.get())))
    take(b, 'y')
    expect(loansAre(['y'], b.get())).toBe('saving')
    await settled(b)
    expect(loansAre(['y'], b.get())).toBe('gone')
    expect(states).not.toContain('saved')
    b.dismiss(b.get().toast!.id)
    expect(b.get()).toMatchObject({ toast: null, problem: expect.stringContaining('Only 0 of Temple jewellery set') as string })
    // The next change clears the reason, and undoing a loan isn't a refusal.
    b.act('Lent', (d, today) => lend(d, today, [{ id: 'z', itemId: 'i6', studentId: 's1', quantity: 1 }], { lentOn: T, dueOn: T, eventName: '' }))
    expect(b.get().problem).toBeNull()
    await settled(b)
    b.undo()
    await settled(b)
    expect([loansAre(['z'], b.get()), b.get().problem]).toEqual(['gone', null])
  })
  it('return the same piece at once: it only comes back once', async () => {
    const [a, b] = [(await device({ fresh: sample })).store, (await device({ fresh: sample })).store]
    const back = (s: Store, id: string) => s.act('Back', (d, today) => returnPieces(d, today, today, [{ id, loanId: 'l4', quantity: 1, condition: 'good', note: '', fine: null }]))
    back(a, 'x')
    back(b, 'y')
    await settled(a, b)
    expect([a, b].filter((s) => toast(s).includes('More pieces'))).toHaveLength(1)
    expect(a.get().book.lending().loan('l4')!.returns).toHaveLength(1)
  })
  it('do not undo a return once the other has lent the piece again', async () => {
    const [a, b] = [(await device({ fresh: sample })).store, (await device({ fresh: sample })).store]
    a.act('Back', (d, today) => returnPieces(d, today, today, [{ id: 'x', loanId: 'l13', quantity: 1, condition: 'good', note: '', fine: null }]))
    await settled(a, b)
    b.act('Lent', (d, today) => lend(d, today, [{ id: 'y', itemId: 'i3', studentId: 's1', quantity: 3 }], { lentOn: T, dueOn: T, eventName: '' }))
    await settled(a, b)
    a.undo()
    await settled(a, b)
    expect(toast(a)).toContain('Not undone. There aren’t enough of Temple jewellery set')
  })
  it('refuse a restore over records that have just changed', async () => {
    const [a, b] = [(await device({ live: false })).store, (await device({ live: false })).store]
    pay(a, 'pa', 's2')
    await settled(a)
    await expect(b.replace(seed(), 'Restored')).rejects.toThrow('Another device')
    await settled(b)
    expect(numbers(b)).toEqual({ pa: 30 })
    const { expected, saved } = await b.replace(seed(), 'Restored')
    expect(saved).toEqual(expected)
    expect(b.get().book.settings.nextReceiptNo).toBe(31)
  })
})

describe('losing the connection', () => {
  it('goes back to the last saved records, says so, and allows looking only', async () => {
    const { api, store } = await device()
    api.down = true
    pay(store, 'x', 's2')
    await settled(store)
    expect(store.get()).toMatchObject({ online: false, unconfirmed: new Set() })
    expect(store.get().book.data.payments).toHaveLength(29)
    expect(toast(store)).toContain('Couldn’t confirm')
    expect(pay(store, 'y', 's2')).toBe(false)
    expect(toast(store)).toContain('offline')
    api.down = false
    await store.reload()
    expect(store.get()).toMatchObject({ online: true, saving: false })
    expect(toast(store)).toContain('was not saved')
    pay(store, 'z', 's2')
    await settled(store)
    expect(Object.keys(numbers(store))).toEqual(['z'])
  })
  it('finds out when a save went through but the answer was lost', async () => {
    const { api, store } = await device({ live: false })
    api.loseAnswer = true
    pay(store, 'x', 's2')
    await settled(store)
    expect(toast(store)).toContain('The last change was saved')
    expect(numbers(store)).toEqual({ x: 30 })
    expect(store.get()).toMatchObject({ online: true, saving: false, unconfirmed: new Set() })
  })
  it('refuses a save that turns up late, after saying it wasn’t saved', async () => {
    const { api, store } = await device({ live: false })
    const call = api.call
    let late: (() => Promise<unknown>) | null = null
    api.call = async (...a) => {
      if (late) return call(...a)
      late = () => call(...a)
      const was = api.down
      api.down = true
      try { return await call(...a) } finally { api.down = was }
    }
    pay(store, 'x', 's2')
    await settled(store)
    expect(toast(store)).toContain('was not saved')
    await expect(late!()).rejects.toThrow('Another device')
  })
  it('stays on the records as saved when a save is refused and the reload fails too', async () => {
    const { api, store } = await device({ live: false })
    const settings = api.settings
    api.call = async () => { api.settings = async () => { throw new Error('No.') }; throw new Error('Refused.') }
    pay(store, 'x', 's2')
    await settled(store)
    expect(toast(store)).toBe('Not saved. Refused.')
    expect(store.get().book.data.payments).toHaveLength(29)
    api.settings = settings
  })
  it('opens terms once connected, if the month turned while offline', async () => {
    const { api, store } = await device()
    api.down = true
    await store.reload()
    store.setToday('2027-02-01')
    expect(store.get().book.currentMonth).toBe('2027-02')
    api.down = false
    await store.reload()
    expect((await base.db.query('select 1 from public.terms')).rows).toHaveLength(64)
  })
})

it('numbers from this browser when there is no database', () => {
  expect(addPayment(seed(), 'x', 's2', 1, 'UPI', T).payments.at(-1)!.receiptNo).toBe(30)
})
