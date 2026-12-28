import type { Payment, StudioData } from '../rules'
import { DATA_VERSION, migrate, withVersion } from './migrate'
import { applySaved, type Receipts, type Repository } from './repository'
import { validate } from './validate'

type Store = Pick<Storage, 'getItem' | 'setItem'>

export function localRepository(key: string, storage: Store = localStorage): Repository {
  const read = () => {
    const text = storage.getItem(key)
    return text === null ? null : migrate(JSON.parse(text))
  }
  const write = (data: StudioData) => {
    validate(data)
    storage.setItem(key, JSON.stringify(withVersion(data)))
  }
  return {
    load: async () => {
      const saved = read()
      if (saved && saved.from < DATA_VERSION) write(saved.data)
      return saved && saved.data
    },
    // Applied to what is saved now, so a second tab's changes are not overwritten.
    commit: async (changes) => {
      const saved = read()
      if (!saved) throw new Error('The saved records are missing.')
      const known = new Set(saved.data.payments.map((p) => p.id))
      const added = changes.tables.flatMap((t) => (t.table === 'payments' ? t.upsert : [])).map((r) => (r as Payment).id).filter((id) => !known.has(id))
      const receipts: Receipts = Object.fromEntries(added.map((id, i) => [id, saved.data.settings.nextReceiptNo + i]))
      write(applySaved(saved.data, changes, receipts))
      return receipts
    },
    replace: async (data) => write(data),
    subscribe: (onChange) => {
      const listen = (e: StorageEvent) => { if (e.key === key) onChange() }
      window.addEventListener('storage', listen)
      return () => window.removeEventListener('storage', listen)
    },
  }
}
