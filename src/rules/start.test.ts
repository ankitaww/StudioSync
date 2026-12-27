import { describe, expect, it } from 'vitest'
import { emptyData } from '../data/empty'
import { DATA_VERSION, migrate } from '../data/migrate'
import { seed, SEED_TODAY } from '../data/seed'
import { validate } from '../data/validate'
import { checkRows, COLUMNS } from '../import/check'
import {
  addBatch, addPayment, addVisit, billingStartProblem, changeBillingStart, createBook, editStudent, FROM_THE_START, importStudents, quote, saveAttendance, settle, type StudioData,
} from '.'

const T = '2026-12-27'
const at = (data: StudioData, today = T) => { const s = settle(data, today); validate(s); return createBook(s, today) }
const batches = (month: string) => [['b1', [1, 3]], ['b2', [2, 4]]].reduce((d, [id, days]) =>
  addBatch(d, { id: id as string, level: 'Beginners', schedules: [{ from: FROM_THE_START, days: days as number[] }], time: '17:00', seats: 8 }), emptyData(month))
/** Opened on 27 December, with students who joined earlier. */
function opened(month = '2027-01') {
  let n = 0
  const book = at(batches(month))
  const { good, rows } = checkRows([[...COLUMNS], ['Asha', '1', 'Mon/Wed 5:00 pm, Beginners', '10/06/2024', 500, 2], ['Bina', '2', 'Tue/Thu 5:00 pm, Beginners', '01/12/2026', '', '']], book, () => `n${++n}`)
  return { rows, data: importStudents(book.data, good), asha: good[0]!.student.id, bina: good[1]!.student.id }
}

describe('opening in December and billing from January', () => {
  const { rows, data, asha, bina } = opened()
  it('has nothing due in December except what was already owed', () => {
    const book = at(data)
    expect(rows.map((r) => [r.due, r.credits, r.problems])).toEqual([[500, 2, []], [0, 0, []]])
    expect(book.data.terms).toEqual([])
    expect(book.feeTotals('2026-12')).toMatchObject({ total: 500, due: 500 })
    expect(book.billedIn('2026-12').map((s) => s.id)).toEqual([asha])
    expect(book.unmarkedClasses()).toEqual([])
    expect(book.nextBill()).toMatchObject({ date: '2027-01-01', count: 2, amount: 6000 })
  })
  it('adds ₹3,000 each on 1 January', () => {
    const book = at(at(data).data, '2027-01-01')
    expect(book.data.terms).toHaveLength(2)
    expect(book.ledger(asha)).toMatchObject({ opening: 500, charge: 3000, balance: 3500 })
    expect(book.ledger(bina)).toMatchObject({ opening: 0, charge: 3000, balance: 3000 })
    expect(book.unmarkedClasses()).toEqual([])
  })
  it('refuses to record a December class', () => {
    expect(() => saveAttendance(data, T, 'b1', '2026-12-23')).toThrow('before billing starts')
  })
  it('quotes no bill for someone joining in December', () => {
    expect(quote(data, T, T, 'b1')).toMatchObject({ month: '2026-12', charge: 0, entitlement: 0 })
    expect(quote(data, T, '2027-01-01', 'b1').charge).toBe(3000)
  })
})

describe('changing the start month', () => {
  it('rebuilds the terms both ways', () => {
    const dec = at(opened('2026-12').data)
    expect(dec.data.terms).toHaveLength(2)
    const jan = at(changeBillingStart(dec.data, T, '2027-01'))
    expect([jan.data.terms.length, jan.feeTotals('2026-12').due]).toEqual([0, 500])
    expect(at(changeBillingStart(jan.data, T, '2026-12')).feeTotals('2026-12').due).toBe(6500)
  })
  it('stops at the first payment or marked class', () => {
    const { data, asha } = opened('2026-12')
    expect(billingStartProblem(data)).toBeNull()
    expect(() => changeBillingStart(addPayment(data, 'p', asha, 100, 'UPI', T), T, '2027-01')).toThrow('payment')
    expect(() => changeBillingStart(saveAttendance(data, T, 'b1', '2026-12-23'), T, '2027-01')).toThrow('marked')
    expect(() => changeBillingStart(data, T, '2027-02')).toThrow('next month')
  })
})

describe('compensation classes left', () => {
  const { data, asha } = opened()
  it('show straight away and are used before newer ones', () => {
    const book = at(data)
    expect(book.ledger(asha).credits.map((c) => c.key)).toEqual(['opening|1', 'opening|2'])
    const visited = at(addVisit(book.data, 'b2', '2027-01-05', asha), '2027-01-06')
    expect(visited.allVisits(asha)[0]!.creditKey).toBe('opening|1')
    expect(visited.ledger(asha).credits).toHaveLength(1)
  })
  it('are only offered on days from the billing start', () => {
    const days = ['2026-12-29', '2026-12-31', '2027-01-05']
    expect(at(data).makeUpOptions(asha, days).map((o) => o.date)).toEqual(['2027-01-05'])
  })
  it('can be corrected', () => {
    expect(at(editStudent(data, asha, { openingCredits: 0, openingBalance: 200 })).ledger(asha)).toMatchObject({ credits: [], balance: 200 })
  })
  it('are 0 in older records and must be whole numbers', () => {
    const old = { ...seed(), version: 4, students: seed().students.map((s) => ({ ...s, openingCredits: undefined })) }
    expect(DATA_VERSION).toBe(5)
    expect(migrate(old).data).toEqual(seed())
    for (const bad of [-1, 1.5, 100]) expect(() => validate({ ...seed(), students: [{ ...seed().students[0]!, openingCredits: bad }] })).toThrow('Compensation')
    expect(createBook(seed(), SEED_TODAY).ledger('s1').credits.every((c) => !c.key.startsWith('opening'))).toBe(true)
  })
  it('names a bad import value', () => {
    const table = [[...COLUMNS], ['Asha', '1', 'Mon/Wed 5:00 pm, Beginners', '10/06/2024', '', 'two']]
    expect(checkRows(table, at(batches('2027-01')), () => 'x').rows[0]!.problems[0]).toContain('Compensation classes left')
  })
})
