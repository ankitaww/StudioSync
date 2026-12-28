import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { backupName, makeBackup, type Backup } from './data/backup'
import { compare } from './data/compare'
import { Dialogs } from './dialogs/Dialogs'
import { downloadText } from './files'
import { createBook, monthOf, type ISODate } from './rules'
import { Batches } from './screens/Batches'
import { Fees } from './screens/Fees'
import { Items } from './screens/Items'
import { Rules } from './screens/Rules'
import { Students } from './screens/Students'
import { Summary } from './screens/Summary'
import { Today } from './screens/Today'
import { DEMO_TODAY, realToday } from './state/clock'
import { AppContext, type App as AppState, type Dialog, type View } from './state/context'
import type { Store } from './state/store'

const startView = (book: ReturnType<typeof createBook>): View => ({
  day: book.today, openBatch: book.batchesOn(book.today)[0]?.id ?? null, search: '', batchFilter: '', feeFilter: 'due',
  billMonth: book.currentMonth, planMonth: book.currentMonth,
  itemView: 'out', itemSearch: '', itemCategory: '',
})

/** Remembers when a backup was made, apart from the records so that undo and restore don't touch it. */
export interface BackupLog { get: () => ISODate | null; set: (date: ISODate) => void }

interface Props { store: Store; backups: BackupLog; online: boolean; logOut?: () => Promise<string | null>; reset?: () => Promise<void> }

export function App({ store, backups, online, logOut, reset }: Props) {
  const [lastBackup, setLastBackup] = useState(backups.get)
  const [view, patchView] = useState(() => startView(store.get().book))
  const [dialog, show] = useState<Dialog | null>(null)
  const setView = useCallback((patch: Partial<View>) => patchView((v) => ({ ...v, ...patch })), [])
  const { pathname } = useLocation()
  useEffect(() => { scrollTo(0, 0) }, [pathname])

  // When the date moves, anything that was showing "now" moves with it.
  useEffect(() => {
    let { today } = store.get().book
    return store.subscribe(() => {
      const { book } = store.get()
      if (book.today === today) return
      const was = today
      today = book.today
      patchView((v) => ({
        ...v,
        day: v.day === was ? today : v.day,
        billMonth: v.billMonth === monthOf(was) || v.billMonth > monthOf(today) ? monthOf(today) : v.billMonth,
        planMonth: v.planMonth === monthOf(was) ? monthOf(today) : v.planMonth,
      }))
    })
  }, [store])
  useEffect(() => {
    if (DEMO_TODAY) return
    const check = () => store.setToday(realToday())
    const timer = setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check) }
  }, [store])

  const app = useMemo((): AppState => ({
    store, view, setView, dialog, show, lastBackup, keptOnline: online, logOut,
    downloadBackup: () => {
      const { data, today } = store.get().book
      downloadText(backupName(today), JSON.stringify(makeBackup(data, today, DEMO_TODAY !== null)), 'application/json')
      backups.set(today)
      setLastBackup(today)
    },
    restore: async (backup: Backup) => {
      const { expected, saved } = await store.replace(backup.data, 'Records restored')
      backups.set(backup.exportedOn)
      setLastBackup(backup.exportedOn)
      patchView(startView(store.get().book))
      return saved && compare(expected, saved, store.get().book.today)
    },
    reset: reset && (() => void reset().then(() => patchView(startView(store.get().book)))),
  }), [store, view, setView, dialog, reset, lastBackup, backups, online, logOut])
  return (
    <AppContext value={app}>
      <Routes>
        <Route path="/today" element={<Today />} />
        <Route path="/students" element={<Students />} />
        <Route path="/fees" element={<Fees />} />
        <Route path="/summary" element={<Summary />} />
        <Route path="/batches" element={<Batches />} />
        <Route path="/items" element={<Items />} />
        <Route path="/rules" element={<Rules />} />
        <Route path="*" element={<Navigate to="/today" replace />} />
      </Routes>
      <Dialogs />
    </AppContext>
  )
}
