import { keepReceiptCounter, type StudioData } from '../rules'
import { DATA_VERSION, migrate, withVersion } from './migrate'
import { applyChanges, type Repository } from './repository'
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
      write(keepReceiptCounter(applyChanges(saved.data, changes), saved.data.settings.nextReceiptNo))
    },
    replace: async (data) => write(data),
    subscribe: (onChange) => {
      const listen = (e: StorageEvent) => { if (e.key === key) onChange() }
      window.addEventListener('storage', listen)
      return () => window.removeEventListener('storage', listen)
    },
  }
}
