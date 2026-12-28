import { createClient } from '@supabase/supabase-js'
import { databaseError, type Api } from '../data/supabase'

/** Set on the link in a password email, and removed as soon as the page has read it. */
const link = new URLSearchParams(location.hash.slice(1))
export const cameToReset = link.get('type') === 'recovery'
export const badLink = link.has('error')
if (badLink) history.replaceState(null, '', location.pathname)

const WAIT = 20_000
export const client = createClient(import.meta.env.VITE_SUPABASE_URL!, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY!, {
  global: {
    // A phone with a weak signal can wait forever otherwise.
    fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(WAIT)]) : AbortSignal.timeout(WAIT) }),
  },
})

export const api: Api = {
  async page(table, columns, from, to) {
    const { data, count, error, status } = await client.from(table).select(columns, { count: 'exact' }).order('position').range(from, to)
    if (error) throw databaseError(error, status)
    if (count === null) throw new Error('The database didn’t say how many records there are.')
    return { rows: data as unknown as Record<string, unknown>[], count }
  },
  async settings(columns) {
    const { data, error, status } = await client.from('settings').select(columns).maybeSingle()
    if (error) throw databaseError(error, status)
    return data as Record<string, unknown> | null
  },
  async call(name, args) {
    const { data, error, status } = await client.rpc(name, args)
    if (error) throw databaseError(error, status)
    return data
  },
  listen(onChange) {
    const channel = client.channel(`saves-${Math.random()}`, { config: { postgres_changes_options: { wait: true } } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, ({ new: row }) => {
        const revision = Number((row as { revision?: unknown }).revision)
        onChange(Number.isInteger(revision) ? revision : undefined)
      })
      // Also once connected and after a drop, because anything saved before then was missed.
      .subscribe((status) => { if (status === 'SUBSCRIBED') onChange() })
    return () => void client.removeChannel(channel)
  },
}

export async function amOwner(): Promise<boolean> {
  const { data, error, status } = await client.rpc('am_owner')
  if (error) throw databaseError(error, status)
  return data === true
}

/** What to tell someone when logging in or changing a password didn't work. */
export function authProblem(error: { message: string; code?: string; status?: number; name?: string }): string {
  if (error.code === 'invalid_credentials') return 'That email and password don’t match.'
  if (error.code === 'same_password') return 'That’s your current password. Choose a new one.'
  if (error.code === 'weak_password') return 'That password is too easy to guess. Choose a longer one.'
  if (error.status === 429) return 'Too many tries. Wait an hour, then try again.'
  if (!error.status || error.name === 'AuthRetryableFetchError') return 'There’s no connection. Try again when you’re online.'
  return `That didn’t work. ${error.message}`
}
