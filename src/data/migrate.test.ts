import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createBook } from '../rules'
import { localRepository } from './localStorage'
import { DATA_VERSION, migrate, withVersion } from './migrate'
import { seed, SEED_TODAY as T } from './seed'
import { validate } from './validate'

/** Saved by the first release, before records had a version. */
const version0 = () => readFileSync(new URL('./fixtures/version-0.json', import.meta.url), 'utf8')

describe('opening records saved by the first release', () => {
  it('gives the same data as a fresh seed', () => {
    const { data, from } = migrate(JSON.parse(version0()))
    validate(data)
    expect(from).toBe(0)
    const book = createBook(data, T)
    expect(book.feeTotals('2027-01')).toMatchObject({ total: 95250, due: 12000 })
    expect(data).toEqual(seed())
  })
  it('saves them back once, with the version', async () => {
    const map = new Map([['k', version0()]])
    const repo = localRepository('k', { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) })
    await repo.load()
    expect(JSON.parse(map.get('k')!).version).toBe(DATA_VERSION)
    expect(await repo.load()).toEqual(seed())
  })
})

describe('refusing records', () => {
  it('from a newer version, leaving them alone', async () => {
    const text = JSON.stringify({ ...withVersion(seed()), version: DATA_VERSION + 1 })
    const repo = localRepository('k', { getItem: () => text, setItem: () => { throw new Error('wrote') } })
    await expect(repo.load()).rejects.toThrow('newer version')
  })
  it('that are damaged', () => {
    expect(() => migrate(null)).toThrow('damaged')
    expect(() => migrate({ ...seed(), version: 'x' })).toThrow('damaged')
    expect(() => migrate({ ...seed(), students: [null] })).toThrow('incomplete')
  })
})
