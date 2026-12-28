import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { Plain } from './components/Plain'
import { localRepository } from './data/localStorage'
import { BROWSER_KEY, Records } from './Records'
import { DEMO_TODAY, realToday } from './state/clock'
import './styles.css'

const Cloud = lazy(() => import('./cloud/Cloud'))
const root = createRoot(document.getElementById('root')!)
const today = DEMO_TODAY ?? realToday()

async function pick() {
  if ((import.meta.env.DEV || import.meta.env.MODE === 'demo') && DEMO_TODAY) {
    // The sample data has its own key, so it never mixes with real records.
    const { sample } = await import('./data/sample')
    return <Records repo={localRepository('studio-sync-demo-v1')} today={today} keptIn="studio-sync-demo-v1" seed={sample} />
  }
  if (import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) return <Suspense fallback={<Plain title="Opening…" />}><Cloud today={today} /></Suspense>
  if (import.meta.env.DEV) return <Records repo={localRepository(BROWSER_KEY)} today={today} keptIn={BROWSER_KEY} />
  return <Plain title="Studio Sync isn’t set up" sub="It was built without its database address and key, so there is nowhere to keep records. docs/supabase-setup.md has the steps." />
}
void pick().then((page) => root.render(<StrictMode>{page}</StrictMode>))
