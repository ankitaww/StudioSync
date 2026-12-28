import { applyChanges, applySaved, diff, isEmpty, StaleError, UnreachableError, type Repository } from '../data/repository'
import { createBook, settle, type Book, type ISODate, type StudioData } from '../rules'
import { alreadyIn, clashes, ownChanges, reachesFurther, run, type Change, type Pending } from './pending'

export interface Toast { id: number; text: string; canUndo: boolean }
export interface Snapshot {
  book: Book
  toast: Toast | null
  /** False while the records can't be reached. They can be looked at but not changed. */
  online: boolean
  /** Changes on screen that aren't saved yet. */
  saving: boolean
  /** Payments whose receipt number isn't confirmed yet. */
  unconfirmed: ReadonlySet<string>
  /** Loans on screen that aren't saved yet. */
  unsavedLoans: ReadonlySet<string>
  /** Why the last change wasn't kept, if it wasn't. Unlike the toast, it stays until the next change. */
  problem: string | null
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.')
const CLASH = 'Not saved. Another device changed the same record first, so here is the latest. Check it and try again.'
const OFFLINE = 'You’re offline. You can look at the records, but not change them.'

/**
 * Holds the records on screen, saves each change, and can undo the last one.
 *
 * `stored` is what is known to be saved. Changes wait in `pending` and are on screen at once. If another
 * device saved first, the latest records are loaded and the waiting changes run again on top of them,
 * unless one touches a row the other device changed.
 */
export async function createStore(repo: Repository, start: ISODate, fresh: () => StudioData) {
  let stored = (await repo.load())!
  if (!stored) {
    stored = settle(fresh(), start)
    await repo.replace(stored)
  }
  let today = start
  let screen = settle(stored, today)
  let pending: Pending[] = []
  let online = true
  /** The saved records may have moved on since they were loaded. */
  let stale = false
  /** A save that got no answer. */
  let unsure: { first: Pending; more: boolean } | null = null
  let undoTo: { change: Change; from: ISODate; to: ISODate; base: StudioData } | null = null
  let toastId = 0
  let problem: string | null = null
  let queue = Promise.resolve()
  let working = false
  /** A reload was asked for while one was failing, so it gets another go. */
  let askedAgain = false
  const listeners = new Set<() => void>()

  const toastOf = (text: string): Toast => ({ id: ++toastId, text, canUndo: undoTo !== null })
  let snapshot: Snapshot = { book: createBook(screen, today), toast: null, online, saving: false, unconfirmed: new Set(), unsavedLoans: new Set(), problem }
  const show = (toast: Toast | null = snapshot.toast) => {
    const known = new Set(stored.payments.map((p) => p.id))
    const knownLoans = new Set(stored.loans.map((l) => l.id))
    const same = snapshot.book.data === screen && snapshot.book.today === today
    snapshot = {
      book: same ? snapshot.book : createBook(screen, today), toast, online, saving: pending.length > 0 || unsure !== null,
      unconfirmed: new Set(screen.payments.filter((p) => !known.has(p.id)).map((p) => p.id)),
      unsavedLoans: new Set(screen.loans.filter((l) => !knownLoans.has(l.id)).map((l) => l.id)), problem,
    }
    listeners.forEach((l) => l())
  }
  const say = (text: string) => {
    undoTo = null
    problem = text
    show(toastOf(text))
  }

  /** Puts the waiting changes back on top of newly saved records. Returns why they can't go there, if so. */
  function replay(): string | null {
    let data = stored
    const kept: Pending[] = []
    for (const p of pending) {
      if (alreadyIn(p, data) && !isEmpty(p.own)) continue
      if (clashes(p, data)) return CLASH
      try {
        const { own, next } = run(p, data)
        if (reachesFurther(p.own, own)) return CLASH
        kept.push({ ...p, own, base: data })
        data = next
      } catch (e) {
        return `Not saved. ${message(e)}`
      }
    }
    // New terms and credits for the latest records, if no waiting change brings them.
    const settled = settle(data, today)
    if (!isEmpty(diff(data, settled))) kept.push({ change: (d) => d, from: today, to: today, base: data, own: { tables: [] } })
    pending = kept
    screen = settled
    return null
  }
  /** Back to the last saved records. */
  const drop = () => {
    pending = []
    screen = settle(stored, today)
  }

  async function loadLatest() {
    const latest = await repo.load()
    if (!latest) throw new Error('The saved records are missing.')
    if (unsure) {
      const { first, more } = unsure
      const arrived = alreadyIn(first, latest)
      // An empty save moves the revision on, so if the lost one is still on its way it will be refused.
      if (!arrived) await repo.commit({ tables: [] })
      unsure = null
      stored = latest
      online = true
      stale = false
      drop()
      replay()
      say(!arrived ? 'You’re connected again. The last change was not saved. Please make it again.'
        : more ? 'You’re connected again. The first change was saved, but the ones after it were not.' : 'You’re connected again. The last change was saved.')
      return
    }
    stored = latest
    online = true
    stale = false
    const why = replay()
    if (why) {
      drop()
      replay()
      say(why)
    } else show()
  }

  async function saveFirst(p: Pending) {
    const changes = diff(stored, run(p, stored).next)
    if (!isEmpty(changes)) stored = applySaved(stored, changes, await repo.commit(changes))
    pending = pending.slice(1)
    if (pending.length) {
      const why = replay()
      if (why) {
        drop()
        return say(why)
      }
    } else screen = settle(stored, today)
    show()
  }

  async function work() {
    try {
      do {
        askedAgain = false
        await saveAndLoad()
      } while (askedAgain)
    } finally {
      working = false
    }
  }
  async function saveAndLoad() {
    let refusals = 0
    while (stale || pending.length) {
      // Settled now, because a reload can be asked for while a save is on its way.
      const loading = stale
      try {
        if (loading) await loadLatest()
        else await saveFirst(pending[0]!)
      } catch (e) {
        const lost = pending[0]
        if (e instanceof StaleError && ++refusals < 20) {
          stale = true
        } else if (loading) {
          // Couldn't load. Stay on the last saved records.
          const waiting = pending.some((p) => !isEmpty(p.own))
          drop()
          if (e instanceof UnreachableError) {
            const was = online
            online = false
            if (waiting) say(`Not saved. ${OFFLINE}`)
            else if (was) show()
            return
          }
          stale = false
          say(`${waiting ? 'Not saved. ' : ''}${message(e)}`)
          return
        } else if (e instanceof UnreachableError && lost) {
          const real = pending.filter((p) => !isEmpty(p.own))
          if (real.length && !isEmpty(lost.own)) unsure = { first: lost, more: real.length > 1 }
          drop()
          online = false
          if (real.length) say('Couldn’t confirm that this was saved. It will be checked as soon as you’re connected. Don’t enter it again yet.')
          else show()
          stale = true
        } else {
          drop()
          stale = true
          const text = `Not saved. ${message(e)}`
          say(text)
          await loadLatest().catch((again: unknown) => { if (again instanceof UnreachableError) online = false })
          stale = false
          say(text)
          if (!online) return
        }
      }
    }
  }
  const kick = () => {
    if (working) return
    working = true
    queue = work().catch((e: unknown) => { drop(); say(`Not saved. ${message(e)}`) })
  }

  /** Puts a change on screen and in line to be saved. Throws if the rules refuse it. */
  function make(change: Change, from: ISODate, to: ISODate) {
    const before = screen
    const { own, next } = run({ change, from, to }, before)
    if (!isEmpty(diff(before, next))) pending = [...pending, { change, from, to, base: before, own }]
    today = to
    screen = next
    return before
  }

  /**
   * Runs a change and saves it. With text, says so and offers undo. Returns false if it was refused.
   * `seen` is the records a form was opened on, so it can't write old details over another device's change.
   */
  function act(text: string, change: Change, to = today, seen?: StudioData): boolean {
    if (!online) {
      say(OFFLINE)
      return false
    }
    try {
      const from = today
      if (seen && clashes({ base: seen, own: ownChanges(seen, change(seen, from)) }, screen)) {
        say('Not saved. Another device changed this while the form was open. Close it and open it again to see the latest.')
        return false
      }
      const before = make(change, from, to)
      const after = screen
      const back = diff(after, before)
      // The counter never goes back, so it isn't part of an undo.
      if (back.settings && !ownChanges(after, { ...after, settings: back.settings }).settings) delete back.settings
      undoTo = text ? { change: (d) => applyChanges(d, back), from: to, to: from, base: after } : null
      problem = null
      show(text ? toastOf(text) : null)
      kick()
      return true
    } catch (e) {
      say(message(e))
      return false
    }
  }
  if (!isEmpty(diff(stored, screen))) pending = [{ change: (d) => d, from: today, to: today, base: stored, own: { tables: [] } }]
  kick()
  await queue

  return {
    get: () => snapshot,
    subscribe: (l: () => void) => { listeners.add(l); return () => void listeners.delete(l) },
    act,
    undo() {
      if (!undoTo) return
      if (!online) return say(OFFLINE)
      const { change, from, to, base } = undoTo
      undoTo = null
      try {
        if (clashes({ base, own: ownChanges(base, change(base, from)) }, screen)) return say('Not undone. Another device has changed the same record since.')
        make(change, from, to)
        problem = null
        show(null)
        kick()
      } catch (e) {
        say(`Not undone. ${message(e)}`)
      }
    },
    dismiss(id: number) { if (snapshot.toast?.id === id) { undoTo = null; show(null) } },
    /**
     * Swaps in a whole set of records, all or nothing. Can't be undone. Rejects if they can't be saved.
     * Returns what should now be saved and what is, so they can be compared. The second is null if it couldn't be read back.
     */
    async replace(data: StudioData, text: string) {
      await queue
      if (!online) throw new Error(OFFLINE)
      const wanted = settle(data.settings.nextReceiptNo >= stored.settings.nextReceiptNo ? data : { ...data, settings: { ...data.settings, nextReceiptNo: stored.settings.nextReceiptNo } }, today)
      working = true
      try {
        await repo.replace(wanted)
        const saved = await repo.load().catch(() => null)
        stored = saved ?? wanted
        stale = saved === null
        screen = settle(stored, today)
        say(text)
        return { expected: wanted, saved }
      } catch (e) {
        stale = true
        if (e instanceof StaleError) throw new Error('Another device changed the records just now. Look at them first, then try again.')
        throw e
      } finally {
        working = false
        if (stale || pending.length) kick()
      }
    },
    /** Moves to a new day without a message, for when midnight passes. */
    setToday(date: ISODate) {
      if (date === today) return
      if (online) make((d) => d, today, date)
      else {
        today = date
        screen = settle(stored, today)
      }
      show()
      kick()
    },
    /** Loads the latest records, for when another device saved or the connection is back. */
    reload() { stale = true; askedAgain = working; kick(); return queue },
    /** For when the device itself says it has no connection. */
    lostConnection() { if (online && !working) { online = false; show() } },
    saved: () => queue,
  }
}
export type Store = Awaited<ReturnType<typeof createStore>>

/** Where newly made loans have got to. Parents are only told once they are `saved`. */
export function loansAre(ids: string[], { book, unsavedLoans }: Pick<Snapshot, 'book' | 'unsavedLoans'>): 'saving' | 'saved' | 'gone' {
  const here = new Set(book.data.loans.map((l) => l.id))
  if (!ids.every((id) => here.has(id))) return 'gone'
  return ids.some((id) => unsavedLoans.has(id)) ? 'saving' : 'saved'
}
