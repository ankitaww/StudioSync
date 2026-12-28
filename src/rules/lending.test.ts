import { readSheet } from 'read-excel-file/node'
import write from 'write-excel-file/node'
import { describe, expect, it } from 'vitest'
import { makeBackup, readBackup } from '../data/backup'
import { emptyData } from '../data/empty'
import { sample } from '../data/sample'
import { seed, SEED_TODAY as T } from '../data/seed'
import { withoutLending } from '../data/testDatabase'
import { validate } from '../data/validate'
import { summarySheets } from '../summaryFile'
import {
  addItem, addStudent, cancelFine, changeDue, chargeFine, createBook, editItem, lend, markLeft, monthSummary, recordPayment, removeItem, resolveReturn, retireItem, returnPieces, settle, shortages,
  type Condition, type NewReturn, type StudioData,
} from '.'

const at = (data: StudioData, today = T) => { const s = settle(data, today); validate(s); return createBook(s, today) }
const base = () => addItem(seed(), 'saree', { name: 'Saree', category: 'Costume', quantity: 5, note: '', replacementCost: 900 })
const terms = { lentOn: '2027-01-10', dueOn: '2027-01-15', eventName: '' }
const give = (d: StudioData, id: string, student: string, quantity: number, t = terms, today = T) => lend(d, today, [{ id, itemId: 'saree', studentId: student, quantity }], t)
const back = (loanId: string, quantity: number, condition: Condition = 'good', more: Partial<NewReturn> = {}): NewReturn => ({ id: `r-${loanId}-${quantity}-${condition}`, loanId, quantity, condition, note: '', fine: null, ...more })
const stock = (d: StudioData) => at(d).lending().stock('saree')

describe('lending', () => {
  it('counts what is out and what is left', () => {
    expect(stock(give(base(), 'a', 's1', 3))).toEqual({ owned: 5, out: 3, unusable: 0, available: 2 })
  })
  it('allows a different quantity for each student, and saves all or nothing', () => {
    const rows = (n: number) => [{ id: 'a', itemId: 'saree', studentId: 's1', quantity: 3 }, { id: 'b', itemId: 'saree', studentId: 's2', quantity: n }]
    expect(stock(lend(base(), T, rows(2), terms)).available).toBe(0)
    expect(() => lend(base(), T, rows(3), terms)).toThrow('Only 5 of Saree')
    expect(shortages(base(), T, rows(4))).toMatchObject([{ wanted: 7, available: 5, short: 2 }])
  })
  it('throws when run again on records where the pieces are gone', () => {
    const change = (d: StudioData) => give(d, 'b', 's2', 3)
    expect(() => change(base())).not.toThrow()
    expect(() => change(give(base(), 'a', 's1', 3))).toThrow('Only 2 of Saree')
  })
  it('refuses bad dates, quantities, retired items and students who have left', () => {
    expect(() => give(base(), 'a', 's1', 1, { ...terms, lentOn: '2027-01-19', dueOn: '2027-01-20' })).toThrow('future')
    expect(() => give(base(), 'a', 's1', 1, { ...terms, dueOn: '2027-01-09' })).toThrow('before the lending date')
    for (const n of [0, -1, 1.5]) expect(() => give(base(), 'a', 's1', n)).toThrow('whole number')
    expect(() => give(retireItem(base(), 'saree', true), 'a', 's1', 1)).toThrow('retired')
    expect(() => give(markLeft(base(), T, 's1'), 'a', 's1', 1)).toThrow('has left')
    expect(() => lend(base(), T, [], terms)).toThrow('at least one')
  })
  it('works before billing starts, and never touches fees, credits or attendance', () => {
    const early = addStudent(addItem({ ...emptyData('2027-02'), batches: seed().batches }, 'saree', { name: 'Saree', category: 'Costume', quantity: 5, note: '', replacementCost: null }),
      { id: 'x', name: 'X', phone: '', joinDate: T, openingBalance: 0, openingCredits: 0 }, 'b1', 'e')
    expect(at(give(early, 'a', 'x', 1)).ledger('x').balance).toBe(0)
    const [before, after] = [at(base()), at(returnPieces(give(base(), 'a', 's1', 3), T, T, [back('a', 2, 'lost')]))]
    for (const s of before.data.students) expect(after.ledger(s.id)).toEqual(before.ledger(s.id))
    for (const table of ['attendance', 'terms', 'payments', 'sessions'] as const) expect(after.data[table]).toEqual(before.data[table])
  })
  it('knows what is late: from the day after the due date', () => {
    const d = give(base(), 'a', 's1', 2)
    const on = (day: string) => at(d, day).lending().loan('a')!
    expect([on('2027-01-15').overdue, on('2027-01-16').overdue, on('2027-01-18').daysLate]).toEqual([false, true, 3])
    expect(at(d, '2027-01-14').lending().dueSoon(on('2027-01-14'))).toBe(true)
    expect(at(changeDue(d, ['a'], '2027-01-20')).lending().piecesOverdue).toBe(0)
    expect(() => changeDue(d, ['a'], '2027-01-09')).toThrow('before the lending date')
  })
})

