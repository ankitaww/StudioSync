import { describe, expect, it } from 'vitest'
import { seed, SEED_TODAY as T } from '../data/seed'
import { validate } from '../data/validate'
import {
  addBatch, addDays, addHoliday, addMonths, addPayment, addStudent, addVisit, changeRules, createBook, dateInIndia, lastDay, markLeft, quote,
  removeVisit, saveAttendance, setCancelled, settle, switchBatch, toggleAbsent, weekday, type ISODate, type StudioData,
} from '.'

const at = (data: StudioData, today: ISODate = T) => {
  const settled = settle(data, today)
  validate(settled)
  return createBook(settled, today)
}
const id = (name: string) => seed().students.find((s) => s.name === name)!.id
const look = (name: string, data = seed(), today = T) => at(data, today).ledger(id(name))
const extras = (l: ReturnType<typeof look>) => l.visits.filter((v) => !v.creditKey).length
const comps = (l: ReturnType<typeof look>) => l.visits.filter((v) => v.creditKey).length
const absences = (l: ReturnType<typeof look>) => l.slots.filter((s) => s.status === 'absent').length
const join = (data: StudioData, date: ISODate, batch = 'b1') => addStudent(data, { id: 'new', name: 'New', phone: '', joinDate: date, openingBalance: 0, openingCredits: 0 }, batch, 'enew')

describe('dates', () => {
  it('uses the date in India', () => {
    expect(dateInIndia(new Date('2027-01-17T18:29:00Z'))).toBe('2027-01-17')
    expect(dateInIndia(new Date('2027-01-17T18:30:00Z'))).toBe('2027-01-18')
  })
  it('crosses months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect([lastDay('2028-02'), lastDay('2027-02')]).toEqual(['2028-02-29', '2027-02-28'])
    expect(weekday('2027-01-18')).toBe(1)
  })
})

describe('the sample data on 18 January 2027', () => {
  const book = at(seed())
  it('has ₹12,000 due out of ₹95,250', () => {
    expect(book.feeTotals('2027-01')).toEqual({ total: 95250, due: 12000, ahead: 0, upi: 65250, cash: 18000 })
  })
  it('has 32 students, 14 open seats and 28 credits', () => {
    expect(book.studentsIn('2027-01')).toHaveLength(32)
    expect(book.openSeats()).toBe(14)
    expect(book.data.students.reduce((a, s) => a + book.ledger(s.id).credits.length, 0)).toBe(28)
  })
  it('gives Kavya J 6 classes and 2 credits', () => {
    const l = look('Kavya J')
    expect([l.slots.length, l.credits.length, l.gaps]).toEqual([6, 2, ['holiday', 'holiday']])
  })
  it('has Ananya R’s absence made up', () => {
    const l = look('Ananya R')
    expect([absences(l), comps(l), l.credits.length]).toEqual([1, 1, 0])
  })
  it('logs Meera T’s visit as an extra at ₹0', () => {
    const l = look('Meera T')
    expect([extras(l), l.charge]).toEqual([1, 3000])
  })
  it('charges Nila S for the classes left', () => {
    const l = look('Nila S')
    expect([l.entitlement, l.slots.length, l.charge, l.balance]).toEqual([6, 6, 2250, 0])
  })
  it('charges Nila S in full under the other rule', () => {
    const l = look('Nila S', changeRules(seed(), T, { joinRule: 'full' }))
    expect([l.charge, l.balance, l.credits.length, l.gaps]).toEqual([3000, 750, 2, ['joined', 'joined']])
  })
  it('quotes 4 classes and ₹1,500 for a Mon/Wed start today', () => {
    expect(quote(seed(), T, T, 'b1')).toEqual({ month: '2027-01', charge: 1500, entitlement: 4, gaps: 0 })
    const l = at(join(seed(), T)).ledger('new')
    expect([l.slots.length, l.balance]).toEqual([4, 1500])
  })
})

