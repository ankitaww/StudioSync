import type { StudioData } from '../rules'

type Raw = Record<string, unknown>
const rows = (table: unknown) => table as Raw[]

/**
 * One step per change in the shape of the records. MIGRATIONS[n] turns version n into n + 1.
 * Never edit a step once people have saved data with it; add a new one.
 */
const MIGRATIONS: ((data: Raw) => Raw)[] = [
  // 0 → 1: records had no version. Nothing else changed.
  (data) => data,
  // 1 → 2: a batch's days became dated schedules, so a change leaves the past alone.
  (data) => ({ ...data, batches: rows(data.batches).map(({ days, ...batch }) => ({ ...batch, schedules: [{ from: '2000-01-01', days }] })) }),
  // 2 → 3: receipt numbers in date order, voiding, and the institute's name.
  (data) => {
    const inOrder = rows(data.payments).map((p, i) => ({ id: p.id, paidOn: String(p.paidOn), i })).sort((a, b) => (a.paidOn < b.paidOn ? -1 : a.paidOn > b.paidOn ? 1 : a.i - b.i))
    const numbers = new Map(inOrder.map((p, i) => [p.id, i + 1]))
    return {
      ...data,
      payments: rows(data.payments).map((p) => ({ ...p, receiptNo: numbers.get(p.id), voidedOn: null, voidReason: '' })),
      settings: { ...(data.settings as Raw), instituteName: '', nextReceiptNo: inOrder.length + 1 },
    }
  },
  // 3 → 4: what a student owed before the app was used.
  (data) => ({ ...data, students: rows(data.students).map((s) => ({ ...s, openingBalance: 0 })) }),
  // 4 → 5: compensation classes a student had left before the app was used.
  (data) => ({ ...data, students: rows(data.students).map((s) => ({ ...s, openingCredits: 0 })) }),
  // 5 → 6: items lent to students, and fines for damaged or lost ones.
  (data) => ({ ...data, items: [], loans: [], loanReturns: [], fines: [] }),
]
export const DATA_VERSION = MIGRATIONS.length

/** The tables each version had, so a missing one is noticed whatever version a file is from. */
const FIRST = ['students', 'batches', 'enrolments', 'holidays', 'sessions', 'terms', 'payments', 'attendance']
const tablesAt = (version: number) => (version >= 6 ? [...FIRST, 'items', 'loans', 'loanReturns', 'fines'] : FIRST)

const isObject = (x: unknown): x is Raw => typeof x === 'object' && x !== null && !Array.isArray(x)

/** Brings saved records of any earlier version up to date. Throws if they are damaged or newer than this app. */
export function migrate(saved: unknown): { data: StudioData; from: number } {
  if (!isObject(saved)) throw new Error('The saved records are damaged.')
  const { version = 0, ...rest } = saved
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) throw new Error('The saved records are damaged.')
  if (version > DATA_VERSION) throw new Error('These records come from a newer version of Studio Sync. Update the app by reloading it, then try again.')
  if (!isObject(rest.settings) || tablesAt(version).some((t) => !Array.isArray(rest[t]) || !(rest[t] as unknown[]).every(isObject))) throw new Error('The saved records are incomplete.')
  const data = MIGRATIONS.slice(version).reduce((d, step) => step(d), rest)
  return { data: data as unknown as StudioData, from: version }
}

export const withVersion = (data: StudioData) => ({ version: DATA_VERSION, ...data })
