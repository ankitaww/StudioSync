import type { StudioData } from '../rules'
import { KEYS, TABLES } from './repository'

/** The checks a database would hold as constraints. */
export function validate(data: StudioData): void {
  const unique = (what: string, keys: string[]) => {
    if (new Set(keys).size !== keys.length) throw new Error(`Duplicate ${what}`)
  }
  for (const table of TABLES) unique(table, (data[table] as never[]).map(KEYS[table] as (row: never) => string))
  // A credit belongs to one student, so its key is only unique together with theirs.
  unique('use of a credit', data.attendance.filter((a) => a.creditKey !== null).map((a) => `${a.studentId}|${a.creditKey}`))

  const rupees = (what: string, n: number, min = 0) => {
    if (!Number.isSafeInteger(n) || n < min) throw new Error(`${what} must be in whole rupees`)
  }
  rupees('Term fee', data.settings.termFee)
  rupees('Extra class charge', data.settings.extraClassCharge)
  if (!Number.isInteger(data.settings.classCount) || data.settings.classCount < 1) throw new Error('A term needs at least one class')
  for (const p of data.payments) rupees('A payment', p.amount, 1)
  for (const b of data.batches) {
    if (new Set(b.days).size < 2) throw new Error('A batch needs at least two days')
    if (!Number.isInteger(b.seats) || b.seats < 1) throw new Error('A batch needs at least one seat')
  }

  const students = new Set(data.students.map((s) => s.id))
  const batches = new Set(data.batches.map((b) => b.id))
  const sessions = new Set(data.sessions.map((s) => s.id))
  const known = (what: string, ok: boolean) => { if (!ok) throw new Error(`${what} points to a missing record`) }
  for (const e of data.enrolments) known('An enrolment', students.has(e.studentId) && batches.has(e.batchId))
  for (const s of data.sessions) known('A class', batches.has(s.batchId))
  for (const t of data.terms) known('A term', students.has(t.studentId))
  for (const p of data.payments) known('A payment', students.has(p.studentId))
  for (const a of data.attendance) known('Attendance', students.has(a.studentId) && sessions.has(a.sessionId))
}
