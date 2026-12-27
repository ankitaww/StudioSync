import { firstDay, lastDay, sessionId, type StudioData } from '../rules'
import { KEYS, TABLES, type Table } from './repository'

export const MAX_OPENING_CREDITS = 99

type Check = (x: unknown) => boolean
const text: Check = (x) => typeof x === 'string'
const id: Check = (x) => typeof x === 'string' && x !== ''
const number: Check = (x) => typeof x === 'number' && Number.isFinite(x)
const flag: Check = (x) => typeof x === 'boolean'
const month: Check = (x) => typeof x === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(x)
const date: Check = (x) => typeof x === 'string' && month(x.slice(0, 7)) && /^\d{4}-\d\d-\d\d$/.test(x) && x >= firstDay(x.slice(0, 7)) && x <= lastDay(x.slice(0, 7))
const time: Check = (x) => typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x)
const oneOf = (...values: string[]): Check => (x) => values.includes(x as string)
const orNull = (check: Check): Check => (x) => x === null || check(x)
const weekdays: Check = (x) => Array.isArray(x) && x.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)

const schedules: Check = (x) => Array.isArray(x) && x.length > 0 && x.every((s) => typeof s === 'object' && s !== null && date(s.from) && weekdays(s.days))

/** The type of every field. A new field needs a line here and a step in migrate.ts. */
const SETTINGS: { [F in keyof StudioData['settings']]: Check } = {
  termFee: number, classCount: number, extraClassCharge: number, joinRule: oneOf('part', 'full'), billingStartMonth: month, creditExpiryMonths: orNull(number),
  instituteName: text, nextReceiptNo: number,
}
const FIELDS: { [T in Table]: { [F in keyof StudioData[T][number]]: Check } } = {
  students: { id, name: id, phone: text, joinDate: date, openingBalance: number, openingCredits: number },
  batches: { id, level: oneOf('Beginners', 'Intermediate', 'Advanced'), schedules, time, seats: number },
  enrolments: { id, studentId: id, batchId: id, startDate: date, endDate: orNull(date) },
  holidays: { date, name: text },
  sessions: { id, batchId: id, date, status: oneOf('scheduled', 'cancelled'), marked: flag },
  terms: { studentId: id, billingMonth: month, fee: number, classCount: number, extraClassCharge: number, joinRule: oneOf('part', 'full') },
  payments: { id, studentId: id, amount: number, mode: oneOf('UPI', 'Cash'), paidOn: date, receiptNo: number, voidedOn: orNull(date), voidReason: text },
  attendance: { sessionId: id, studentId: id, kind: oneOf('regular', 'visit'), status: oneOf('present', 'absent'), creditKey: orNull(id) },
}

/** The checks a database would hold as constraints. */
export function validate(data: StudioData): void {
  const shape = (what: string, row: object, fields: Record<string, Check>) => {
    for (const [name, check] of Object.entries(fields)) if (!check((row as Record<string, unknown>)[name])) throw new Error(`The ${what} records have a bad ${name}`)
  }
  shape('settings', data.settings, SETTINGS)
  for (const table of TABLES) for (const row of data[table]) shape(table, row, FIELDS[table])

  const unique = (what: string, keys: string[]) => {
    if (new Set(keys).size !== keys.length) throw new Error(`Duplicate ${what}`)
  }
  for (const table of TABLES) unique(table, (data[table] as never[]).map(KEYS[table] as (row: never) => string))
  // A credit belongs to one student, so its key is only unique together with theirs.
  unique('use of a credit', data.attendance.filter((a) => a.creditKey !== null).map((a) => `${a.studentId}|${a.creditKey}`))

  unique('receipt number', data.payments.map((p) => String(p.receiptNo)))
  if (!Number.isInteger(data.settings.nextReceiptNo) || data.payments.some((p) => !Number.isInteger(p.receiptNo) || p.receiptNo < 1 || p.receiptNo >= data.settings.nextReceiptNo)) throw new Error('The receipt numbers are out of step')

  const rupees = (what: string, n: number, min = 0) => {
    if (!Number.isSafeInteger(n) || n < min) throw new Error(`${what} must be in whole rupees`)
  }
  rupees('Term fee', data.settings.termFee)
  rupees('Extra class charge', data.settings.extraClassCharge)
  if (!Number.isInteger(data.settings.classCount) || data.settings.classCount < 1) throw new Error('A term needs at least one class')
  for (const s of data.students) {
    rupees('An amount already owed', s.openingBalance)
    if (!Number.isInteger(s.openingCredits) || s.openingCredits < 0 || s.openingCredits > MAX_OPENING_CREDITS) throw new Error(`Compensation classes left must be a whole number up to ${MAX_OPENING_CREDITS}`)
  }
  for (const p of data.payments) rupees('A payment', p.amount, 1)
  for (const b of data.batches) {
    if (b.schedules.some((s) => new Set(s.days).size < 2)) throw new Error('A batch needs at least two days')
    if (b.schedules.some((s, i) => i > 0 && s.from <= b.schedules[i - 1]!.from)) throw new Error('A batch’s days are out of order')
    if (!Number.isInteger(b.seats) || b.seats < 1) throw new Error('A batch needs at least one seat')
  }

  const enrolled = new Set(data.enrolments.map((e) => e.studentId))
  if (data.students.some((s) => !enrolled.has(s.id))) throw new Error('A student has no batch')

  const students = new Set(data.students.map((s) => s.id))
  const batches = new Set(data.batches.map((b) => b.id))
  const sessions = new Set(data.sessions.map((s) => s.id))
  const known = (what: string, ok: boolean) => { if (!ok) throw new Error(`${what} points to a missing record`) }
  for (const e of data.enrolments) known('An enrolment', students.has(e.studentId) && batches.has(e.batchId))
  for (const s of data.sessions) known('A class', batches.has(s.batchId) && s.id === sessionId(s.batchId, s.date))
  for (const t of data.terms) known('A term', students.has(t.studentId))
  for (const p of data.payments) known('A payment', students.has(p.studentId))
  for (const a of data.attendance) known('Attendance', students.has(a.studentId) && sessions.has(a.sessionId))
}
