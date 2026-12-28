import { useEffect, useMemo, useState } from 'react'
import { Plain } from '../components/Plain'
import { supabaseRepository } from '../data/supabase'
import type { ISODate } from '../rules'
import { Records } from '../Records'
import { amOwner, api, authProblem, cameToReset, client } from './client'
import { Login, NewPassword } from './Login'

/** Everything behind the login. Records are only loaded once the database says this is the owner. */
export default function Cloud({ today }: { today: ISODate }) {
  /** undefined until the saved login has been checked. */
  const [user, setUser] = useState<string | null | undefined>(undefined)
  const [resetting, setResetting] = useState(cameToReset)
  const [owner, setOwner] = useState<{ user: string; yes: boolean } | null>(null)
  const [error, setError] = useState('')
  const [tries, setTries] = useState(0)
  useEffect(() => {
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setResetting(true)
      setUser(session?.user.id ?? null)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!user) return
    let gone = false
    amOwner().then((yes) => { if (!gone) { setOwner({ user, yes }); setError('') } }, (e: unknown) => { if (!gone) setError(e instanceof Error ? e.message : 'Something went wrong.') })
    return () => { gone = true }
  }, [user, tries])
  // A new one for each login, so nothing is left over from the last.
  const repo = useMemo(() => (owner?.yes && owner.user === user ? supabaseRepository(api) : null), [owner, user])
  const logOut = async () => {
    const { error: problem } = await client.auth.signOut({ scope: 'local' })
    return problem ? authProblem(problem) : null
  }
  if (user === undefined) return <Plain title="Opening…" />
  if (user === null) return <Login />
  if (resetting) return <NewPassword onDone={() => setResetting(false)} />
  if (repo) return <Records key={user} repo={repo} today={today} keptIn="studio-sync-online" online logOut={logOut} />
  if (owner?.user === user) return (
    <Plain title="These aren’t your records" sub="This account isn’t the owner’s, so it can’t see or change anything.">
      <p><button className="main" onClick={() => void logOut()}>Log out</button></p>
    </Plain>
  )
  return error ? <Plain title="Studio Sync can’t open" sub={error}><p><button className="main" onClick={() => setTries(tries + 1)}>Try again</button></p></Plain> : <Plain title="Opening…" />
}
