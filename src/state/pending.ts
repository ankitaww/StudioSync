import { diff, KEYS, keyOf, same, type Changes, type Row, type Table } from '../data/repository'
import { keepReceiptCounter, settle, type Attendance, type ISODate, type Payment, type Settings, type StudioData } from '../rules'
import { validate } from '../data/validate'

export type Change = (data: StudioData, today: ISODate) => StudioData

/** A change that is on screen but not saved yet. */
export interface Pending {
  change: Change
  /** The date the change was made on, and the date it moved to: they differ only when the day moves on. */
  from: ISODate
  to: ISODate
  /** The records it was made against. */
  base: StudioData
  /** The rows it changed itself, leaving out what is worked out from them. */
  own: Changes
}

// Worked out by the app or the database, so a difference here isn't someone's edit.
const edited = (table: Table | 'settings', row: Row | Settings): unknown => {
  if (table === 'settings') return { ...(row as Settings), nextReceiptNo: 0 }
  if (table === 'payments') return { ...(row as Payment), receiptNo: 0 }
  if (table === 'attendance') return { ...(row as Attendance), creditKey: null }
  return row
}
const alike = (table: Table | 'settings', a: Row | Settings | undefined, b: Row | Settings | undefined) =>
  a === b || (a !== undefined && b !== undefined && same(edited(table, a), edited(table, b)))

export function ownChanges(from: StudioData, to: StudioData): Changes {
  const all = diff(from, to)
  const tables = all.tables.map(({ table, upsert, remove }) => {
    const old = new Map((from[table] as Row[]).map((r) => [keyOf(table)(r), r]))
    return { table, remove, upsert: upsert.filter((r) => !alike(table, old.get(keyOf(table)(r)), r)) }
  }).filter((t) => t.upsert.length || t.remove.length)
  return all.settings && !alike('settings', from.settings, all.settings) ? { settings: all.settings, tables } : { tables }
}

/** Runs a change on some records, then everything that follows from it. */
export function run({ change, from, to }: Pick<Pending, 'change' | 'from' | 'to'>, data: StudioData) {
  const numbers = new Map(data.payments.map((p) => [p.id, p.receiptNo]))
  const changed = keepReceiptCounter(change(data, from), data.settings.nextReceiptNo)
  // Undo brings back rows as they were, which can be from before a number was confirmed.
  const made = { ...changed, payments: changed.payments.map((p) => (numbers.has(p.id) && numbers.get(p.id) !== p.receiptNo ? { ...p, receiptNo: numbers.get(p.id)! } : p)) }
  const next = settle(made, to)
  validate(next)
  return { own: ownChanges(data, made), next }
}

const rowsByKey = (data: StudioData, table: Table) => new Map((data[table] as Row[]).map((r) => [(KEYS[table] as (row: Row) => string)(r), r]))

/** Whether the records already hold everything a change set out to do. */
export function alreadyIn({ own }: Pending, data: StudioData): boolean {
  if (own.settings && !alike('settings', own.settings, data.settings)) return false
  return own.tables.every(({ table, upsert, remove }) => {
    const rows = rowsByKey(data, table)
    return upsert.every((r) => alike(table, r, rows.get(keyOf(table)(r)))) && remove.every((k) => !rows.has(k))
  })
}

/** Whether someone else has since changed a row this change touches. */
export function clashes({ own, base }: Pick<Pending, 'own' | 'base'>, data: StudioData): boolean {
  if (own.settings && !alike('settings', base.settings, data.settings)) return true
  return own.tables.some(({ table, upsert, remove }) => {
    const was = rowsByKey(base, table)
    const now = rowsByKey(data, table)
    return [...upsert.map(keyOf(table)), ...remove].some((k) => !alike(table, was.get(k), now.get(k)))
  })
}

/** Whether a rerun reached rows the person never saw, such as a student added to the class on another device. */
export function reachesFurther(before: Changes, after: Changes): boolean {
  return after.tables.some(({ table, upsert, remove }) => {
    // Bills follow the rules, so a rule change is meant to reach new ones too.
    if (table === 'terms') return false
    const old = before.tables.find((t) => t.table === table)
    const known = new Set([...(old?.upsert ?? []).map(keyOf(table)), ...(old?.remove ?? [])])
    return [...upsert.map(keyOf(table)), ...remove].some((k) => !known.has(k))
  })
}
