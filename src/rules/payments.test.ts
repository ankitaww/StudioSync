import { describe, expect, it } from 'vitest'
import { localRepository } from '../data/localStorage'
import { seed, SEED_TODAY as T } from '../data/seed'
import { validate } from '../data/validate'
import { receiptOf, receiptText } from '../receipt'
import { createStore } from '../state/store'
import { changeRules, correctPayment, createBook, recordPayment, setInstituteName, settle, type StudioData } from '.'

const at = (data: StudioData, today = T) => {
  const settled = settle(data, today)
  validate(settled)
  return createBook(settled, today)
}
const id = (name: string) => seed().students.find((s) => s.name === name)!.id
const upi = (amount: number, paidOn = T) => ({ amount, mode: 'UPI' as const, paidOn })
const payment = (d: StudioData, no: number) => d.payments.find((p) => p.receiptNo === no)!

describe('receipt numbers', () => {
  it('follow the date for payments made before they existed', () => {
    const { payments } = seed()
    const dates = [...payments].sort((a, b) => a.receiptNo - b.receiptNo).map((p) => p.paidOn)
    expect(dates).toEqual([...dates].sort())
    expect(payments.map((p) => p.receiptNo).sort((a, b) => a - b)).toEqual(Array.from({ length: 29 }, (_, i) => i + 1))
  })
  it('are not reused after undo, or after restoring older records', async () => {
    const map = new Map<string, string>()
    const repo = localRepository('k', { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) })
    const store = await createStore(repo, T, seed)
    const pay = (key: string) => store.act('Paid', (d, today) => recordPayment(d, today, key, id('Diya K'), upi(100)))
    pay('a')
    store.undo()
    pay('b')
    expect(store.get().book.data.payments.at(-1)!.receiptNo).toBe(31)
    await store.replace(seed(), 'Restored')
    pay('c')
    await store.saved()
    expect((await repo.load())!.payments.at(-1)!.receiptNo).toBe(32)
  })
  it('are refused twice', () => {
    const d = seed()
    d.payments[1]!.receiptNo = d.payments[0]!.receiptNo
    expect(() => validate(d)).toThrow('receipt number')
  })
})

describe('correcting a payment', () => {
  const charvi = id('Charvi M')
  const old = seed().payments.find((p) => p.studentId === charvi)!
  it('voids the old one and records the new one in one step', () => {
    const book = at(correctPayment(seed(), T, old.id, 'Typed ₹1,500 for ₹3,000', { id: 'x', ...upi(3000, '2027-01-05') }))
    expect(book.ledger(charvi)).toMatchObject({ received: 3000, balance: 0 })
    expect(book.paymentsOf(charvi).map((p) => [p.receiptNo, p.voidedOn])).toContainEqual([old.receiptNo, T])
    expect(book.feeTotals('2027-01')).toMatchObject({ due: 10500, upi: 68250, cash: 16500 })
  })
  it('can void without a replacement, once, with a reason', () => {
    const data = correctPayment(seed(), T, old.id, 'Wrong student', null)
    expect(at(data).ledger(charvi)).toMatchObject({ received: 0, balance: 3000 })
    expect(() => correctPayment(data, T, old.id, 'Again', null)).toThrow('already voided')
    expect(() => correctPayment(seed(), T, old.id, ' ', null)).toThrow('why')
  })
  it('refuses a future date', () => {
    expect(() => recordPayment(seed(), T, 'x', charvi, upi(10, '2027-01-19'))).toThrow('future')
  })
})

describe('a receipt', () => {
  it('shows the balance at that time, not now', () => {
    const vihaan = id('Vihaan S')
    const data = setInstituteName(recordPayment(seed(), T, 'x', vihaan, upi(1000)), ' Nritya ')
    const book = at(data, '2027-02-03')
    expect(book.balanceAfter(payment(data, 30))).toBe(500)
    expect(book.balanceAfter(data.payments.find((p) => p.studentId === vihaan)!)).toBe(1500)
    expect(receiptText(receiptOf(book, payment(data, 30)))).toBe('Nritya\nPayment receipt No. 30\nAmount: ₹1,000\nDate: 18 January 2027\nStudent: Vihaan S\nPaid by: UPI\nBalance left: ₹500')
  })
  it('shows money paid ahead', () => {
    const data = recordPayment(seed(), T, 'x', id('Kavya J'), upi(200))
    expect(receiptOf(at(data), payment(data, 30)).rows.at(-1)).toEqual(['Paid ahead', '₹200'])
  })
  it('is worked out again if that month’s bill changes', () => {
    const data = changeRules(recordPayment(seed(), T, 'x', id('Diya K'), upi(1000)), T, { termFee: 3500 })
    expect(at(data).balanceAfter(payment(data, 30))).toBe(2500)
  })
})