describe('returning', () => {
  const out = () => give(base(), 'a', 's1', 3)
  it('takes part returns, and counts one loan as late once', () => {
    let d = returnPieces(out(), T, '2027-01-14', [back('a', 1)])
    expect(at(d).lending().loan('a')).toMatchObject({ out: 2, closedOn: null, overdue: true })
    d = returnPieces(d, T, '2027-01-17', [back('a', 2)])
    const l = at(d).lending()
    expect(l.loan('a')).toMatchObject({ out: 0, closedOn: '2027-01-17', overdue: false, daysLate: 2 })
    expect([l.cameBackLate('s1'), l.pastFor('s1').length, l.holders.length]).toEqual([1, 1, 0])
  })
  it('refuses too many, too early or in the future', () => {
    expect(() => returnPieces(out(), T, T, [back('a', 4)])).toThrow('More pieces')
    expect(() => returnPieces(out(), T, T, [back('a', 2), back('a', 2, 'lost')])).toThrow('More pieces')
    expect(() => returnPieces(out(), T, '2027-01-09', [back('a', 1)])).toThrow('before the item was lent')
    expect(() => returnPieces(out(), T, '2027-01-19', [back('a', 1)])).toThrow('future')
  })
  it('keeps damaged and lost pieces unavailable until they are put right', () => {
    let d = returnPieces(out(), T, T, [back('a', 1), back('a', 1, 'lost'), back('a', 1, 'damaged')])
    expect(stock(d)).toEqual({ owned: 5, out: 0, unusable: 2, available: 3 })
    d = resolveReturn(d, T, 'r-a-1-lost', 1, T, false, 'x')
    expect(stock(d)).toEqual({ owned: 5, out: 0, unusable: 1, available: 4 })
    d = resolveReturn(d, T, 'r-a-1-damaged', 1, T, true, 'y')
    expect(stock(d)).toEqual({ owned: 4, out: 0, unusable: 0, available: 4 })
    expect(() => resolveReturn(d, T, 'r-a-1-damaged', 1, T, false, 'z')).toThrow('already')
  })
  it('splits a return when only some pieces are fixed, and the fine stays with the rest', () => {
    let d = returnPieces(out(), T, '2027-01-16', [back('a', 3, 'damaged', { fine: { id: 'f', amount: 300 } })])
    expect(() => resolveReturn(d, T, 'r-a-3-damaged', 4, T, false, 'x')).toThrow('between 1 and 3')
    expect(() => resolveReturn(d, T, 'r-a-3-damaged', 1, '2027-01-15', false, 'x')).toThrow('before the return')
    d = resolveReturn(d, T, 'r-a-3-damaged', 1, T, false, 'x')
    expect(stock(d)).toEqual({ owned: 5, out: 0, unusable: 2, available: 3 })
    expect(at(d).lending().fineFor('r-a-3-damaged')?.amount).toBe(300)
    expect(at(d).lending().fineFor('x')).toBeNull()
  })
  it('stops an undone return from bringing back a piece lent since', () => {
    const d = give(base(), 'a', 's1', 5)
    const lentAgain = give(returnPieces(d, T, T, [back('a', 5)]), 'b', 's2', 5)
    expect(() => validate({ ...lentAgain, loanReturns: [] })).toThrow('aren’t enough of Saree')
  })
})

