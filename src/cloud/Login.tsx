import { useState, type FormEvent } from 'react'
import { Plain } from '../components/Plain'
import { authProblem, badLink, client } from './client'

/** Logging in, and asking for a link to choose a new password. There is no way to sign up. */
export function Login() {
  const [forgot, setForgot] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(badLink ? 'That link has expired or was already used. Ask for a new one.' : '')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error: problem } = forgot
      ? await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/` })
      : await client.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (problem) setError(authProblem(problem))
    else if (forgot) setSent(true)
  }
  const swap = () => { setForgot(!forgot); setSent(false); setError('') }
  return (
    <Plain title={forgot ? 'Forgotten password' : 'Log in'}>
      {sent ? <p role="status">If that is the owner’s email, a link to choose a new password is on its way. It can take a few minutes. Look in spam too.</p> : (
        <form className="stk" onSubmit={(e) => void submit(e)}>
          <label>Email<input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          {!forgot && <label>Password<input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>}
          <p className="red" role="alert">{error}</p>
          <p><button className="main" disabled={busy}>{forgot ? 'Email me a link' : 'Log in'}</button></p>
        </form>
      )}
      <p><button onClick={swap}>{forgot ? 'Back to log in' : 'I’ve forgotten my password'}</button></p>
    </Plain>
  )
}

export function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error: problem } = await client.auth.updateUser({ password })
    setBusy(false)
    if (problem) setError(authProblem(problem))
    else onDone()
  }
  return (
    <Plain title="Choose a new password">
      <form className="stk" onSubmit={(e) => void submit(e)}>
        <label>New password, 10 characters or more<input type="password" required minLength={10} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <p className="red" role="alert">{error}</p>
        <p><button className="main" disabled={busy}>Save password</button></p>
      </form>
    </Plain>
  )
}
