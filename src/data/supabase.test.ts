import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { addDays, addPayment, correctPayment, createBook, daysOn, sessionId, weekday, type StudioData } from '../rules'
import { emptyData } from './empty'
import { applyChanges, diff, StaleError } from './repository'
import { seed, SEED_TODAY as T } from './seed'
import { supabaseRepository } from './supabase'
import { OTHER, OWNER, testDatabase } from './testDatabase'

type Db = Awaited<ReturnType<typeof testDatabase>>
let base: Db
beforeAll(async () => { base = await testDatabase() }, 30_000)
beforeEach(() => base.reset())
const open = async (data: StudioData | null = seed(), cap?: number) => {
  const repo = supabaseRepository(base.device(OWNER, cap))
  await repo.load()
  if (data) await repo.replace(data)
  return repo
}
/** Every student, with every past class of their batch for months marked. */
function busy(): StudioData {
  const data = seed()
  data.sessions = []
  data.attendance = []
  for (const b of data.batches) for (let d = '2026-08-01'; d < T; d = addDays(d, 1)) if (daysOn(b, d).includes(weekday(d))) {
    const id = sessionId(b.id, d)
    data.sessions.push({ id, batchId: b.id, date: d, status: 'scheduled', marked: true })
    for (const s of data.students) data.attendance.push({ sessionId: id, studentId: s.id, kind: 'regular', status: 'present', creditKey: null })
  }
  return data
}

describe('loading', () => {
  it('gives back exactly what was saved', async () => {
    const repo = await open()
    expect(await repo.load()).toEqual(seed())
  })
  it('is null while there are no records', async () => {
    expect(await (await open(null)).load()).toBeNull()
  })
  it('gets every row past the 1,000 limit, in order', async () => {
    const data = busy()
    expect(data.attendance.length).toBeGreaterThan(3000)
    const loaded = (await (await open(data)).load())!
    expect(loaded.attendance).toEqual(data.attendance)
    // A lower limit set on the project still works.
    expect((await supabaseRepository(base.device(OWNER, 400)).load())!.attendance).toHaveLength(data.attendance.length)
  })
  it('starts again if someone saves half way through', async () => {
    await open()
    const other = supabaseRepository(base.device())
    const d = (await other.load())!
    const api = base.device()
    const page = api.page
    let once = true
    api.page = async (...a) => {
      const got = await page(...a)
      if (once) { once = false; await other.commit(diff(d, addPayment(d, 'x', 's2', 100, 'UPI', T))) }
      return got
    }
    expect((await supabaseRepository(api).load())!.payments).toHaveLength(30)
  })
  it('refuses records from another version', async () => {
    const repo = await open()
    await base.db.exec('update public.settings set data_version = 99')
    await expect(repo.load()).rejects.toThrow('newer version')
    await expect(repo.commit({ tables: [] })).rejects.toThrow('Reload the page')
  })
})

