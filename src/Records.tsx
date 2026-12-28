import { useEffect, useState } from 'react'
import { BrowserRouter } from 'react-router'
import { App, type BackupLog } from './App'
import { Plain } from './components/Plain'
import { RestoreResult } from './components/RestoreResult'
import { backupName, makeBackup } from './data/backup'
import { compare, type Comparison } from './data/compare'
import { emptyData } from './data/empty'
import { localRepository } from './data/localStorage'
import { isBlank, StaleError, type Repository } from './data/repository'
import { downloadText } from './files'
import { keepReceiptCounter, monthOf, settle, type ISODate, type StudioData } from './rules'
import { Start } from './screens/Start'
import { createStore, type Store } from './state/store'

/** Where records were kept before they moved online. */
export const BROWSER_KEY = 'studio-sync-v1'

type Step =
  | { at: 'opening' }
  | { at: 'start'; saved: StudioData | null; old: StudioData | null }
  | { at: 'restored'; result: Comparison | null }
  | { at: 'ready'; store: Store }
  | { at: 'failed'; why: string }

interface Props {
  repo: Repository
  today: ISODate
  /** Name for what this browser remembers, such as the last backup date. */
  keptIn: string
  /** The records are online, rather than in this browser. */
  online?: boolean
  /** Dev only: the sample data. */
  seed?: () => StudioData
  /** Returns what went wrong, if anything. */
  logOut?: () => Promise<string | null>
}

/** Opens the records, asks how to begin if there are none, and keeps them up to date. */
export function Records({ repo, today, keptIn, online = false, seed, logOut }: Props) {
  const [step, setStep] = useState<Step>({ at: 'opening' })
  const [tries, setTries] = useState(0)
  /** The start month is chosen, so it isn't asked again while there is still nothing recorded. */
  const [begun, setBegun] = useState(false)
  const [backups] = useState((): BackupLog => ({ get: () => localStorage.getItem(`${keptIn}-last-backup`), set: (date) => localStorage.setItem(`${keptIn}-last-backup`, date) }))

  useEffect(() => {
    let gone = false
    const open = async (): Promise<Step> => {
      const saved = await repo.load()
      if (!seed && (!saved || (!begun && isBlank(saved)))) {
        const old = online ? await localRepository(BROWSER_KEY).load().catch(() => null) : null
        return { at: 'start', saved, old: old && !isBlank(old) ? old : null }
      }
      return { at: 'ready', store: await createStore(repo, today, seed ?? (() => emptyData(monthOf(today)))) }
    }
    open().then((next) => { if (!gone) setStep(next) }, (e: unknown) => { if (!gone) setStep({ at: 'failed', why: e instanceof Error ? e.message : '' }) })
    return () => { gone = true }
  }, [repo, today, seed, online, tries, begun])

  const store = step.at === 'ready' ? step.store : null
  useEffect(() => {
    if (!store) return
    const reload = () => void store.reload()
    const stop = repo.subscribe(reload)
    const warn = (e: BeforeUnloadEvent) => { if (store.get().saving) e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    if (!online) return () => { stop(); window.removeEventListener('beforeunload', warn) }
    // A phone drops its connection while the app is in the background, without always saying so.
    const seen = () => { if (document.visibilityState === 'visible') reload() }
    const retry = setInterval(() => { if (!store.get().online) reload() }, 15_000)
    window.addEventListener('offline', store.lostConnection)
    window.addEventListener('online', reload)
    document.addEventListener('visibilitychange', seen)
    return () => {
      stop()
      clearInterval(retry)
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('offline', store.lostConnection)
      window.removeEventListener('online', reload)
      document.removeEventListener('visibilitychange', seen)
    }
  }, [store, repo, online])

  const again = () => { setStep({ at: 'opening' }); setTries((n) => n + 1) }
  switch (step.at) {
    case 'opening': return <Plain title="Opening…" />
    case 'failed': return <Plain title="Studio Sync can’t open" sub={`${online ? 'The records couldn’t be loaded.' : 'The records saved in this browser couldn’t be read.'} Nothing has been changed. ${step.why}`}><p><button className="main" onClick={again}>Try again</button></p></Plain>
    case 'restored': return <Plain title="Backup restored"><RestoreResult result={step.result} onDone={again} /></Plain>
    case 'ready': return <BrowserRouter><App store={step.store} backups={backups} online={online} logOut={logOut} reset={seed && (async () => { step.store.act('Sample data restored', () => seed(), today) })} /></BrowserRouter>
    case 'start': {
      const { saved, old } = step
      const save = async (data: StudioData) => {
        const wanted = settle(keepReceiptCounter(data, saved?.settings.nextReceiptNo ?? 1), today)
        try {
          await repo.replace(wanted)
        } catch (e) {
          // Set up on another device in the meantime, so show what is there now.
          if (e instanceof StaleError) again()
          throw e
        }
        return wanted
      }
      return <Start today={today} saved={saved}
        onBegin={async (data) => { await save(data); setBegun(true); again() }}
        onRestore={async (backup) => {
          const wanted = await save(backup.data)
          backups.set(backup.exportedOn)
          const now = await repo.load().catch(() => null)
          setStep({ at: 'restored', result: now && compare(wanted, now, today) })
        }}
        onDownloadOld={old && (() => downloadText(backupName(today), JSON.stringify(makeBackup(old, today, false)), 'application/json'))} />
    }
  }
}
