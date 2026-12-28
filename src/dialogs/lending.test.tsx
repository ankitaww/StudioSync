import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { sample } from '../data/sample'
import { SEED_TODAY as T } from '../data/seed'
import { cancelFine, createBook, type StudioData } from '../rules'
import { AppContext, type App } from '../state/context'
import type { Snapshot } from '../state/store'
import { ChargeFine } from './FineDialogs'
import { LentDialog } from './LentDialog'
import { returnRows, startEntry } from './returning'

const html = (page: React.ReactNode, data: StudioData, patch: Partial<Snapshot> = {}) => {
  const snapshot: Snapshot = { book: createBook(data, T), toast: null, online: true, saving: false, unconfirmed: new Set(), unsavedLoans: new Set(), problem: null, ...patch }
  const store = { get: () => snapshot, subscribe: () => () => undefined, act: () => true }
  return renderToStaticMarkup(<AppContext value={{ store, show: () => undefined } as unknown as App}>{page}</AppContext>)
}

describe('fines never fill in by themselves', () => {
  const free = cancelFine(sample(), T, 'f1', 'Test')
  it('a new fine starts blank, with the replacement cost on a button', () => {
    const page = html(<ChargeFine returnId="r5" back={null} />, free)
    expect(page).toMatch(/<input type="number"[^>]*value=""/)
    expect(page).toContain('Use replacement cost ₹1,800')
  })
  it('there is no button without a replacement cost', () => {
    const page = html(<ChargeFine returnId="r5" back={null} />, { ...free, items: free.items.map((i) => ({ ...i, replacementCost: null })) })
    expect(page).not.toContain('Use replacement cost')
  })
  it('a lost or damaged piece has no fine unless one is entered', () => {
    const e = { ...startEntry(3), good: '1', damaged: '1', lost: '1' }
    expect(returnRows('l', e).map((r) => [r.condition, r.fine])).toEqual([['good', null], ['damaged', null], ['lost', null]])
    expect(returnRows('l', { ...e, lossFine: '150' }).map((r) => r.fine?.amount)).toEqual([undefined, undefined, 150])
  })
})

describe('messages after lending', () => {
  const page = <LentDialog loanIds={['l1']} each={[{ id: 's1', text: 'has borrowed a fan' }]} />
  it('show once the loan is saved', () => expect(html(page, sample())).toContain('has borrowed a fan'))
  it('wait while it is saving', () => {
    const shown = html(page, sample(), { unsavedLoans: new Set(['l1']) })
    expect(shown).toContain('Saving.')
    expect(shown).not.toContain('has borrowed')
  })
  it('give the reason instead when it is refused', () => {
    const shown = html(<LentDialog loanIds={['no']} each={[{ id: 's1', text: 'has borrowed a fan' }]} />, sample(), { problem: 'Not saved. Only 0 left.' })
    expect(shown).toContain('Not saved. Only 0 left.')
    expect(shown).not.toContain('has borrowed')
  })
})
