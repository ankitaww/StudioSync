import { useState, type FormEvent } from 'react'
import { Modal } from '../components/Modal'
import { newId, rupees } from '../format'
import { recordPayment, type PaymentMode } from '../rules'
import { useApp } from '../state/context'

export function PaymentDialog({ id }: { id: string }) {
  const { book, act, show } = useApp()
  const s = book.student(id)
  const [amount, setAmount] = useState(String(book.ledger(id).balance))
  const [mode, setMode] = useState<PaymentMode>('UPI')
  const [paidOn, setPaidOn] = useState(book.today)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const paymentId = newId()
    if (act(`${rupees(+amount)} recorded for ${s.name}`, (d, today) => recordPayment(d, today, paymentId, id, { amount: +amount, mode, paidOn }))) show(null)
  }
  return (
    <Modal title={`Payment from ${s.name}`} onClose={() => show(null)}>
      <form onSubmit={submit}>
        <label>Amount (₹)<input type="number" min="1" step="1" inputMode="numeric" required value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <label>Paid by<select value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)}><option>UPI</option><option>Cash</option></select></label>
        <label>Paid on<input type="date" required max={book.today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></label>
        {book.ledger(id).finesDue > 0 && <p>{book.ledger(id).balance > book.ledger(id).finesDue ? `${rupees(book.ledger(id).balance - book.ledger(id).finesDue)} in fees and ${rupees(book.ledger(id).finesDue)} in fines.` : 'All of this is fines. The fee is paid.'}</p>}
        <p className="mut">A smaller amount is kept as a part payment. Anything extra goes to the next month.</p>
        <button className="main">Record payment</button>
      </form>
    </Modal>
  )
}
