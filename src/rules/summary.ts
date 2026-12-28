import type { Book } from './book'
import { lastDay, monthOf } from './dates'
import { createLending } from './lending'
import { byPaidOn, counts } from './payments'
import type { Batch, ISODate, Month, Payment, Student } from './types'

export interface AttendanceCount { present: number; marked: number }
export interface AttendanceRow { date: ISODate; batch: Batch; student: Student; status: 'present' | 'absent' }
export interface DueRow { student: Student; batch: Batch; carriedIn: number; billed: number; fines: number; received: number; due: number }

/** Present ÷ marked, or null when nothing was marked. */
export const attendanceRate = (c: AttendanceCount) => (c.marked ? c.present / c.marked : null)

/**
 * One month's figures, built from the same ledgers as the Fees screen. They always add up:
 * carriedIn + billed + fines − aheadBefore − upi − cash = due − ahead.
 */
export function monthSummary(book: Book, month: Month) {
  const students = book.billedIn(month)
  const ledgers = students.map((student) => ({ student, l: book.ledger(student.id, month) }))
  const sum = (f: (l: (typeof ledgers)[number]['l']) => number) => ledgers.reduce((a, x) => a + f(x.l), 0)
  const { due, ahead, upi, cash, total } = book.feeTotals(month)

  const attendance: AttendanceRow[] = book.studentsIn(month).flatMap((student) => book.ledger(student.id, month).slots.flatMap((s): AttendanceRow[] =>
    s.status === 'present' || s.status === 'absent' ? [{ date: s.date, batch: s.batch, student, status: s.status }] : []))
    .sort((a, b) => (a.date + a.batch.time + a.student.name < b.date + b.batch.time + b.student.name ? -1 : 1))
  const count = (rows: AttendanceRow[]): AttendanceCount => ({ present: rows.filter((r) => r.status === 'present').length, marked: rows.length })

  const live = month === book.currentMonth
  const seatsOn = live ? book.today : lastDay(month)
  const dues: DueRow[] = ledgers.filter((x) => x.l.balance > 0)
    .map(({ student, l }) => ({ student, batch: book.currentBatch(student.id), carriedIn: l.opening, billed: l.charge, fines: l.fines, received: l.received, due: l.balance }))
    .sort((a, b) => b.due - a.due || a.student.name.localeCompare(b.student.name))
  const payments: Payment[] = book.data.payments.filter((p) => monthOf(p.paidOn) === month).sort(byPaidOn)

  return {
    month, live, seatsOn, total, due, ahead, upi, cash,
    billed: sum((l) => l.charge),
    /** For damaged or lost items, kept apart from fees. */
    fines: sum((l) => l.fines),
    /** How much of what is still due is fines, old ones included. */
    finesDue: sum((l) => l.finesDue),
    /** Owed from earlier months. */
    carriedIn: sum((l) => Math.max(0, l.opening)),
    /** Paid ahead in earlier months, used against this one. */
    aheadBefore: sum((l) => Math.max(0, -l.opening)),
    attendance, overall: count(attendance),
    batches: book.data.batches.map((batch) => ({ batch, ...count(attendance.filter((r) => r.batch.id === batch.id)), filled: book.roster(batch.id, seatsOn).length })),
    dues,
    /** Who had what on that last day, whoever is latest first. */
    itemsOut: createLending(book.data, seatsOn).holders.flatMap((h) => h.loans),
    /** Everything recorded for the month, voided payments included. Only `counts` ones are in the totals. */
    payments, paymentsTotal: payments.filter(counts).reduce((a, p) => a + p.amount, 0),
  }
}
export type MonthSummary = ReturnType<typeof monthSummary>