describe('credits', () => {
  it('counts a mid-month joiner’s days before holidays', () => {
    expect(quote(seed(), T, '2027-01-19', 'b3')).toEqual({ month: '2027-01', charge: 1500, entitlement: 4, gaps: 1 })
  })
  it('reserves the credit when a visit is booked and returns it when removed', () => {
    const kavya = id('Kavya J')
    const booked = addVisit(seed(), 'b1', '2027-01-20', kavya)
    expect(look('Kavya J', booked).credits).toHaveLength(1)
    expect(look('Kavya J', removeVisit(booked, 'b1', '2027-01-20', kavya)).credits).toHaveLength(2)
  })
  it('gives the credit back when the booked class is cancelled', () => {
    const booked = addVisit(seed(), 'b1', '2027-01-20', id('Kavya J'))
    expect(look('Kavya J', setCancelled(booked, 'b1', '2027-01-20', true)).credits).toHaveLength(2)
  })
  it('turns a visit into an extra when its absence is corrected', () => {
    const l = look('Ananya R', toggleAbsent(seed(), 'b1', '2027-01-06', id('Ananya R')))
    expect([extras(l), comps(l)]).toEqual([1, 0])
  })
  it('does not use an absence before it happens', () => {
    const l = look('Arjun B', addVisit(seed(), 'b4', '2027-01-05', id('Arjun B')))
    expect([extras(l), l.credits.length]).toEqual([1, 1])
  })
  it('charges extras at the set rate', () => {
    expect(look('Meera T', changeRules(seed(), T, { extraClassCharge: 200 })).balance).toBe(200)
  })
  it('only counts attendance once the class is saved', () => {
    const ishita = id('Ishita M')
    const tapped = toggleAbsent(seed(), 'b1', T, ishita)
    expect(look('Ishita M', tapped).credits).toHaveLength(0)
    expect(look('Ishita M', saveAttendance(tapped, T, 'b1', T)).credits).toHaveLength(1)
  })
  it('expires only when the setting says so', () => {
    const data = seed()
    expect(look('Kavya J', data, '2027-04-05').credits).toHaveLength(2)
    data.settings.creditExpiryMonths = 1
    expect(look('Kavya J', data, '2027-02-05').credits).toHaveLength(2)
    expect(look('Kavya J', data, '2027-03-05').credits).toHaveLength(0)
  })
})

describe('a cancelled class', () => {
  it('becomes a credit in an 8-class month, with no refund', () => {
    const l = look('Ishita M', setCancelled(seed(), 'b1', '2027-01-20', true))
    expect([l.slots.length, l.gaps, l.credits.length, l.charge]).toEqual([7, ['cancelled'], 1, 3000])
    expect(look('Ishita M', setCancelled(setCancelled(seed(), 'b1', '2027-01-20', true), 'b1', '2027-01-20', false)).credits).toHaveLength(0)
  })
  it('gives nothing back while 8 classes remain', () => {
    const l = look('Myra F', setCancelled(seed(), 'b5', '2027-01-30', true))
    expect([l.slots.length, l.credits.length]).toEqual([9, 0])
  })
})

describe('a Sat/Sun month with 10 classes', () => {
  const mark = (data: StudioData, dates: ISODate[]) => dates.reduce((d, x) => saveAttendance(d, '2027-01-31', 'b5', x), data)
  const rest = ['2027-01-23', '2027-01-24', '2027-01-30', '2027-01-31']
  it('makes the last two free', () => {
    expect(look('Myra F').slots.map((s) => s.free)).toEqual([...Array(8).fill(false), true, true])
  })
  it('gives a credit for missing the 8th but not the 9th', () => {
    const missed = (date: ISODate) => look('Myra F', mark(toggleAbsent(seed(), 'b5', date, id('Myra F')), rest), '2027-01-31')
    expect(missed('2027-01-24').credits).toHaveLength(1)
    expect(missed('2027-01-30').credits).toHaveLength(0)
    expect(missed('2027-01-30').done).toBe(8)
  })
})

describe('a month change', () => {
  const feb = '2027-02-01'
  it('bills on the 1st and carries balances and credits', () => {
    const l = look('Diya K', seed(), feb)
    expect([l.opening, l.charge, l.balance, l.credits.length]).toEqual([3000, 3000, 6000, 2])
    expect(look('Kavya J', seed(), feb).credits).toHaveLength(2)
    expect(look('Kavya J', seed(), '2027-01-31').balance).toBe(0)
  })
  it('opens one term per student per month, once', () => {
    const once = settle(seed(), feb)
    expect(once.terms).toHaveLength(64)
    expect(settle(once, feb).terms).toHaveLength(64)
  })
  it('bills nothing before the billing start month', () => {
    expect(seed().terms.every((t) => t.billingMonth === '2027-01')).toBe(true)
  })
  it('charges the full fee the month after a mid-month start', () => {
    expect(look('Nila S', seed(), feb).charge).toBe(3000)
  })
  it('clears the oldest balance first and carries money paid ahead', () => {
    const paid = look('Diya K', addPayment(settle(seed(), feb), 'x', id('Diya K'), 7000, 'UPI', feb), feb)
    expect([paid.balance, paid.ahead]).toEqual([0, 1000])
    const mar = look('Diya K', addPayment(settle(seed(), feb), 'x', id('Diya K'), 7000, 'UPI', feb), '2027-03-01')
    expect([mar.opening, mar.balance]).toEqual([-1000, 2000])
  })
  it('keeps a past month as it stood', () => {
    const book = at(addPayment(settle(seed(), feb), 'x', id('Diya K'), 6000, 'UPI', feb), feb)
    expect(book.feeTotals('2027-01')).toMatchObject({ total: 95250, due: 12000 })
    expect(book.ledger(id('Diya K'), '2027-01').balance).toBe(3000)
    expect(book.ledger(id('Diya K')).balance).toBe(0)
  })
  it('leaves earlier bills alone when a rule changes', () => {
    const book = at(changeRules(settle(seed(), feb), feb, { termFee: 4000 }), feb)
    expect([book.ledger(id('Kavya J'), '2027-01').charge, book.ledger(id('Kavya J')).charge]).toEqual([3000, 4000])
  })
  it('lets a January credit be booked in February', () => {
    const data = addVisit(seed(), 'b1', '2027-02-01', id('Kavya J'))
    expect(look('Kavya J', data).credits).toHaveLength(1)
    const l = look('Kavya J', data, feb)
    expect([l.credits.length, l.visits[0]?.creditKey]).toEqual([1, 'gap|2027-01|1'])
  })
})

