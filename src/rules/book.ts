import { addMonths, daysIn, firstDay, lastDay, maxOf, minOf, monthOf, monthRange, weekday } from './dates'
import { daysOn, meetsOn } from './schedule'
import { createLending, finesByStudent, finesIn, type Lending } from './lending'
import { byPaidOn, counts } from './payments'
import type { Attendance, Batch, Enrolment, ISODate, Month, Payment, Session, Student, StudioData, Term } from './types'

export type SlotStatus = 'present' | 'absent' | 'unmarked' | 'next'
/** One held class of the student's own batch. */
export interface Slot { date: ISODate; batch: Batch; status: SlotStatus; free: boolean }
export type GapReason = 'holiday' | 'cancelled' | 'joined' | 'timetable'
export interface Visit { sessionId: string; date: ISODate; batch: Batch; marked: boolean; creditKey: string | null }
/** `from` is the first day the credit can be used. */
export interface Credit { key: string; from: ISODate }

export interface Ledger {
  month: Month
  /** Classes the fee covers this month. */
  entitlement: number
  slots: Slot[]
  /** Paid-for classes that can't happen this month, each one a credit. */
  gaps: GapReason[]
  /** Marked classes within the entitlement, present or absent. */
  done: number
  visits: Visit[]
  /** Unused, unexpired credits, oldest first. */
  credits: Credit[]
  /** Classes missed in a row, up to the latest one marked. */
  missedInARow: number
  /** Carried in from earlier months: positive is owed, negative was paid ahead. */
  opening: number
  /** This month's own charge, extras included. */
  charge: number
  /** Fines charged this month for damaged or lost items. Never part of `charge`. */
  fines: number
  /** How much of the balance is fines. Payments clear the oldest charges first. */
  finesDue: number
  /** What there was to pay this month: carried in plus charged plus fines, never below 0. */
  total: number
  received: number
  balance: number
  /** Paid beyond the total; goes to the next month. */
  ahead: number
}

interface MonthPlan { month: Month; term: Term; entitlement: number; slots: Slot[]; gaps: GapReason[] }

export const sessionId = (batchId: string, date: ISODate) => `${batchId}|${date}`
export const splitSessionId = (id: string) => {
  const at = id.lastIndexOf('|')
  return { batchId: id.slice(0, at), date: id.slice(at + 1) }
}

const group = <T,>(rows: T[], key: (row: T) => string) => {
  const map = new Map<string, T[]>()
  for (const row of rows) {
    const list = map.get(key(row))
    if (list) list.push(row)
    else map.set(key(row), [row])
  }
  return map
}

/**
 * Everything the app shows, worked out from the stored records. Build a new one whenever
 * the data or the date changes; results are remembered inside it.
 */
