import { createContext, useContext, useSyncExternalStore } from 'react'
import type { Backup } from '../data/backup'
import type { ISODate, Month } from '../rules'
import type { Store } from './store'

export type Dialog =
  | { type: 'student'; id: string; month: Month }
  | { type: 'pay'; id: string }
  | { type: 'correct'; paymentId: string }
  | { type: 'receipt'; paymentId: string }
  | { type: 'message'; title: string; text: string; to: string[] }
  | { type: 'addStudent' }
  | { type: 'addBatch' }
  | { type: 'addHoliday' }
  | { type: 'restore' }
  | { type: 'import' }
  | { type: 'editStudent'; id: string }
  | { type: 'editBatch'; batchId: string }

/** What is being looked at. Kept while moving between screens, and never saved. */
export interface View {
  day: ISODate
  openBatch: string | null
  search: string
  batchFilter: string
  feeFilter: 'due' | 'paid' | 'all'
  /** Students and Fees: up to the current month. */
  billMonth: Month
  /** Batches: any month. The screen never goes before the billing start. */
  planMonth: Month
}
export interface App {
  store: Store
  view: View
  setView: (patch: Partial<View>) => void
  dialog: Dialog | null
  show: (dialog: Dialog | null) => void
  /** The day a backup was last downloaded in this browser. */
  lastBackup: ISODate | null
  downloadBackup: () => void
  /** Replaces every record with a backup's. Rejects if it can't be saved. */
  restore: (backup: Backup) => Promise<void>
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
