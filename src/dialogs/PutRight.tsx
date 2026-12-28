import { useState, type FormEvent } from 'react'
import { Modal } from '../components/Modal'
import { newId, plural, rupees, shortDate } from '../format'
import { cancelFine, isUnusable, resolveReturn } from '../rules'
import { useApp, type Dialog } from '../state/context'

/** For damaged or lost pieces that are fixed, found or gone for good. */
export function PutRight({ returnId, back }: { returnId: string; back: Dialog | null }) {
  const { book, act, show } = useApp()
  const [seen] = useState(book.data)
  const r = book.data.loanReturns.find((x) => x.id === returnId)!
  const { item, student } = book.lending().loan(r.loanId)!
  const fine = book.lending().fineFor(returnId)
  const [writeOff, setWriteOff] = useState(false)
  const [quantity, setQuantity] = useState(String(r.quantity))
  const [on, setOn] = useState(book.today)
  const [forgive, setForgive] = useState(false)
  const done = r.condition === 'lost' ? 'Found' : 'Fixed'
  const canForgive = fine !== null && !writeOff && +quantity === r.quantity
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const restId = newId()
    const ok = act(`${plural(+quantity, 'piece')} ${writeOff ? 'written off' : done.toLowerCase()}`, (d, today) => {
      const next = resolveReturn(d, today, returnId, +quantity, on, writeOff, restId)
      return canForgive && forgive ? cancelFine(next, today, fine.id, done) : next
    }, book.today, seen)
    if (ok) show(back)
  }
  if (!isUnusable(r)) return <Modal title={item.name} onClose={() => show(back)}><p>This has already been put right.</p></Modal>
  return (
    <Modal title={`${item.name}, ${r.condition}`} onClose={() => show(back)}>
      <form onSubmit={submit}>
        <p>{plural(r.quantity, 'piece')} {r.condition} by {student.name}, {shortDate(r.returnedOn)}{r.note && `: ${r.note}`}.</p>
        <fieldset><legend>What happened?</legend>
          <label className="pick"><input type="radio" name="end" checked={!writeOff} onChange={() => setWriteOff(false)} /><span><b>{done}</b>It can be lent again.</span></label>
          <label className="pick"><input type="radio" name="end" checked={writeOff} onChange={() => setWriteOff(true)} /><span><b>Write off</b>It’s gone for good, so you own fewer.</span></label>
        </fieldset>
        {r.quantity > 1 && <label>How many?<input type="number" inputMode="numeric" min="1" max={r.quantity} step="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} /></label>}
        <label>Date<input type="date" required min={r.returnedOn} max={book.today} value={on} onChange={(e) => setOn(e.target.value)} /></label>
        {canForgive && <label className="pick"><input type="checkbox" checked={forgive} onChange={(e) => setForgive(e.target.checked)} /><span><b>Cancel the {rupees(fine.amount)} fine too</b>If it was already paid, the money counts as paid ahead.</span></label>}
        <button className="main">Save</button>
      </form>
    </Modal>
  )
}
