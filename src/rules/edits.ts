import { createBook, splitSessionId } from './book'
import { addDays, monthOf, weekday } from './dates'
import type { Attendance, Batch, ISODate, Student, StudioData } from './types'

const editRow = <T extends { id: string }>(rows: T[], id: string, patch: Partial<T>) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r))

export const editStudent = (data: StudioData, id: string, patch: Partial<Pick<Student, 'name' | 'phone' | 'openingBalance' | 'openingCredits'>>): StudioData =>
  ({ ...data, students: editRow<Student>(data.students, id, patch) })

/** Why a student's joining date can't move to `date`, or null if it can. */
export function joinDateProblem(data: StudioData, today: ISODate, id: string, date: ISODate): string | null {
  const book = createBook(data, today)
  const marked = new Set(data.sessions.filter((s) => s.marked && s.date < date).map((s) => s.id))
  if (data.attendance.some((a) => a.studentId === id && marked.has(a.sessionId))) return 'A class before this date is already marked for them.'
  if (data.payments.some((p) => p.studentId === id && p.paidOn < date)) return 'They have a payment from before this date.'
  if (book.allVisits(id).some((v) => v.date < date)) return 'They have a visit booked before this date.'
  const left = book.leftOn(id)
  return left !== null && date > left ? 'They left before this date.' : null
}

/** Moves the first day, and the enrolment and terms with it. Run `settle` after, which opens any earlier terms. */
export function changeJoinDate(data: StudioData, today: ISODate, id: string, date: ISODate): StudioData {
  const problem = joinDateProblem(data, today, id, date)
  if (problem) throw new Error(problem)
  const others = data.enrolments.filter((e) => e.studentId !== id)
  const [first, ...rest] = data.enrolments.filter((e) => e.studentId === id && (e.endDate === null || e.endDate >= date)).sort((a, b) => (a.startDate < b.startDate ? -1 : 1))
  if (!first) return data
  return {
    ...data,
    students: editRow(data.students, id, { joinDate: date }),
    enrolments: [...others, { ...first, startDate: date }, ...rest],
    terms: data.terms.filter((t) => t.studentId !== id || t.billingMonth >= monthOf(date)),
  }
}

/** Level, time and seats have no dates: a change shows on past classes too. */
export function editBatch(data: StudioData, today: ISODate, id: string, patch: Pick<Batch, 'level' | 'time' | 'seats'>): StudioData {
  const taken = createBook(data, today).size(id)
  if (patch.seats < taken) throw new Error(`${taken} students are in this batch, so it needs at least ${taken} seats.`)
  return { ...data, batches: editRow(data.batches, id, patch) }
}

/** Visits booked on days the batch would no longer meet. */
export const visitsLost = (data: StudioData, batchId: string, from: ISODate, days: number[]): (Attendance & { date: ISODate })[] =>
  data.attendance.map((a) => ({ ...a, ...splitSessionId(a.sessionId) }))
    .filter((a) => a.kind === 'visit' && a.batchId === batchId && a.date >= from && !days.includes(weekday(a.date)))
    .sort((a, b) => (a.date < b.date ? -1 : 1))

/** New weekdays from tomorrow or later. Replaces any later change already planned. */
export function changeDays(data: StudioData, today: ISODate, batchId: string, from: ISODate, days: number[]): StudioData {
  if (from < addDays(today, 1)) throw new Error('New days can start from tomorrow at the earliest.')
  if (new Set(days).size < 2) throw new Error('Pick at least two days, so a month can hold 8 classes.')
  const batch = data.batches.find((b) => b.id === batchId)
  if (!batch) return data
  const kept = batch.schedules.filter((s) => s.from < from)
  const same = [...(kept.at(-1)?.days ?? [])].sort().join() === [...days].sort().join()
  const lost = new Set(visitsLost(data, batchId, from, days).map((v) => `${v.sessionId}#${v.studentId}`))
  return {
    ...data,
    batches: editRow(data.batches, batchId, { schedules: same ? kept : [...kept, { from, days }] }),
    attendance: data.attendance.filter((a) => !lost.has(`${a.sessionId}#${a.studentId}`)),
  }
}
