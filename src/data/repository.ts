import type { StudioData } from '../rules'

/** The unique key of each table's rows. */
export const KEYS = {
  students: (r) => r.id,
  batches: (r) => r.id,
  enrolments: (r) => r.id,
  holidays: (r) => r.date,
  sessions: (r) => r.id,
  terms: (r) => `${r.studentId}|${r.billingMonth}`,
  payments: (r) => r.id,
  attendance: (r) => `${r.sessionId}#${r.studentId}`,
  items: (r) => r.id,
  loans: (r) => r.id,
  loanReturns: (r) => r.id,
  fines: (r) => r.id,
} satisfies { [T in Table]: (row: StudioData[T][number]) => string }

export type Table = Exclude<keyof StudioData, 'settings'>
export const TABLES = Object.keys(KEYS) as Table[]
/** Nothing recorded yet, whatever the settings say. */
export const isBlank = (data: StudioData) => TABLES.every((t) => data[t].length === 0)

export type Row = StudioData[Table][number]
export const keyOf = (table: Table) => KEYS[table] as (row: Row) => string

/** Rows to write and remove, table by table. A database can run one of these as a transaction. */
export interface Changes {
  settings?: StudioData['settings']
  tables: { table: Table; upsert: Row[]; remove: string[] }[]
}

/** Same content, whatever order the fields are in: a database hands them back in its own order. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((k) => k in b && same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

export function diff(from: StudioData, to: StudioData): Changes {
  const changes: Changes = { tables: [] }
  if (!same(from.settings, to.settings)) changes.settings = to.settings
  for (const table of TABLES) {
    if (from[table] === to[table]) continue
    const key = keyOf(table)
    const old = new Map((from[table] as Row[]).map((r) => [key(r), r]))
    const upsert = (to[table] as Row[]).filter((r) => !same(old.get(key(r)), r))
    const kept = new Set((to[table] as Row[]).map(key))
    const remove = [...old.keys()].filter((k) => !kept.has(k))
    if (upsert.length || remove.length) changes.tables.push({ table, upsert, remove })
  }
  return changes
}
export const isEmpty = (c: Changes) => !c.settings && c.tables.length === 0

/** Applies saved changes with the receipt numbers they were given. */
export function applySaved(data: StudioData, changes: Changes, receipts: Receipts): StudioData {
  const old = new Map(data.payments.map((p) => [p.id, p.receiptNo]))
  const next = applyChanges(data, changes)
  const payments = next.payments.map((p) => {
    const receiptNo = old.get(p.id) ?? receipts[p.id] ?? p.receiptNo
    return receiptNo === p.receiptNo ? p : { ...p, receiptNo }
  })
  const nextReceiptNo = Math.max(data.settings.nextReceiptNo, ...Object.values(receipts).map((n) => n + 1))
  return { ...next, payments, settings: { ...next.settings, nextReceiptNo } }
}

export function applyChanges(data: StudioData, changes: Changes): StudioData {
  const next = { ...data, settings: changes.settings ?? data.settings }
  for (const { table, upsert, remove } of changes.tables) {
    const key = keyOf(table)
    const gone = new Set(remove)
    const fresh = new Map(upsert.map((r) => [key(r), r]))
    const rows = (data[table] as Row[]).filter((r) => !gone.has(key(r))).map((r) => {
      const updated = fresh.get(key(r))
      fresh.delete(key(r))
      return updated ?? r
    })
    Object.assign(next, { [table]: [...rows, ...fresh.values()] })
  }
  return next
}

/** Someone else saved first, so a change was refused. Load again before retrying. */
export class StaleError extends Error {}
/** No answer. A save may or may not have gone through. */
export class UnreachableError extends Error {}

/** The receipt number each new payment was given, by payment id. */
export type Receipts = Record<string, number>

/** Where the records live. Swap this for a database without touching the rules or screens. */
export interface Repository {
  /** null when nothing has been saved yet. */
  load(): Promise<StudioData | null>
  /**
   * All or nothing. Rejects if the result would break a rule in `validate`, or with a StaleError if the
   * records have changed since they were last loaded here. Gives new payments their receipt numbers,
   * whatever number they came with, and never changes the number of an old one.
   */
  commit(changes: Changes): Promise<Receipts>
  replace(data: StudioData): Promise<void>
  /** Called when the records were changed somewhere else. */
  subscribe(onChange: () => void): () => void
}
