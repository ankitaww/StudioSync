import { createContext, useContext, useSyncExternalStore } from 'react'
import type { ISODate, Month } from '../rules'
import type { Store } from './store'

export type Dialog =
  | { type: 'student'; id: string; month: Month }
  | { type: 'pay'; id: string }
  | { type: 'message'; title: string; text: string }
  | { type: 'addStudent' }
  | { type: 'addBatch' }
  | { type: 'addHoliday' }

/** What is being looked at. Kept while moving between screens, and never saved. */
export interface View {
  day: ISODate
  openBatch: string | null
  search: string
  batchFilter: string
  feeFilter: 'due' | 'paid' | 'all'
  /** Students and Fees: up to the current month. */
  billMonth: Month
  /** Batches: any month from the billing start. */
  planMonth: Month
}
export interface App {
  store: Store
  view: View
  setView: (patch: Partial<View>) => void
  dialog: Dialog | null
  show: (dialog: Dialog | null) => void
  /** Dev only: puts the sample data back. */
  reset?: () => void
}
export const AppContext = createContext<App | null>(null)

export function useApp() {
  const app = useContext(AppContext)
  if (!app) throw new Error('useApp needs AppContext')
  const { book, toast } = useSyncExternalStore(app.store.subscribe, app.store.get)
  return { ...app, book, toast, act: app.store.act }
}
