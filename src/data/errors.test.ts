import { describe, expect, it } from 'vitest'
import { compare } from './compare'
import { StaleError, UnreachableError } from './repository'
import { seed, SEED_TODAY as T } from './seed'
import { databaseError } from './supabase'

describe('answers from the database', () => {
  it('are told apart, so a save is never called lost when it was refused, or the reverse', () => {
    expect(databaseError({ message: 'studio:stale', code: 'P0001' }, 400)).toBeInstanceOf(StaleError)
    expect(databaseError({ message: 'violates check', code: '23514' }, 400)).not.toBeInstanceOf(UnreachableError)
    expect(databaseError({ message: 'JWT expired', code: 'PGRST301' }, 401).message).toContain('Log in again')
    for (const [message, status] of [['Failed to fetch', 0], ['Bad gateway', 502], ['Timed out', 504]] as const) expect(databaseError({ message }, status)).toBeInstanceOf(UnreachableError)
  })
})

describe('checking a restore', () => {
  it('compares counts, dues, credits and every field', () => {
    const { same, figures } = compare(seed(), seed(), T)
    expect(same).toBe(true)
    expect(figures).toContainEqual({ name: 'Still due', file: 12000, saved: 12000, rupees: true })
    expect(figures).toContainEqual({ name: 'Compensation classes left', file: 28, saved: 28 })
    const short = { ...seed(), payments: seed().payments.slice(1) }
    expect(compare(seed(), short, T)).toMatchObject({ same: false })
    const renamed = { ...seed(), students: seed().students.map((s, i) => (i ? s : { ...s, name: 'X' })) }
    expect(compare(seed(), renamed, T).same).toBe(false)
  })
})
