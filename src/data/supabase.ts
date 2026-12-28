import type { Payment, StudioData } from '../rules'
import { DATA_VERSION } from './migrate'
import { StaleError, TABLES, UnreachableError, type Changes, type Receipts, type Repository, type Row, type Table } from './repository'
import { validate } from './validate'

type Raw = Record<string, unknown>
/** What is needed from the database. Tests run it on a local Postgres instead. */
export interface Api {
  /** Rows `from` to `to` in the order they were added, and how many there are in all. The database may cap how many it returns. */
  page(table: string, columns: string, from: number, to: number): Promise<{ rows: Raw[]; count: number }>
  settings(columns: string): Promise<Raw | null>
  call(name: 'commit_changes' | 'replace_records', args: Raw): Promise<unknown>
  /** Called when any device saves, with the new revision if known, and after a dropped connection returns. */
  listen(onChange: (revision?: number) => void): () => void
}

const COLUMNS: { [T in Table | 'settings']: (keyof (T extends Table ? StudioData[T][number] : StudioData['settings']) & string)[] } = {
  settings: ['termFee', 'classCount', 'extraClassCharge', 'joinRule', 'billingStartMonth', 'creditExpiryMonths', 'instituteName', 'nextReceiptNo'],
  students: ['id', 'name', 'phone', 'joinDate', 'openingBalance', 'openingCredits'],
  batches: ['id', 'level', 'schedules', 'time', 'seats'],
  enrolments: ['id', 'studentId', 'batchId', 'startDate', 'endDate'],
  holidays: ['date', 'name'],
  sessions: ['id', 'batchId', 'date', 'status', 'marked'],
  terms: ['studentId', 'billingMonth', 'fee', 'classCount', 'extraClassCharge', 'joinRule'],
  payments: ['id', 'studentId', 'amount', 'mode', 'paidOn', 'receiptNo', 'voidedOn', 'voidReason'],
  attendance: ['sessionId', 'studentId', 'kind', 'status', 'creditKey'],
  items: ['id', 'name', 'category', 'quantity', 'note', 'replacementCost', 'retired'],
  loans: ['id', 'itemId', 'studentId', 'quantity', 'lentOn', 'dueOn', 'eventName'],
  loanReturns: ['id', 'loanId', 'quantity', 'returnedOn', 'condition', 'note', 'resolvedOn', 'writtenOff'],
  fines: ['id', 'returnId', 'amount', 'chargedOn', 'cancelledOn', 'cancelReason'],
}
const snake = (name: string) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
const columnsOf = (table: Table | 'settings') => COLUMNS[table].map(snake).join(',')
const toRow = (table: Table | 'settings', row: object): Raw => Object.fromEntries(COLUMNS[table].map((c) => [snake(c), (row as Raw)[c]]))
const fromRow = (table: Table | 'settings', row: Raw) => Object.fromEntries(COLUMNS[table].map((c) => [c, row[snake(c)]]))

/** Supabase returns at most 1,000 rows at a time, without saying so. */
const PAGE = 1000

export function supabaseRepository(api: Api): Repository {
  /** What this device's records are based on. null until there are any. */
  let revision: number | null = null

  const readSettings = async () => {
    const row = await api.settings(`${columnsOf('settings')},revision,data_version`)
    if (row && (row.data_version as number) > DATA_VERSION) throw new Error('These records need a newer version of Studio Sync. Reload the page.')
    if (row && (row.data_version as number) < DATA_VERSION) throw new Error('The database needs updating first. Run the newest files in supabase/migrations.')
    return row
  }
  const readTable = async (table: Table) => {
    const rows: Row[] = []
    for (;;) {
      const page = await api.page(snake(table), columnsOf(table), rows.length, rows.length + PAGE - 1)
      rows.push(...page.rows.map((r) => fromRow(table, r) as unknown as Row))
      if (rows.length === page.count) return rows
      // Rows came or went between pages. The revision will have moved too.
      if (!page.rows.length || rows.length > page.count) return null
    }
  }
  return {
    async load() {
      for (let attempt = 0; attempt < 5; attempt++) {
        const before = await readSettings()
        if (!before) {
          revision = null
          return null
        }
        const tables = await Promise.all(TABLES.map(readTable))
        const after = await readSettings()
        // Someone saved while this was loading, so the tables may not belong together.
        if (after?.revision !== before.revision) continue
        if (tables.some((t) => t === null)) throw new Error('Some records didn’t arrive. Reload the page.')
        const data = { settings: fromRow('settings', before), ...Object.fromEntries(TABLES.map((t, i) => [t, tables[i]])) } as unknown as StudioData
        validate(data)
        revision = before.revision as number
        return data
      }
      throw new Error('The records kept changing while they were loading. Try again.')
    },
    async commit(changes: Changes) {
      const sent = {
        settings: changes.settings ? toRow('settings', changes.settings) : null,
        tables: changes.tables.map(({ table, upsert, remove }) => ({ table: snake(table), remove, upsert: upsert.map((r) => toRow(table, r)) })),
      }
      const done = (await api.call('commit_changes', { p_version: DATA_VERSION, p_revision: revision, p_changes: sent })) as { revision: number; receipts: Receipts }
      const added = changes.tables.flatMap((t) => (t.table === 'payments' ? (t.upsert as Payment[]) : []))
      if (typeof done?.revision !== 'number' || added.some((p) => done.receipts[p.id] !== undefined && !Number.isInteger(done.receipts[p.id]))) throw new UnreachableError('The database gave an answer that makes no sense.')
      revision = done.revision
      return done.receipts
    },
    async replace(data) {
      validate(data)
      const sent = { settings: toRow('settings', data.settings), ...Object.fromEntries(TABLES.map((t) => [snake(t), data[t].map((r) => toRow(t, r))])) }
      const done = (await api.call('replace_records', { p_version: DATA_VERSION, p_revision: revision, p_data: sent })) as { revision: number }
      revision = done.revision
    },
    // This device hears its own saves too, and already has those.
    subscribe: (onChange) => api.listen((changed) => { if (changed === undefined || changed !== revision) onChange() }),
  }
}

/** Turns a refusal from the database into the errors the store knows. */
export function databaseError(error: { message: string; code?: string }, status: number): Error {
  const code = /studio:(\w+)/.exec(error.message)?.[1]
  if (code === 'stale') return new StaleError('Another device saved first.')
  if (code === 'version') return new Error('Studio Sync has been updated. Reload the page and try again.')
  if (code === 'not_owner') return new Error('This account can’t change these records.')
  if (status === 401) return new Error('You’ve been logged out. Log in again.')
  if (error.code === '57014') return new Error('The database took too long.')
  // A database code means it answered and refused. Anything else may have gone through before the connection dropped.
  if (error.code && /^[0-9A-Z]{5}$/.test(error.code)) return new Error(error.code === 'P0001' ? `${error.message}.`.replace('..', '.') : 'The database refused this because it breaks one of its checks.')
  if (status >= 400 && status < 500) return new Error('The database refused this.')
  return new UnreachableError('There’s no connection.')
}