export function createBook(data: StudioData, today: ISODate) {
  const { settings } = data
  const currentMonth = monthOf(today)
  const students = new Map(data.students.map((s) => [s.id, s]))
  const batches = new Map(data.batches.map((b) => [b.id, b]))
  const holidays = new Map(data.holidays.map((h) => [h.date, h.name]))
  const sessions = new Map(data.sessions.map((s) => [s.id, s]))
  const terms = new Map(data.terms.map((t) => [`${t.studentId}|${t.billingMonth}`, t]))
  const enrolments = group(data.enrolments, (e) => e.studentId)
  for (const list of enrolments.values()) list.sort((a, b) => (a.startDate < b.startDate ? -1 : 1))
  const bySession = group(data.attendance, (a) => a.sessionId)
  const visitRows = group(data.attendance.filter((a) => a.kind === 'visit'), (a) => a.studentId)
  const payments = group(data.payments.filter(counts), (p) => p.studentId)
  const fines = finesByStudent(data)

  const need = <T,>(value: T | undefined, what: string): T => {
    if (value === undefined) throw new Error(`Missing ${what}`)
    return value
  }
  const student = (id: string): Student => need(students.get(id), `student ${id}`)
  const batch = (id: string): Batch => need(batches.get(id), `batch ${id}`)

  // --- Timetable ---------------------------------------------------------------------
  const session = (batchId: string, date: ISODate): Session =>
    sessions.get(sessionId(batchId, date)) ?? { id: sessionId(batchId, date), batchId, date, status: 'scheduled', marked: false }
  const isHeld = (batchId: string, date: ISODate) => !holidays.has(date) && session(batchId, date).status !== 'cancelled'
  /** Batches timetabled on a date, earliest first, whether or not the class is held. */
  const batchesOn = (date: ISODate) =>
    data.batches.filter((b) => meetsOn(b, date)).sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0))
  const scheduledDates = (b: Batch, month: Month) => daysIn(month).filter((d) => meetsOn(b, d))
  const heldDates = (b: Batch, month: Month) => scheduledDates(b, month).filter((d) => isHeld(b.id, d))

  // --- Who is where ------------------------------------------------------------------
  const enrolmentsOf = (id: string): Enrolment[] => need(enrolments.get(id), `enrolment for ${id}`)
  const lastEnrolment = (id: string) => need(enrolmentsOf(id).at(-1), `enrolment for ${id}`)
  /** Last day at the institute, or null while still attending. */
  const leftOn = (id: string) => lastEnrolment(id).endDate
  const currentBatch = (id: string) => batch(lastEnrolment(id).batchId)
  const batchOnDate = (id: string, date: ISODate) => {
    const list = enrolmentsOf(id)
    return batch((list.findLast((e) => e.startDate <= date) ?? need(list[0], 'enrolment')).batchId)
  }
  const attends = (s: Student, date: ISODate) => {
    const left = leftOn(s.id)
    return s.joinDate <= date && (left === null || date <= left)
  }
  const roster = (batchId: string, date: ISODate) => data.students.filter((s) => attends(s, date) && batchOnDate(s.id, date).id === batchId)
  /** Seats taken, counting anyone already due to start or switch in. */
  const size = (batchId: string) => data.students.filter((s) => leftOn(s.id) === null && lastEnrolment(s.id).batchId === batchId).length
  const isFull = (b: Batch) => size(b.id) >= b.seats
  const openSeats = () => data.batches.reduce((sum, b) => sum + Math.max(0, b.seats - size(b.id)), 0)
  const rowsFor = (batchId: string, date: ISODate): Attendance[] => bySession.get(sessionId(batchId, date)) ?? []
  const visitorsAt = (batchId: string, date: ISODate) => rowsFor(batchId, date).filter((a) => a.kind === 'visit').map((a) => student(a.studentId))
  /** What was recorded for a student in their own class, if anything. */
  const recordOf = (batchId: string, date: ISODate, studentId: string) =>
    rowsFor(batchId, date).find((a) => a.studentId === studentId && a.kind === 'regular')?.status ?? null
  const isAbsent = (batchId: string, date: ISODate, studentId: string) => recordOf(batchId, date, studentId) === 'absent'
  const freeSeatsAt = (b: Batch, date: ISODate) => b.seats - roster(b.id, date).length - visitorsAt(b.id, date).length

  // --- One month of one student ------------------------------------------------------
  const isBilled = (s: Student, month: Month) => {
    const left = leftOn(s.id)
    return month >= settings.billingStartMonth && month >= monthOf(s.joinDate) && (left === null || month <= monthOf(left))
  }
  /** The stored term, or what the current rules would give. */
  const termFor = (s: Student, month: Month): Term =>
    terms.get(`${s.id}|${month}`) ?? {
      studentId: s.id, billingMonth: month, fee: settings.termFee, classCount: settings.classCount,
      extraClassCharge: settings.extraClassCharge, joinRule: settings.joinRule,
    }

  function plan(s: Student, month: Month): MonthPlan {
    const term = termFor(s, month)
    const start = maxOf(firstDay(month), s.joinDate)
    const left = leftOn(s.id)
    const dates = daysIn(month).filter((d) => d >= start)
    const midMonth = s.joinDate > firstDay(month)
    // Counted on the timetable, before holidays, so a holiday is made up and not discounted.
    // The days in force when the month started for them, so changing days later doesn't change the bill.
    const firstDays = daysOn(batchOnDate(s.id, start), start)
    const scheduled = dates.filter((d) => firstDays.includes(weekday(d))).length
    const entitlement = midMonth && term.joinRule === 'part' ? Math.min(term.classCount, scheduled) : term.classCount

    let onHoliday = 0
    let cancelled = 0
    const all: Slot[] = []
    for (const date of dates) {
      const b = batchOnDate(s.id, date)
      if (!meetsOn(b, date)) continue
      if (holidays.has(date)) { onHoliday++; continue }
      const ses = session(b.id, date)
      if (ses.status === 'cancelled') { cancelled++; continue }
      const status = ses.marked ? (recordOf(b.id, date, s.id) ?? 'unmarked') : date < today ? 'unmarked' : 'next'
      all.push({ date, batch: b, status, free: all.length >= entitlement })
    }
    // Measured as if they stayed, so leaving mid-month doesn't turn unused classes into credits.
    const gaps = Array.from({ length: Math.max(0, entitlement - all.length) }, (_, i): GapReason =>
      i < onHoliday ? 'holiday' : i < onHoliday + cancelled ? 'cancelled' : i < onHoliday + cancelled + entitlement - scheduled ? 'joined' : 'timetable')
    return { month, term, entitlement, slots: left === null ? all : all.filter((x) => x.date <= left), gaps }
  }

  // --- Credits -----------------------------------------------------------------------
  const expired = (credit: Credit, on: Month) => settings.creditExpiryMonths !== null && on > addMonths(monthOf(credit.from), settings.creditExpiryMonths)

  function buildHistory(id: string) {
    const s = student(id)
    // A visit to a class that isn't held uses nothing.
    const visits = (visitRows.get(id) ?? [])
      .map((row) => ({ sessionId: row.sessionId, ...splitSessionId(row.sessionId) }))
      .filter((v) => v.date >= firstDay(settings.billingStartMonth) && isHeld(v.batchId, v.date))
      .map((v): Visit => ({ sessionId: v.sessionId, date: v.date, batch: batch(v.batchId), marked: session(v.batchId, v.date).marked, creditKey: null }))
      .sort((a, b) => (a.date + a.batch.time < b.date + b.batch.time ? -1 : 1))
    const through = visits.reduce((m, v) => maxOf(m, monthOf(v.date)), currentMonth)
    const from = maxOf(settings.billingStartMonth, monthOf(s.joinDate))
    const plans = monthRange(from, through).filter((m) => isBilled(s, m)).map((m) => plan(s, m))
    // Brought in from before the app, so they are there to see even before billing starts.
    const broughtIn = firstDay(maxOf(minOf(settings.billingStartMonth, currentMonth), monthOf(s.joinDate)))
    const opening = Array.from({ length: s.openingCredits }, (_, i): Credit => ({ key: `opening|${i + 1}`, from: broughtIn }))
    const credits = [...opening, ...plans.flatMap((p): Credit[] => [
      ...p.gaps.map((_, i) => ({ key: `gap|${p.month}|${i + 1}`, from: firstDay(p.month) })),
      ...p.slots.filter((x) => x.status === 'absent' && !x.free).map((x) => ({ key: `absence|${sessionId(x.batch.id, x.date)}`, from: x.date })),
    ])]
    // Each visit takes the oldest credit already earned by that day.
    const free = [...credits]
    for (const v of visits) {
      const at = free.findIndex((c) => c.from <= v.date && !expired(c, monthOf(v.date)))
      if (at >= 0) v.creditKey = free.splice(at, 1)[0]!.key
    }
    return { plans, visits, credits }
  }
  const histories = new Map<string, ReturnType<typeof buildHistory>>()
  const history = (id: string) => {
    const known = histories.get(id) ?? buildHistory(id)
    histories.set(id, known)
    return known
  }

  const chargeOf = (p: MonthPlan, visits: Visit[]) =>
    Math.round((p.term.fee * p.entitlement) / p.term.classCount) +
    visits.filter((v) => monthOf(v.date) === p.month && v.creditKey === null).length * p.term.extraClassCharge

  // --- The ledger --------------------------------------------------------------------
  const ledgers = new Map<string, Ledger>()
  /**
   * A student's position in one month. The current month is live. A past month is as it stood
   * at its end. A later month is only useful for its classes.
   */
  function ledger(id: string, month: Month = currentMonth): Ledger {
    const key = `${id}|${month}`
    const known = ledgers.get(key)
    if (known) return known
    const s = student(id)
    const h = history(id)
    const live = month >= currentMonth
    const own = h.plans.find((p) => p.month === month) ?? (isBilled(s, month) ? plan(s, month) : undefined)
    const visits = h.visits.filter((v) => live || monthOf(v.date) <= month)
    const used = new Set(visits.map((v) => v.creditKey))
    const credits = h.credits.filter((c) => monthOf(c.from) <= month && !used.has(c.key) && !expired(c, month))

    const paid = payments.get(id) ?? []
    const sum = (rows: typeof paid) => rows.reduce((a, p) => a + p.amount, 0)
    const owedBefore = live || month >= monthOf(s.joinDate) ? s.openingBalance : 0
    const fined = fines.get(id) ?? []
    const opening = owedBefore + finesIn(fined, (m) => m < month) + h.plans.filter((p) => p.month < month).reduce((a, p) => a + chargeOf(p, h.visits), 0) - sum(paid.filter((p) => monthOf(p.paidOn) < month))
    const received = sum(paid.filter((p) => (live ? monthOf(p.paidOn) >= month : monthOf(p.paidOn) === month)))
    const charge = own ? chargeOf(own, h.visits) : 0
    const finesNow = finesIn(fined, (m) => (live ? m >= month : m === month))
    const total = Math.max(0, opening + charge + finesNow)
    const closing = opening + charge + finesNow - received

    const upTo = (m: Month) => live || m <= month
    const charges = [...h.plans.filter((p) => p.month <= month).map((p) => ({ on: firstDay(p.month), amount: chargeOf(p, h.visits), fine: false })),
      ...fined.filter((f) => upTo(monthOf(f.chargedOn))).map((f) => ({ on: f.chargedOn, amount: f.amount, fine: true }))].sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0))
    // What is left unpaid is the newest of the charges.
    let unpaid = Math.max(0, closing)
    let finesDue = 0
    for (const c of charges) {
      const part = Math.min(unpaid, c.amount)
      if (c.fine) finesDue += part
      unpaid -= part
    }

    const marks = h.plans.filter((p) => p.month <= month).flatMap((p) => p.slots).filter((x) => x.status === 'absent' || x.status === 'present')
    const lastPresent = marks.findLastIndex((x) => x.status === 'present')
    const slots = own?.slots ?? []
    const result: Ledger = {
      month, entitlement: own?.entitlement ?? 0, slots, gaps: own?.gaps ?? [],
      done: slots.filter((x) => !x.free && (x.status === 'absent' || x.status === 'present')).length,
      visits: visits.filter((v) => (live ? monthOf(v.date) >= month : monthOf(v.date) === month)),
      credits, missedInARow: marks.length - 1 - lastPresent,
      opening, charge, fines: finesNow, finesDue, total, received, balance: Math.max(0, closing), ahead: Math.max(0, -closing),
    }
    ledgers.set(key, result)
    return result
  }

  /** All of a student's payments, voided ones included, newest first. */
  const paymentsOf = (id: string) => data.payments.filter((p) => p.studentId === id).sort((a, b) => byPaidOn(b, a))
  /** What was left once a payment was in: bills up to its month, less payments up to it. Negative is paid ahead. */
  function balanceAfter(payment: Payment) {
    const month = monthOf(payment.paidOn)
    const h = history(payment.studentId)
    const billed = h.plans.filter((p) => p.month <= month).reduce((a, p) => a + chargeOf(p, h.visits), 0)
    const fined = (fines.get(payment.studentId) ?? []).filter((f) => f.chargedOn <= payment.paidOn).reduce((a, f) => a + f.amount, 0)
    return student(payment.studentId).openingBalance + billed + fined - (payments.get(payment.studentId) ?? []).filter((p) => byPaidOn(p, payment) <= 0).reduce((a, p) => a + p.amount, 0)
  }

  // --- Lists and totals --------------------------------------------------------------
  const hasLeft = (id: string, month: Month = currentMonth) => {
    const left = leftOn(id)
    return left !== null && left <= (month >= currentMonth ? today : lastDay(month))
  }
  /** Everyone at the institute in a month. The current month includes those due to start later. */
  const studentsIn = (month: Month) => data.students.filter((s) => {
    const left = leftOn(s.id)
    return (month >= currentMonth || s.joinDate <= lastDay(month)) && (left === null || left >= firstDay(month))
  })
  /** Everyone with a bill, a carried balance or a payment in a month. */
  const billedIn = (month: Month) => data.students.filter((s) => {
    if (isBilled(s, month)) return true
    const l = ledger(s.id, month)
    return l.total > 0 || l.received > 0 || l.fines > 0
  })
  function feeTotals(month: Month) {
    const list = billedIn(month)
    const ledgersIn = list.map((s) => ledger(s.id, month))
    const ids = new Set(list.map((s) => s.id))
    const mode = (m: 'UPI' | 'Cash') => data.payments.filter(counts)
      .filter((p) => ids.has(p.studentId) && p.mode === m && (month >= currentMonth ? monthOf(p.paidOn) >= month : monthOf(p.paidOn) === month))
      .reduce((a, p) => a + p.amount, 0)
    const add = (f: (l: Ledger) => number) => ledgersIn.reduce((a, l) => a + f(l), 0)
    return { total: add((l) => l.total), due: add((l) => l.balance), ahead: add((l) => l.ahead), upi: mode('UPI'), cash: mode('Cash') }
  }
  /** Past classes with students in them that nobody has marked, oldest first. */
  const unmarkedClasses = () => monthRange(settings.billingStartMonth, currentMonth).flatMap(daysIn).filter((d) => d < today)
    .flatMap((date) => batchesOn(date).filter((b) => isHeld(b.id, date) && !session(b.id, date).marked && roster(b.id, date).length > 0).map((b) => ({ batch: b, date })))
  /** Same-level classes in the next `days` days where this student could use a credit. */
  function makeUpOptions(id: string, dates: ISODate[]) {
    const own = currentBatch(id)
    const { credits } = ledger(id)
    return dates.filter((d) => d >= firstDay(settings.billingStartMonth) && credits.some((c) => c.from <= d && !expired(c, monthOf(d)))).flatMap((date) => batchesOn(date)
      .filter((b) => b.level === own.level && b.id !== own.id && isHeld(b.id, date) && !session(b.id, date).marked && freeSeatsAt(b, date) > 0
        && !visitorsAt(b.id, date).some((v) => v.id === id) && !roster(b.id, date).some((v) => v.id === id))
      .map((b) => ({ batch: b, date })))
  }
  /** Billing starts in a later month, so nothing is billed or marked yet. */
  const notStarted = settings.billingStartMonth > currentMonth
  let lent: Lending | undefined
  /** Items and who has them. Worked out only when asked for. */
  const lending = () => (lent ??= createLending(data, today))
  const nextBill = () => {
    const month = addMonths(currentMonth, 1)
    const count = data.students.filter((s) => leftOn(s.id) === null && s.joinDate <= firstDay(month)).length
    return { date: firstDay(month), count, amount: count * settings.termFee }
  }

  return {
    data, today, currentMonth, settings, student, batch, holidays, session, isHeld, batchesOn, scheduledDates, heldDates,
    leftOn, hasLeft, currentBatch, attends, roster, size, isFull, openSeats, visitorsAt, isAbsent, recordOf, enrolmentsOf, freeSeatsAt, isBilled, termFor,
    paymentsOf, balanceAfter, ledger, allVisits: (id: string) => history(id).visits, studentsIn, billedIn, feeTotals, unmarkedClasses, makeUpOptions, nextBill, notStarted, lending,
  }
}
export type Book = ReturnType<typeof createBook>

/** What a new student would pay, before they are saved. */
export function quote(data: StudioData, today: ISODate, joinDate: ISODate, batchId: string) {
  const id = 'quote'
  const month = monthOf(joinDate)
  const book = createBook({
    ...data,
    students: [...data.students, { id, name: '', phone: '', joinDate, openingBalance: 0, openingCredits: 0 }],
    enrolments: [...data.enrolments, { id, studentId: id, batchId, startDate: joinDate, endDate: null }],
  }, today)
  const { charge, entitlement, gaps } = book.ledger(id, month)
  return { month, charge, entitlement, gaps: gaps.length }
}
