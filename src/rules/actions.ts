import { createBook, sessionId } from './book'
import { addDays, addMonths, firstDay, maxOf, monthOf, monthRange } from './dates'
import type { Attendance, Batch, ISODate, Month, PaymentMode, Session, Settings, Student, StudioData } from './types'

// Every action takes the data and returns new data. Nothing is changed in place.

const editSession = (data: StudioData, batchId: string, date: ISODate, patch: Partial<Session>): StudioData => {
  if (date < firstDay(data.settings.billingStartMonth)) throw new Error('Classes before billing starts aren’t recorded.')
  const id = sessionId(batchId, date)
  const old = data.sessions.find((s) => s.id === id) ?? { id, batchId, date, status: 'scheduled' as const, marked: false }
  return { ...data, sessions: [...data.sessions.filter((s) => s.id !== id), { ...old, ...patch }] }
}
const without = (rows: Attendance[], sid: string, studentId: string) => rows.filter((a) => a.sessionId !== sid || a.studentId !== studentId)

export function toggleAbsent(data: StudioData, batchId: string, date: ISODate, studentId: string): StudioData {
  const sid = sessionId(batchId, date)
  const known = data.attendance.find((a) => a.sessionId === sid && a.studentId === studentId)
  // In a class saved without them, the first tap records that they came.
  const unknown = !known && data.sessions.some((s) => s.id === sid && s.marked)
  const absent = unknown || known?.status === 'absent'
  const row: Attendance = { sessionId: sid, studentId, kind: 'regular', status: absent ? 'present' : 'absent', creditKey: null }
  const next = editSession(data, batchId, date, {})
  return { ...next, attendance: [...without(next.attendance, sid, studentId), row] }
}

/** Marks the class and writes a present row for everyone not marked absent. */
export function saveAttendance(data: StudioData, today: ISODate, batchId: string, date: ISODate): StudioData {
  const sid = sessionId(batchId, date)
  const known = new Set(data.attendance.filter((a) => a.sessionId === sid).map((a) => a.studentId))
  const rows = createBook(data, today).roster(batchId, date).filter((s) => !known.has(s.id))
    .map((s): Attendance => ({ sessionId: sid, studentId: s.id, kind: 'regular', status: 'present', creditKey: null }))
  return { ...editSession(data, batchId, date, { marked: true }), attendance: [...data.attendance, ...rows] }
}

export function addVisit(data: StudioData, batchId: string, date: ISODate, studentId: string): StudioData {
  const sid = sessionId(batchId, date)
  const next = editSession(data, batchId, date, {})
  return { ...next, attendance: [...without(next.attendance, sid, studentId), { sessionId: sid, studentId, kind: 'visit', status: 'present', creditKey: null }] }
}
export const removeVisit = (data: StudioData, batchId: string, date: ISODate, studentId: string): StudioData =>
  ({ ...data, attendance: without(data.attendance, sessionId(batchId, date), studentId) })

export const setCancelled = (data: StudioData, batchId: string, date: ISODate, cancelled: boolean): StudioData =>
  editSession(data, batchId, date, { status: cancelled ? 'cancelled' : 'scheduled' })

export const addHoliday = (data: StudioData, date: ISODate, name: string): StudioData =>
  ({ ...data, holidays: [...data.holidays.filter((h) => h.date !== date), { date, name }] })
export const removeHoliday = (data: StudioData, date: ISODate): StudioData => ({ ...data, holidays: data.holidays.filter((h) => h.date !== date) })

export const addBatch = (data: StudioData, batch: Batch): StudioData => ({ ...data, batches: [...data.batches, batch] })

export const addStudent = (data: StudioData, student: Student, batchId: string, enrolmentId: string): StudioData => ({
  ...data,
  students: [...data.students, student],
  enrolments: [...data.enrolments, { id: enrolmentId, studentId: student.id, batchId, startDate: student.joinDate, endDate: null }],
})

export const addPayment = (data: StudioData, id: string, studentId: string, amount: number, mode: PaymentMode, paidOn: ISODate): StudioData =>
  ({
    ...data,
    settings: { ...data.settings, nextReceiptNo: data.settings.nextReceiptNo + 1 },
    payments: [...data.payments, { id, studentId, amount: Math.round(amount), mode, paidOn, receiptNo: data.settings.nextReceiptNo, voidedOn: null, voidReason: '' }],
  })

export interface NewStudent { student: Student; batchId: string; enrolmentId: string }
export const importStudents = (data: StudioData, rows: NewStudent[]): StudioData =>
  rows.reduce((d, r) => addStudent(d, r.student, r.batchId, r.enrolmentId), data)