describe('who can get in', () => {
  const TABLES = ['settings', 'students', 'batches', 'enrolments', 'holidays', 'sessions', 'terms', 'payments', 'attendance']
  it('lets nobody but the owner read or write anything', async () => {
    await open()
    for (const t of TABLES) {
      expect((await base.as(OWNER, `select * from public.${t}`)).length).toBeGreaterThan(0)
      expect(await base.as(OTHER, `select * from public.${t}`)).toEqual([])
      await expect(base.as(null, `select * from public.${t}`)).rejects.toThrow('permission denied')
      // Not even the owner can write around the save functions.
      for (const who of [OWNER, OTHER, null]) for (const sql of [`delete from public.${t}`, `insert into public.${t} default values`, `truncate public.${t}`]) await expect(base.as(who, sql)).rejects.toThrow('permission denied')
    }
    for (const who of [OTHER, null]) {
      const args = `5, 1, '{"tables":[]}'`
      await expect(base.as(who, `select public.commit_changes(${args})`)).rejects.toThrow(who ? 'not_owner' : 'permission denied')
      await expect(base.as(who, `select public.replace_records(${args})`)).rejects.toThrow(who ? 'not_owner' : 'permission denied')
    }
    for (const who of [OWNER, OTHER, null]) await expect(base.as(who, 'select * from private.owner')).rejects.toThrow('permission denied')
    await expect(base.as(OWNER, `select private.write_rows('students', '[]')`)).rejects.toThrow('permission denied')
    expect(await base.as(OWNER, 'select public.am_owner() as yes')).toEqual([{ yes: true }])
    expect(await base.as(OTHER, 'select public.am_owner() as yes')).toEqual([{ yes: false }])
  })
  it('protects every table there is', async () => {
    const open = await base.db.query(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname in ('public', 'private') and relkind = 'r' and not relrowsecurity`)
    expect(open.rows).toEqual([])
  })
})

describe('saving', () => {
  it('refuses a save based on older records, and changes nothing', async () => {
    const a = await open()
    const b = supabaseRepository(base.device())
    const d = (await b.load())!
    await a.commit(diff(d, addPayment(d, 'a', 's2', 100, 'UPI', T)))
    await expect(b.commit(diff(d, addPayment(d, 'b', 's2', 200, 'UPI', T)))).rejects.toThrow(StaleError)
    expect((await b.load())!.payments.map((p) => p.id)).not.toContain('b')
  })
  it('numbers receipts itself and never reuses or changes one', async () => {
    const repo = await open()
    const d = (await repo.load())!
    const paid = addPayment(d, 'x', 's2', 100, 'UPI', T)
    paid.payments.at(-1)!.receiptNo = 999
    expect(await repo.commit(diff(d, paid))).toEqual({ x: 30 })
    const one = (await repo.load())!
    // Undo, then restore an older backup: the number stays used.
    await repo.commit(diff(one, d))
    await repo.replace(d)
    const again = (await repo.load())!
    expect(again.settings.nextReceiptNo).toBe(31)
    expect(await repo.commit(diff(again, correctPayment(again, T, 'p1', 'wrong', { id: 'y', amount: 5, mode: 'Cash', paidOn: T })))).toEqual({ y: 31 })
    const end = (await repo.load())!
    expect(end.payments.find((p) => p.id === 'p1')).toMatchObject({ voidedOn: T, receiptNo: again.payments.find((p) => p.id === 'p1')!.receiptNo })
  })
  it('is all or nothing', async () => {
    const repo = await open()
    const d = (await repo.load())!
    const bad = { ...addPayment(d, 'x', 's2', 100, 'UPI', T), holidays: [...d.holidays, { date: '2027-02-30', name: 'No such day' }] }
    await expect(repo.commit(diff(d, bad))).rejects.toThrow()
    expect(await repo.load()).toEqual(d)
    await expect(repo.replace({ ...d, students: [] })).rejects.toThrow()
    expect(await repo.load()).toEqual(d)
  })
  it('holds the same checks as the app', async () => {
    const repo = await open()
    const d = (await repo.load())!
    const used = d.attendance.find((a) => a.creditKey)!
    const free = d.sessions.find((s) => !d.attendance.some((a) => a.sessionId === s.id && a.studentId === used.studentId))!
    const s1 = d.students[0]!
    const b1 = d.batches[0]!
    const bad: Record<string, Partial<StudioData>> = {
      'part rupees': { payments: [...d.payments, { ...d.payments[0]!, id: 'x', amount: 10.5 }] },
      'no rupees': { payments: [...d.payments, { ...d.payments[0]!, id: 'x', amount: 0 }] },
      'missing student': { payments: [...d.payments, { ...d.payments[0]!, id: 'x', studentId: 'nobody' }] },
      'credit used twice': { attendance: [...d.attendance, { ...used, sessionId: free.id }] },
      'one day a week': { batches: [{ ...b1, schedules: [{ from: '2000-01-01', days: [1] }] }, ...d.batches.slice(1)] },
      'days out of order': { batches: [{ ...b1, schedules: [{ from: '2027-01-01', days: [1, 3] }, { from: '2026-01-01', days: [1, 2] }] }, ...d.batches.slice(1)] },
      'day of the week': { batches: [{ ...b1, schedules: [{ from: '2000-01-01', days: [1, 7] }] }, ...d.batches.slice(1)] },
      'no batch': { enrolments: d.enrolments.filter((e) => e.studentId !== s1.id) },
      'class id': { sessions: [...d.sessions, { ...d.sessions[0]!, id: 'b1|2027-01-02' }] },
      'credits': { students: [{ ...s1, openingCredits: 100 }, ...d.students.slice(1)] },
      'time': { batches: [{ ...b1, time: '25:00' }, ...d.batches.slice(1)] },
      'month': { terms: [...d.terms, { ...d.terms[0]!, billingMonth: '2027-13' }] },
      'billing start': { settings: { ...d.settings, billingStartMonth: '2027-02' } },
    }
    for (const [what, change] of Object.entries(bad)) await expect(repo.commit(diff(d, { ...d, ...change })), what).rejects.toThrow()
    expect(await repo.load()).toEqual(d)
  })
  it('can move a credit from one visit to another', async () => {
    const repo = await open()
    const d = (await repo.load())!
    const used = d.attendance.find((a) => a.creditKey)!
    const free = d.sessions.find((s) => !d.attendance.some((a) => a.sessionId === s.id && a.studentId === used.studentId))!
    const moved = { ...d, attendance: [{ ...used, sessionId: free.id }, ...d.attendance.map((a) => (a === used ? { ...a, creditKey: null } : a))] }
    await repo.commit(diff(d, moved))
    expect(diff(moved, (await repo.load())!).tables).toEqual([])
  })
  it('takes any change the app can make, and its undo', async () => {
    const repo = await open(emptyData('2027-01'))
    const none = (await repo.load())!
    const full = seed()
    await repo.commit(diff(none, full))
    const now = (await repo.load())!
    expect(createBook(now, T).feeTotals('2027-01')).toEqual(createBook(full, T).feeTotals('2027-01'))
    await repo.commit(diff(now, applyChanges(now, diff(now, none))))
    expect(await repo.load()).toEqual({ ...none, settings: { ...none.settings, nextReceiptNo: 30 } })
  })
})