describe('a batch switch', () => {
  const kavya = id('Kavya J')
  it('starts the next day and keeps history, fee and credits', () => {
    const tue = '2027-01-19'
    const book = at(switchBatch(seed(), tue, kavya, 'b1', 'x'), tue)
    expect(book.roster('b3', tue).some((s) => s.id === kavya)).toBe(true)
    expect(book.roster('b1', '2027-01-20').some((s) => s.id === kavya)).toBe(true)
    const l = book.ledger(kavya)
    expect(l.slots.filter((s) => s.batch.id === 'b3').map((s) => s.date)).toEqual(['2027-01-05', '2027-01-07', '2027-01-12', '2027-01-19'])
    expect([l.done, l.charge, l.balance]).toEqual([3, 3000, 0])
    expect([l.slots.length, l.credits.length]).toEqual([7, 1])
    expect([book.size('b1'), book.size('b3')]).toEqual([7, 4])
  })
  it('keeps credits earned from absences', () => {
    expect(look('Tara V', switchBatch(seed(), T, id('Tara V'), 'b3', 'x')).credits.some((c) => c.key === 'absence|b1|2027-01-13')).toBe(true)
  })
  it('can be changed again or taken back the same day', () => {
    const data = switchBatch(switchBatch(seed(), T, kavya, 'b1', 'x'), T, kavya, 'b3', 'y')
    expect(data.enrolments.filter((e) => e.studentId === kavya)).toEqual([seed().enrolments.find((e) => e.studentId === kavya)])
  })
  it('turns a booked visit to the new batch into a normal class', () => {
    const data = switchBatch(addVisit(seed(), 'b1', '2027-01-20', kavya), T, kavya, 'b1', 'x')
    expect(at(data).visitorsAt('b1', '2027-01-20')).toHaveLength(0)
  })
})

describe('leaving', () => {
  it('stops later bills but keeps what is owed, with no new credits', () => {
    const data = markLeft(seed(), T, id('Diya K'))
    const book = at(data, '2027-02-01')
    expect(book.ledger(id('Diya K'))).toMatchObject({ charge: 0, balance: 3000 })
    expect(book.studentsIn('2027-02')).toHaveLength(31)
    expect(book.size('b1')).toBe(5)
    expect(look('Ishita M', markLeft(seed(), T, id('Ishita M'))).credits).toHaveLength(0)
  })
  it('removes someone who never started', () => {
    expect(markLeft(join(seed(), '2027-01-20'), T, 'new').students).toHaveLength(32)
  })
})

describe('make-up options', () => {
  it('offers same-level classes with a free seat, skipping full and marked ones', () => {
    const dates = Array.from({ length: 10 }, (_, i) => addDays(T, i))
    expect(at(seed()).makeUpOptions(id('Kavya J'), dates).map((o) => `${o.batch.id}|${o.date}`)).toEqual(['b1|2027-01-18', 'b1|2027-01-20', 'b1|2027-01-25', 'b1|2027-01-27'])
    expect(at(seed()).makeUpOptions(id('Ishita M'), dates)).toEqual([])
  })
})

describe('unmarked classes', () => {
  it('ignores days before a new batch had students', () => {
    const data = addBatch(seed(), { id: 'b9', level: 'Beginners', schedules: [{ from: '2000-01-01', days: [1, 3] }], time: '07:00', seats: 5 })
    expect(at(data).unmarkedClasses()).toEqual([])
    expect(at(seed(), '2027-01-19').unmarkedClasses().map((x) => x.batch.id)).toEqual(['b1', 'b2'])
  })
  it('skips holidays', () => {
    expect(at(addHoliday(seed(), T, 'Off'), '2027-01-19').unmarkedClasses()).toEqual([])
  })
})
