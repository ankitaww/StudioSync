import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { DEMO_TODAY } from '../state/clock'
import { useApp } from '../state/context'

const LINKS = ['Today', 'Students', 'Fees', 'Batches', 'Rules']

/** The red header, the screen under it, and the footer. */
export function Shell({ hero, children, onReset }: { hero: ReactNode; children: ReactNode; onReset?: () => void }) {
  const { keptOnline, online, saving } = useApp()
  return (
    <>
      {!online && <p className="offline band" role="alert">{saving ? 'No connection. Your last change may not be saved, and will be checked when you’re connected.' : 'No connection. You can look at the records, but not change them.'}</p>}
      <header className="band"><div className="in">
        <div className="top">
          <b>Studio Sync</b>
          <nav aria-label="Screens">{LINKS.map((l) => <NavLink key={l} to={`/${l.toLowerCase()}`}>{l}</NavLink>)}</nav>
        </div>
        <div>{hero}</div>
      </div></header>
      <main className="band"><div className="in">{children}</div></main>
      <footer className="band"><div className="in row">
        <span className="sp">{DEMO_TODAY ? 'Sample students, fees and dates, set in January 2027. Your changes stay in this browser only.' : keptOnline ? 'Everything is saved online. You’ll see the same records wherever you log in.' : 'Everything is saved in this browser only.'}</span>
        {onReset && <button onClick={onReset}>Reset sample</button>}
      </div></footer>
    </>
  )
}

export function ScreenShell({ hero, children }: { hero: ReactNode; children: ReactNode }) {
  const { reset } = useApp()
  return <Shell hero={hero} onReset={reset}>{children}</Shell>
}