describe('items', () => {
  it('can’t have fewer than are out or unusable', () => {
    const d = returnPieces(give(base(), 'a', 's1', 3), T, T, [back('a', 1, 'lost')])
    const details = { name: 'Saree', category: 'Costume' as const, note: '', replacementCost: null }
    expect(() => editItem(d, T, 'saree', { ...details, quantity: 2 })).toThrow('below 3')
    expect(stock(editItem(d, T, 'saree', { ...details, quantity: 3 })).available).toBe(0)
  })
  it('can be deleted only if never lent, and take returns when retired', () => {
    expect(removeItem(base(), 'saree').items).toHaveLength(0)
    const d = give(base(), 'a', 's1', 1)
    expect(() => removeItem(d, 'saree')).toThrow('retired but not deleted')
    expect(stock(returnPieces(retireItem(d, 'saree', true), T, T, [back('a', 1)])).available).toBe(5)
  })
})

describe('a student leaving', () => {
  it('keeps their loans open', () => {
    expect(at(markLeft(give(base(), 'a', 's1', 1), T, 's1')).lending().openFor('s1')).toHaveLength(1)
  })
  it('can’t be removed before their first day once they have borrowed', () => {
    const d = addStudent(base(), { id: 'n', name: 'N', phone: '', joinDate: '2027-01-25', openingBalance: 0, openingCredits: 0 }, 'b1', 'en')
    expect(() => markLeft(give(d, 'a', 'n', 1), T, 'n')).toThrow('been lent items')
  })
})

describe('fines', () => {
  const fined = (amount = 500) => returnPieces(give(base(), 'a', 's1', 1), T, T, [back('a', 1, 'lost', { fine: { id: 'f', amount } })])
  const was = at(seed()).ledger('s1')
  it('are owed apart from the fee', () => {
    const l = at(fined()).ledger('s1')
    expect(l).toMatchObject({ charge: was.charge, fines: 500, total: was.total + 500, balance: was.balance + 500 })
    expect(at(fined()).feeTotals('2027-01').due).toBe(12500)
  })
  it('carry over, are paid like anything else, and show on the receipt balance', () => {
    const next = at(fined(), '2027-02-01').ledger('s1')
    expect(next).toMatchObject({ opening: 500, fines: 0, charge: 3000, balance: 3500 })
    const book = at(recordPayment(fined(), T, 'p', 's1', { amount: 200, mode: 'Cash', paidOn: T }))
    expect(book.ledger('s1').balance).toBe(300)
    expect(book.balanceAfter(book.data.payments.at(-1)!)).toBe(300)
  })
  it('stay apart in what is still due: payments clear the oldest charge first', () => {
    const s2 = returnPieces(give(base(), 'a', 's2', 1), T, T, [back('a', 1, 'lost', { fine: { id: 'f', amount: 500 } })])
    const paid = (amount: number) => at(recordPayment(s2, T, 'p', 's2', { amount, mode: 'Cash', paidOn: T })).ledger('s2')
    expect(at(s2).ledger('s2')).toMatchObject({ balance: 3500, finesDue: 500 })
    expect(paid(1000)).toMatchObject({ balance: 2500, finesDue: 500 })
    expect(paid(3200)).toMatchObject({ balance: 300, finesDue: 300 })
    expect(at(s2, '2027-02-01').ledger('s2')).toMatchObject({ balance: 6500, finesDue: 500 })
    // The fine is older than February's fee, so it is cleared first.
    const feb = recordPayment(settle(s2, '2027-02-01'), '2027-02-01', 'p', 's2', { amount: 3500, mode: 'Cash', paidOn: '2027-02-01' })
    expect(at(feb, '2027-02-01').ledger('s2')).toMatchObject({ balance: 3000, finesDue: 0 })
  })
  it('stop counting when cancelled, and a paid one becomes money ahead', () => {
    const paid = recordPayment(fined(), T, 'p', 's1', { amount: 500, mode: 'UPI', paidOn: T })
    expect(at(cancelFine(paid, T, 'f', 'Found')).ledger('s1')).toMatchObject({ fines: 0, balance: 0, ahead: 500 })
    expect(() => cancelFine(paid, T, 'f', ' ')).toThrow('why')
    expect(() => cancelFine(cancelFine(paid, T, 'f', 'x'), T, 'f', 'x')).toThrow('already')
  })
  it('are only for damaged or lost pieces, one at a time', () => {
    expect(() => chargeFine(fined(), T, 'g', 'r-a-1-lost', 10)).toThrow('already a fine')
    expect(chargeFine(cancelFine(fined(), T, 'f', 'x'), T, 'g', 'r-a-1-lost', 10).fines).toHaveLength(2)
    const good = returnPieces(give(base(), 'a', 's1', 1), T, T, [back('a', 1)])
    expect(() => chargeFine(good, T, 'g', 'r-a-1-good', 10)).toThrow('damaged or lost')
    expect(() => fined(0.5)).toThrow('whole rupees')
  })
  it('stay out of billing and still add up in the summary', () => {
    const book = at(sample(), '2027-02-10')
    for (const month of ['2027-01', '2027-02']) {
      const s = monthSummary(book, month)
      expect(s.carriedIn + s.billed + s.fines - s.aheadBefore - s.upi - s.cash).toBe(s.due - s.ahead)
    }
    expect(monthSummary(book, '2027-01')).toMatchObject({ billed: 95250, fines: 1800 })
  })
})

