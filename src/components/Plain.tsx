import type { ReactNode } from 'react'

/** A page with no screens to move between: logging in, setting up, and when something is wrong. */
export function Plain({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <>
      <header className="band"><div className="in"><div className="top"><b>Studio Sync</b></div><h1>{title}</h1>{sub && <p className="sub">{sub}</p>}</div></header>
      <main className="band"><div className="in stk narrow" style={{ margin: 'auto' }}>{children}</div></main>
    </>
  )
}
