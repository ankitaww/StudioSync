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
} satisfies { [T in Table]: (row: StudioData[T][number]) => string }

export type Table = Exclude<keyof StudioData, 'settings'>
export const TABLES = Object.keys(KEYS) as Table[]
/** Nothing recorded yet, whatever the settings say. */
export const isBlank = (data: StudioData) => TABLES.every((t) => data[t].length === 0)

type Row = StudioData[Table][number]
const keyOf = (table: Table) => KEYS[table] as (row: Row) => string

/** Rows to write and remove, table by table. A database can run one of these as a transaction. */
export interface Changes {
  settings?: StudioData['settings']
  tables: { table: Table; upsert: Row[]; remove: string[] }[]
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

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

/** Where the records live. Swap this for a database without touching the rules or screens. */
export interface Repository {
  /** null when nothing has been saved yet. */
  load(): Promise<StudioData | null>
  /** All or nothing. Rejects if the result would break a rule in `validate`. */
  commit(changes: Changes): Promise<void>
  replace(data: StudioData): Promise<void>
  /** Called when the records were changed somewhere else. */
  subscribe(onChange: () => void): () => void
}
