import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { localRepository } from './data/localStorage'
import { isBlank } from './data/repository'
import { emptyData } from './data/empty'
import { keepReceiptCounter, monthOf, type StudioData } from './rules'
import { Start } from './screens/Start'
import { DEMO_TODAY, realToday } from './state/clock'
import { createStore } from './state/store'
import './styles.css'

const root = createRoot(document.getElementById('root')!)

async function start() {
  // The sample data has its own key, so it never mixes with real records.
  const seed = import.meta.env.DEV && DEMO_TODAY ? (await import('./data/seed')).seed : null
  const key = seed ? 'studio-sync-demo-v1' : 'studio-sync-v1'
  const repo = localRepository(key)
  const backups = { get: () => localStorage.getItem(`${key}-last-backup`), set: (date: string) => localStorage.setItem(`${key}-last-backup`, date) }
  const today = DEMO_TODAY ?? realToday()
  if (!seed) {
    const saved = await repo.load()
    if (!saved || isBlank(saved)) {
      await new Promise<void>((done) => {
        const begin = async (data: StudioData) => {
          await repo.replace(keepReceiptCounter(data, saved?.settings.nextReceiptNo ?? 1))
          done()
        }
        root.render(<StrictMode><Start today={today} saved={saved} onBegin={begin} onRestored={backups.set} /></StrictMode>)
      })
    }
  }
  const store = await createStore(repo, today, seed ?? (() => emptyData(monthOf(today))))
  repo.subscribe(() => void store.reload())
  const reset = seed ? async () => { store.act('Sample data restored', () => seed(), today) } : undefined
  root.render(<StrictMode><BrowserRouter><App store={store} backups={backups} reset={reset} /></BrowserRouter></StrictMode>)
}

start().catch((e: unknown) => {
  root.render(
    <main className="band"><div className="in">
      <h1>Studio Sync can’t open</h1>
      <p className="sub">The records saved in this browser couldn’t be read. Nothing has been changed. {e instanceof Error ? e.message : ''}</p>
    </div></main>,
  )
})
