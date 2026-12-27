import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { emptyData } from './data/empty'
import { localRepository } from './data/localStorage'
import { monthOf } from './rules'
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
