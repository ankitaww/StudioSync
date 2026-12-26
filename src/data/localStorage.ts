import type { StudioData } from '../rules'
import { applyChanges, TABLES, type Repository } from './repository'
import { validate } from './validate'

type Store = Pick<Storage, 'getItem' | 'setItem'>

export function localRepository(key: string, storage: Store = localStorage): Repository {
  const read = (): StudioData | null => {
    const text = storage.getItem(key)
    if (text === null) return null
    const data = JSON.parse(text) as StudioData
    if (!data.settings || TABLES.some((t) => !Array.isArray(data[t]))) throw new Error('The saved records are incomplete.')
    return data
  }
  const write = (data: StudioData) => {
    validate(data)
    storage.setItem(key, JSON.stringify(data))
  }
  return {
    load: async () => read(),
    // Applied to what is saved now, so a second tab's changes are not overwritten.
    commit: async (changes) => {
      const saved = read()
      if (!saved) throw new Error('The saved records are missing.')
      write(applyChanges(saved, changes))
    },
    replace: async (data) => write(data),
    subscribe: (onChange) => {
      const listen = (e: StorageEvent) => { if (e.key === key) onChange() }
      window.addEventListener('storage', listen)
      return () => window.removeEventListener('storage', listen)
    },
  }
}