describe('the sample, backups and the spreadsheet', () => {
  it('has something of everything', () => {
    const l = at(sample()).lending()
    expect([l.piecesOut, l.piecesOverdue, l.holders.length]).toEqual([13, 3, 6])
    expect(l.holders.map((h) => h.student.name).slice(0, 2)).toEqual(['Diya K', 'Tara V'])
    expect(l.stock('i3')).toEqual({ owned: 5, out: 1, unusable: 2, available: 2 })
  })
  it('restores a version 5 backup, with nothing lent', () => {
    const old = withoutLending(seed())
    expect(readBackup(JSON.stringify({ ...makeBackup(seed(), T, false), version: 5, data: old })).data).toEqual(seed())
    expect(readBackup(JSON.stringify(makeBackup(sample(), T, false))).data).toEqual(sample())
    expect(() => readBackup(JSON.stringify({ ...makeBackup(sample(), T, false), data: old }))).toThrow('incomplete')
  })
  it('lists what was out at the end of the month', async () => {
    const sheet = async (month: string, today: string, data = sample()) => {
      const book = at(data, today)
      const sheets = summarySheets(monthSummary(book, month), book)
      return readSheet(await write(sheets.map(({ sheet, data }) => ({ sheet, data }))).toBuffer(), 'Items out')
    }
    const now = await sheet('2027-01', T)
    expect(now[0]).toEqual(['Student', 'Item', 'Quantity', 'Lent on', 'Due on', 'Days late', 'Replacement cost (₹)'])
    expect(now[1]).toEqual(['Diya K', 'Ankle bells', 1, new Date('2027-01-02T00:00:00Z'), new Date('2027-01-10T00:00:00Z'), 8, 700])
    const later = returnPieces(sample(), '2027-02-05', '2027-02-05', [back('l5', 1)])
    expect((await sheet('2027-01', '2027-02-10', later)).slice(1).find((r) => r[0] === 'Diya K')![5]).toBe(21)
    expect(at(later, '2027-02-10').lending().stock('i4').out).toBe(1)
  })
})
