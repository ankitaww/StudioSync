import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import type { StudioData } from '../rules'
import { databaseError, type Api } from './supabase'

export const OWNER = '00000000-0000-0000-0000-000000000001'
export const OTHER = '00000000-0000-0000-0000-000000000002'
const read = (path: string) => readFileSync(new URL(`../../supabase/${path}`, import.meta.url), 'utf8')

export const migrations = () => readdirSync(new URL('../../supabase/migrations/', import.meta.url)).sort()

/** Records in the shape they had in version 5. */
export const withoutLending = (data: StudioData) => Object.fromEntries(Object.entries(data).filter(([table]) => !['items', 'loans', 'loanReturns', 'fines'].includes(table)))

/** A real Postgres in memory with the app's migrations. Only for tests. */
export async function testDatabase(files = migrations()) {
  const db = new PGlite({ parsers: { 1082: (s: string) => s, 20: (s: string) => Number(s) } })
  await db.exec(read('tests/stand-in.sql'))
  for (const file of files) await db.exec(read(`migrations/${file}`))
  await db.exec(`insert into private.owner (user_id) values ('${OWNER}')`)

  /** Runs one query the way Supabase does: as this user, in its own transaction. null is signed out. */
  const as = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) => db.transaction(async (tx) => {
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}; set local request.jwt.claims = '${JSON.stringify(user ? { sub: user } : {})}'`)
    return (await tx.query<T>(sql, params)).rows
  })
  const listeners = new Set<(revision?: number) => void>()
  /** One device. `cap` is the most rows one request returns. */
  const device = (user: string | null = OWNER, cap = 1000): Api & { down: boolean; loseAnswer: boolean } => {
    const online = () => { if (api.down) throw databaseError({ message: 'fetch failed' }, 0) }
    const api = {
      down: false, loseAnswer: false,
      page: async (table: string, columns: string, from: number, to: number) => {
        online()
        const rows = await as(user, `select ${columns} from public.${table} order by position offset ${from} limit ${Math.min(cap, to - from + 1)}`)
        return { rows, count: (await as<{ n: number }>(user, `select count(*)::int as n from public.${table}`))[0]!.n }
      },
      settings: async (columns: string) => { online(); return (await as(user, `select ${columns} from public.settings`))[0] ?? null },
      call: async (name: string, args: Record<string, unknown>) => {
        online()
        const names = Object.keys(args)
        try {
          const rows = await as<{ r: { revision: number } }>(user, `select public.${name}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`, Object.values(args))
          listeners.forEach((l) => l(rows[0]!.r.revision))
          if (api.loseAnswer) { api.loseAnswer = false; throw databaseError({ message: 'fetch failed' }, 0) }
          return rows[0]!.r
        } catch (e) {
          if (e instanceof Error && 'code' in e) throw databaseError(e as Error & { code: string }, 400)
          throw e
        }
      },
      listen: (l: (revision?: number) => void) => { listeners.add(l); return () => void listeners.delete(l) },
    }
    return api
  }
  /** Back to no records, which is much quicker than starting a new database. */
  const reset = async () => {
    listeners.clear()
    await db.exec('truncate public.settings, public.students, public.batches, public.enrolments, public.holidays, public.sessions, public.terms, public.payments, public.attendance, public.items, public.loans, public.loan_returns, public.fines')
  }
  return { db, as, device, reset, apply: (file: string) => db.exec(read(`migrations/${file}`)) }
}