/** Moves a student from tomorrow, or from their first day if they haven't started. */
export function switchBatch(data: StudioData, today: ISODate, studentId: string, batchId: string, enrolmentId: string): StudioData {
  const student = data.students.find((s) => s.id === studentId)
  if (!student) return data
  const from = maxOf(addDays(today, 1), student.joinDate)
  const others = data.enrolments.filter((e) => e.studentId !== studentId)
  const past = data.enrolments.filter((e) => e.studentId === studentId && e.startDate < from).sort((a, b) => (a.startDate < b.startDate ? -1 : 1))
  const last = past.pop()
  const own = !last ? [{ id: enrolmentId, studentId, batchId, startDate: from, endDate: null }]
    : last.batchId === batchId ? [...past, { ...last, endDate: null }]
    : [...past, { ...last, endDate: addDays(from, -1) }, { id: enrolmentId, studentId, batchId, startDate: from, endDate: null }]
  const next = { ...data, enrolments: [...others, ...own] }
  // A visit booked with what is now their own batch is just a normal class.
  const book = createBook(next, today)
  return { ...next, attendance: next.attendance.filter((a) => {
    if (a.studentId !== studentId || a.kind !== 'visit') return true
    const s = next.sessions.find((x) => x.id === a.sessionId)
    return !s || s.date < from || !book.roster(s.batchId, s.date).some((x) => x.id === studentId)
  }) }
}

/** Today is the last day. Bookings after it are dropped. Someone who never started is removed. */
export function markLeft(data: StudioData, today: ISODate, studentId: string): StudioData {
  const student = data.students.find((s) => s.id === studentId)
  if (!student) return data
  const others = data.enrolments.filter((e) => e.studentId !== studentId)
  if (student.joinDate > today) {
    if (data.payments.some((p) => p.studentId === studentId)) throw new Error('This student has payments recorded, so they can’t be removed before their first day.')
    if (data.loans.some((l) => l.studentId === studentId)) throw new Error('This student has been lent items, so they can’t be removed before their first day.')
    return {
      ...data, students: data.students.filter((s) => s.id !== studentId), enrolments: others,
      terms: data.terms.filter((t) => t.studentId !== studentId), attendance: data.attendance.filter((a) => a.studentId !== studentId),
    }
  }
  const own = data.enrolments.filter((e) => e.studentId === studentId && e.startDate <= today).sort((a, b) => (a.startDate < b.startDate ? -1 : 1))
  const last = own.pop()
  if (!last) return data
  const dates = new Map(data.sessions.map((s) => [s.id, s.date]))
  return {
    ...data,
    enrolments: [...others, ...own, { ...last, endDate: today }],
    attendance: data.attendance.filter((a) => a.studentId !== studentId || (dates.get(a.sessionId) ?? today) <= today),
  }
}

/** Changes the rules from this month on. Earlier terms keep what they were billed under. */
export function changeRules(data: StudioData, today: ISODate, patch: Partial<Pick<Settings, 'termFee' | 'classCount' | 'extraClassCharge' | 'joinRule'>>): StudioData {
  const settings = { ...data.settings, ...patch }
  const { termFee: fee, classCount, extraClassCharge, joinRule } = settings
  return { ...data, settings, terms: data.terms.map((t) => (t.billingMonth >= monthOf(today) ? { ...t, fee, classCount, extraClassCharge, joinRule } : t)) }
}

/** Why the first billed month can't change any more, or null if it can. */
export const billingStartProblem = (data: StudioData): string | null =>
  data.payments.length ? 'It can’t change now that a payment is recorded.'
    : data.sessions.some((s) => s.marked) ? 'It can’t change now that a class is marked.' : null

/** Drops the terms before the new month. Run `settle` after, which opens any that are missing. */
export function changeBillingStart(data: StudioData, today: ISODate, month: Month): StudioData {
  const problem = billingStartProblem(data)
  if (problem) throw new Error(problem)
  if (month > addMonths(monthOf(today), 1)) throw new Error('Billing can start next month at the latest.')
  return { ...data, settings: { ...data.settings, billingStartMonth: month }, terms: data.terms.filter((t) => t.billingMonth >= month) }
}

/**
 * Run after every change and when the date moves on: opens the terms that have fallen due
 * and records which credit each visit uses.
 */
export function settle(data: StudioData, today: ISODate): StudioData {
  const book = createBook(data, today)
  const have = new Set(data.terms.map((t) => `${t.studentId}|${t.billingMonth}`))
  const opened = data.students.flatMap((s) =>
    monthRange(maxOf(data.settings.billingStartMonth, monthOf(s.joinDate)), monthOf(today))
      .filter((m) => book.isBilled(s, m) && !have.has(`${s.id}|${m}`))
      .map((m) => book.termFor(s, m)))
  const uses = new Map(data.students.flatMap((s) => book.allVisits(s.id).map((v) => [`${v.sessionId}#${s.id}`, v.creditKey] as const)))
  return {
    ...data,
    terms: opened.length ? [...data.terms, ...opened] : data.terms,
    attendance: data.attendance.map((a) => {
      const creditKey = a.kind === 'visit' ? (uses.get(`${a.sessionId}#${a.studentId}`) ?? null) : null
      return creditKey === a.creditKey ? a : { ...a, creditKey }
    }),
  }
}
