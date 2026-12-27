import { describe, expect, it } from 'vitest'
import { seed, SEED_TODAY as T } from '../data/seed'
import { validate } from '../data/validate'
import { addPayment, addVisit, changeDays, changeJoinDate, createBook, editBatch, joinDateProblem, saveAttendance, settle, switchBatch, visitsLost, type StudioData } from '.'

const at = (data: StudioData, today = T) => {
  const settled = settle(data, today)
  validate(settled)
  return createBook(settled, today)
}
const id = (name: string) => seed().students.find((s) => s.name === name)!.id

describe('changing a batch’s days', () => {
  const feb = '2027-02-10'
  it('leaves earlier months exactly as they were', () => {
    const data = settle(seed(), feb)
    const changed = changeDays(data, feb, 'b1', '2027-02-15', [2, 5])
    const [a, b] = [at(data, feb), at(changed, feb)]
    for (const s of data.students) expect(b.ledger(s.id, '2027-01')).toEqual({ ...a.ledger(s.id, '2027-01'), slots: a.ledger(s.id, '2027-01').slots.map((x) => ({ ...x, batch: b.batch(x.batch.id) })), visits: a.ledger(s.id, '2027-01').visits.map((x) => ({ ...x, batch: b.batch(x.batch.id) })) })
    expect(b.feeTotals('2027-01')).toEqual(a.feeTotals('2027-01'))
    expect(b.heldDates(b.batch('b1'), '2027-01')).toEqual(a.heldDates(a.batch('b1'), '2027-01'))
  })
  it('uses the old days up to the change and the new ones after', () => {
    const book = at(changeDays(seed(), T, 'b1', '2027-01-20', [2, 4]))
    expect(book.scheduledDates(book.batch('b1'), '2027-01').slice(-4)).toEqual(['2027-01-18', '2027-01-21', '2027-01-26', '2027-01-28'])
  })
  it('keeps this month’s fee, turning lost classes into credits', () => {
    const l = at(changeDays(seed(), T, 'b1', '2027-01-20', [2, 4])).ledger(id('Nila S'))
    expect([l.charge, l.balance, l.slots.length, l.gaps]).toEqual([2250, 0, 5, ['holiday']])
    const m = at(changeDays(seed(), T, 'b1', '2027-01-25', [5, 6])).ledger(id('Ishita M'))
    expect([m.charge, m.slots.length, m.gaps]).toEqual([3000, 8, []])
    const late = at(changeDays(seed(), T, 'b1', '2027-01-25', [6, 0])).ledger(id('Ishita M'))
    expect([late.slots.length, late.gaps]).toEqual([8, []])
    const short = at(changeDays(seed(), T, 'b1', '2027-01-27', [1, 2])).ledger(id('Ishita M'))
    expect([short.slots.length, short.gaps, short.credits.length]).toEqual([7, ['timetable'], 1])
  })
  it('lists and removes booked visits on days that go', () => {
    const booked = addVisit(addVisit(seed(), 'b1', '2027-01-20', id('Kavya J')), 'b1', '2027-01-25', id('Aadhya L'))
    expect(visitsLost(booked, 'b1', '2027-01-19', [1, 5]).map((v) => [v.studentId, v.date])).toEqual([[id('Kavya J'), '2027-01-20']])
    const book = at(changeDays(booked, T, 'b1', '2027-01-19', [1, 5]))
    expect(book.ledger(id('Kavya J')).credits).toHaveLength(2)
    expect(book.visitorsAt('b1', '2027-01-25')).toHaveLength(1)
  })
  it('starts tomorrow at the earliest, and can be taken back', () => {
    expect(() => changeDays(seed(), T, 'b1', T, [2, 4])).toThrow('tomorrow')
    expect(changeDays(changeDays(seed(), T, 'b1', '2027-02-01', [2, 4]), T, 'b1', '2027-01-19', [3, 1]).batches[0]).toEqual(seed().batches[0])
  })
})

describe('editing a batch', () => {
  it('refuses fewer seats than students', () => {
    const patch = { level: 'Beginners' as const, time: '17:30' }
    expect(() => editBatch(seed(), T, 'b1', { ...patch, seats: 5 })).toThrow('at least 6 seats')
    expect(at(editBatch(seed(), T, 'b1', { ...patch, seats: 6 })).isFull(at(editBatch(seed(), T, 'b1', { ...patch, seats: 6 })).batch('b1'))).toBe(true)
  })
})

describe('changing a joining date', () => {
  const nila = id('Nila S')
  it('is refused past a marked class or a payment', () => {
    expect(joinDateProblem(seed(), T, nila, '2027-01-12')).toContain('marked')
    const added = { ...seed(), attendance: seed().attendance.filter((a) => a.studentId !== nila) }
    expect(joinDateProblem(added, T, nila, '2027-01-12')).toContain('payment')
    expect(joinDateProblem({ ...added, payments: [] }, T, nila, '2027-01-12')).toBeNull()
  })
  it('moves the bill, enrolment and terms, without inventing attendance', () => {
    const book = at(changeJoinDate(seed(), T, nila, '2027-01-01'))
    const l = book.ledger(nila)
    expect([l.charge, l.balance, l.entitlement, l.done, l.credits.length]).toEqual([3000, 750, 8, 2, 0])
    expect(l.slots.slice(0, 2).map((s) => s.status)).toEqual(['unmarked', 'unmarked'])
    expect(book.enrolmentsOf(nila)[0]!.startDate).toBe('2027-01-01')
  })
  it('drops terms before the new month and opens earlier ones', () => {
    const data = { ...seed(), attendance: seed().attendance.filter((a) => a.studentId !== nila), payments: [] }
    expect(at(changeJoinDate(data, T, nila, '2027-02-03')).data.terms.filter((t) => t.studentId === nila)).toHaveLength(0)
    const feb = '2027-02-05'
    const later = at(changeJoinDate(data, T, nila, '2027-02-03'), feb).data
    expect(at(changeJoinDate(later, feb, nila, '2027-01-11'), feb).data.terms.filter((t) => t.studentId === nila)).toHaveLength(2)
  })
  it('keeps a batch switch that comes after it', () => {
    const data = switchBatch({ ...seed(), attendance: [], payments: [] }, T, nila, 'b3', 'x')
    expect(at(changeJoinDate(data, T, nila, '2027-01-25')).enrolmentsOf(nila).map((e) => [e.batchId, e.startDate])).toEqual([['b3', '2027-01-25']])
  })
})

it('doesn’t count someone added after a class was saved as present', () => {
  const saved = saveAttendance(seed(), T, 'b1', T)
  const book = at(changeJoinDate(addPayment({ ...saved, attendance: saved.attendance.filter((a) => a.studentId !== 's1') }, 'x', 's1', 1, 'UPI', T), T, 's1', '2026-08-02'))
  expect(book.recordOf('b1', T, 's1')).toBeNull()
  expect(book.ledger('s1').done).toBe(0)
})
