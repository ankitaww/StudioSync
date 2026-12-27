import { applyChanges, diff, isEmpty, type Changes, type Repository } from '../data/repository'
import { validate } from '../data/validate'
import { createBook, keepReceiptCounter, settle, type Book, type ISODate, type StudioData } from '../rules'

export interface Toast { id: number; text: string; canUndo: boolean }
export interface Snapshot { book: Book; toast: Toast | null }

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.')

/** Holds the records on screen, saves each change, and can undo the last one. */
export async function createStore(repo: Repository, start: ISODate, fresh: () => StudioData) {
  const loaded = await repo.load()
  const first = settle(loaded ?? fresh(), start)
  if (loaded) {
    const opened = diff(loaded, first)
    if (!isEmpty(opened)) await repo.commit(opened)
  } else await repo.replace(first)

  let snapshot: Snapshot = { book: createBook(first, start), toast: null }
  let undoTo: { changes: Changes; today: ISODate } | null = null
  let toastId = 0
  let queue = Promise.resolve()
  const listeners = new Set<() => void>()

  const emit = (next: Partial<Snapshot>) => {
    snapshot = { ...snapshot, ...next }
    listeners.forEach((l) => l())
  }
  const toastOf = (text: string): Toast => ({ id: ++toastId, text, canUndo: undoTo !== null })
  const say = (text: string) => { undoTo = null; emit({ toast: toastOf(text) }) }

  const reload = async (text?: string) => {
    const saved = await repo.load()
    undoTo = null
    if (saved) emit({ book: createBook(settle(saved, snapshot.book.today), snapshot.book.today), toast: text ? toastOf(text) : null })
  }
  const save = (changes: Changes) => {
    if (isEmpty(changes)) return
    queue = queue.then(async () => { await repo.commit(changes) }).catch((e: unknown) => reload(`Not saved. ${message(e)}`)).catch((e: unknown) => say(`Not saved. ${message(e)}`))
  }
  const moveTo = (data: StudioData, today: ISODate) => {
    const before = snapshot.book.data
    const next = settle(data, today)
    validate(next)
    save(diff(before, next))
    return { book: createBook(next, today), back: diff(next, before) }
  }

  /** Runs a change and saves it. With text, says so and offers undo. Returns false if it was refused. */
  function act(text: string, change: (data: StudioData, today: ISODate) => StudioData, today = snapshot.book.today): boolean {
    const was = snapshot.book.today
    try {
      const { book, back } = moveTo(change(snapshot.book.data, was), today)
      undoTo = text ? { changes: back, today: was } : null
      emit({ book, toast: text ? toastOf(text) : null })
      return true
    } catch (e) {
      say(message(e))
      return false
    }
  }
  return {
    get: () => snapshot,
    subscribe: (l: () => void) => { listeners.add(l); return () => void listeners.delete(l) },
    act,
    undo() {
      if (!undoTo) return
      const { changes, today } = undoTo
      undoTo = null
      emit({ book: moveTo(keepReceiptCounter(applyChanges(snapshot.book.data, changes), snapshot.book.settings.nextReceiptNo), today).book, toast: null })
    },
    dismiss(id: number) { if (snapshot.toast?.id === id) { undoTo = null; emit({ toast: null }) } },
    /** Swaps in a whole set of records, all or nothing. Can't be undone. Rejects, changing nothing, if they can't be saved. */
    async replace(data: StudioData, text: string) {
      const { today } = snapshot.book
      const next = settle(keepReceiptCounter(data, snapshot.book.settings.nextReceiptNo), today)
      await queue
      await repo.replace(next)
      undoTo = null
      emit({ book: createBook(next, today), toast: toastOf(text) })
    },
    /** Moves to a new day without a message, for when midnight passes. */
    setToday(today: ISODate) { if (today !== snapshot.book.today) emit({ book: moveTo(snapshot.book.data, today).book }) },
    reload,
    saved: () => queue,
  }
}
export type Store = Awaited<ReturnType<typeof createStore>>
