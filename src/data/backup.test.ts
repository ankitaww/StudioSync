import { describe, expect, it } from 'vitest'
import { addPayment } from '../rules'
import { createStore } from '../state/store'
import { makeBackup, readBackup } from './backup'
import { emptyData } from './empty'
import { localRepository } from './localStorage'
import { DATA_VERSION } from './migrate'
import { seed, SEED_TODAY as T } from './seed'

const file = (change: object = {}) => JSON.stringify({ ...makeBackup(seed(), T, false), ...change })

describe('reading a backup', () => {
  it('gives back exactly what was saved', () => {
    expect(readBackup(file())).toEqual({ exportedOn: T, sample: false, data: seed() })
  })
  it('refuses other files, damage and newer versions', () => {
    expect(() => readBackup(file().slice(0, 500))).toThrow('damaged')
    expect(() => readBackup('[1]')).toThrow('isn’t a Studio Sync backup')
    expect(() => readBackup(file({ version: DATA_VERSION + 1 }))).toThrow('newer version')
    expect(() => readBackup(file({ data: null }))).toThrow('damaged')
    const bad = seed()
    bad.payments[0]!.paidOn = '2027-02-31'
    expect(() => readBackup(file({ data: bad }))).toThrow('bad paidOn')
    const orphan = seed()
    orphan.students.pop()
    expect(() => readBackup(file({ data: orphan }))).toThrow('missing record')
  })
})

describe('restoring', () => {
  const setup = async (fail = { now: false }) => {
    const map = new Map<string, string>()
    const repo = localRepository('k', { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { if (fail.now) throw new Error('Storage is full.'); map.set(k, v) } })
    return { repo, store: await createStore(repo, T, () => emptyData('2027-01')) }
  }
  it('replaces everything, with nothing left to undo', async () => {
    const { repo, store } = await setup()
    await store.replace(readBackup(file()).data, 'Restored')
    expect(await repo.load()).toEqual(seed())
    expect(store.get().toast?.canUndo).toBe(false)
    store.act('Paid', (d) => addPayment(d, 'x', 's2', 3000, 'UPI', T))
    await store.saved()
    expect((await repo.load())!.payments).toHaveLength(30)
  })
  it('changes nothing if saving fails', async () => {
    const fail = { now: false }
    const { repo, store } = await setup(fail)
    fail.now = true
    await expect(store.replace(seed(), 'Restored')).rejects.toThrow('full')
    expect(store.get().book.data.students).toHaveLength(0)
    expect((await repo.load())!.students).toHaveLength(0)
  })
})
