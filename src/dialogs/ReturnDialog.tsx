import { useState, type FormEvent } from 'react'
import { Modal } from '../components/Modal'
import { lateness } from '../components/StudentItems'
import { newId, plural, shortDate } from '../format'
import { addDays, changeDue, returnPieces, type LoanState, type NewReturn } from '../rules'
import { useApp } from '../state/context'

interface Entry { on: boolean; good: string; damaged: string; lost: string; note: string; damageFine: string; lossFine: string | null }

export function ReturnDialog({ id }: { id: string }) {
  const { book, act, show } = useApp()
  const s = book.student(id)
  const loans = book.lending().openFor(id)
  const [entries, setEntries] = useState<Record<string, Entry>>({})
  const [returnedOn, setReturnedOn] = useState(book.today)
  const [dueOn, setDueOn] = useState(addDays(book.today, 7))
  const entry = (l: LoanState): Entry => entries[l.loan.id] ?? { on: false, good: String(l.out), damaged: '0', lost: '0', note: '', damageFine: '', lossFine: null }
  const set = (l: LoanState, patch: Partial<Entry>) => setEntries((x) => ({ ...x, [l.loan.id]: { ...entry(l), ...patch } }))
  /** Starts at the replacement cost until someone types their own. */
  const lossFine = (l: LoanState, e: Entry) => e.lossFine ?? (l.item.replacementCost && +e.lost > 0 ? String(l.item.replacementCost * +e.lost) : '')
  const problem = (l: LoanState, e: Entry): string => {
    const counts = [e.good, e.damaged, e.lost]
    if (counts.some((n) => !/^\d{1,4}$/.test(n))) return 'Fill in each number.'
    const sum = counts.reduce((a, n) => a + +n, 0)
    if (sum > l.out) return `Only ${l.out} ${l.out === 1 ? 'is' : 'are'} out.`
    if (!sum) return 'Enter how many came back.'
    if (returnedOn < l.loan.lentOn) return `This was only lent on ${shortDate(l.loan.lentOn)}.`
    return ''
  }
  const ticked = loans.filter((l) => entry(l).on)
  const blocked = !ticked.length || ticked.some((l) => problem(l, entry(l)))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (blocked) return
    const rows = ticked.flatMap((l): NewReturn[] => {
      const e = entry(l)
      const part = (quantity: string, condition: NewReturn['condition'], fine: string): NewReturn[] => (+quantity ? [{
        id: newId(), loanId: l.loan.id, quantity: +quantity, condition, note: condition === 'good' ? '' : e.note, fine: +fine > 0 ? { id: newId(), amount: +fine } : null,
      }] : [])
      return [...part(e.good, 'good', ''), ...part(e.damaged, 'damaged', e.damageFine), ...part(e.lost, 'lost', lossFine(l, e))]
    })
    const total = rows.reduce((sum, r) => sum + r.quantity, 0)
    if (act(`${plural(total, 'piece')} recorded for ${s.name}`, (d, today) => returnPieces(d, today, returnedOn, rows))) show(null)
  }
  const moveDue = () => {
    const ids = ticked.map((l) => l.loan.id)
    if (act(`Now due ${shortDate(dueOn)}`, (d) => changeDue(d, ids, dueOn))) setEntries({})
  }
  if (!loans.length) return <Modal title={`Return from ${s.name}`} onClose={() => show(null)}><p>{s.name} has nothing out now.</p></Modal>
  return (
    <Modal title={`Return from ${s.name}`} onClose={() => show(null)}>
      <form onSubmit={submit}>
        {loans.length > 1 && <p><button type="button" onClick={() => setEntries((x) => Object.fromEntries(loans.map((l) => [l.loan.id, { ...(x[l.loan.id] ?? entry(l)), on: ticked.length < loans.length }])))}>{ticked.length < loans.length ? 'Tick everything' : 'Untick everything'}</button></p>}
        {loans.map((l) => {
          const e = entry(l)
          const wrong = +e.damaged > 0 || +e.lost > 0
          const name = l.item.name
          return (
            <div className="box stk" key={l.loan.id}>
              <label className="tick" style={{ padding: 0 }}><input type="checkbox" checked={e.on} onChange={() => set(l, { on: !e.on })} />
                <span className="sp"><b>{l.out} × {name}</b><small className={l.overdue ? 'red' : 'mut'} style={{ display: 'block' }}>{lateness(l)}</small></span></label>
              {e.on && <>
                {l.out === 1
                  ? <label>Condition<select value={+e.lost ? 'lost' : +e.damaged ? 'damaged' : 'good'} onChange={(x) => { const v = x.target.value; set(l, { good: v === 'good' ? '1' : '0', damaged: v === 'damaged' ? '1' : '0', lost: v === 'lost' ? '1' : '0' }) }}>
                    <option value="good">Back in good condition</option><option value="damaged">Back, but damaged</option><option value="lost">Lost</option></select></label>
                  : <div className="three">{([['good', 'Good'], ['damaged', 'Damaged'], ['lost', 'Lost']] as const).map(([field, label]) => (
                    <label key={field}>{label}<input type="number" inputMode="numeric" min="0" max={l.out} step="1" required aria-label={`${name}, ${label.toLowerCase()}`} value={e[field]} onChange={(x) => set(l, { [field]: x.target.value })} /></label>
                  ))}</div>}
                {wrong && <>
                  <label>What happened, if you want a note<input maxLength={80} value={e.note} onChange={(x) => set(l, { note: x.target.value })} /></label>
                  {+e.damaged > 0 && <label>Fine for damage (₹)<input type="number" inputMode="numeric" min="0" step="1" value={e.damageFine} onChange={(x) => set(l, { damageFine: x.target.value })} /></label>}
                  {+e.lost > 0 && <label>Fine for loss (₹)<input type="number" inputMode="numeric" min="0" step="1" value={lossFine(l, e)} onChange={(x) => set(l, { lossFine: x.target.value })} /></label>}
                  <p className="mut">Leave a fine blank for none. It’s added to what {s.name} owes, apart from the fee.</p>
                </>}
                <p className="red" role="alert">{problem(l, e)}</p>
              </>}
            </div>
          )
        })}
        <label>Returned on<input type="date" required max={book.today} value={returnedOn} onChange={(e) => setReturnedOn(e.target.value)} /></label>
        <button className="main" disabled={blocked}>Record return</button>
      </form>
      <div className="stk mt" style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}><h3>Or give more time</h3>
        <label>New due date for what’s ticked<input type="date" min={book.today} value={dueOn} onChange={(e) => setDueOn(e.target.value)} /></label>
        <p><button disabled={!ticked.length || !dueOn} onClick={moveDue}>Change due date</button></p>
      </div>
    </Modal>
  )
}
