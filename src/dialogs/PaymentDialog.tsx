import { useState, type FormEvent } from 'react'
import { Modal } from '../components/Modal'
import { newId, rupees } from '../format'
import { addPayment, type PaymentMode } from '../rules'
import { useApp } from '../state/context'

export function PaymentDialog({ id }: { id: string }) {
  const { book, act, show } = useApp()
  const s = book.student(id)
  const [amount, setAmount] = useState(String(book.ledger(id).balance))
  const [mode, setMode] = useState<PaymentMode>('UPI')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    show(null)
    act(`${rupees(+amount)} recorded for ${s.name}`, (d, today) => addPayment(d, newId(), id, +amount, mode, today))
  }
  return (
    <Modal title={`Payment from ${s.name}`} onClose={() => show(null)}>
      <form onSubmit={submit}>
        <label>Amount (₹)<input type="number" min="1" step="1" inputMode="numeric" required value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <label>Paid by<select value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)}><option>UPI</option><option>Cash</option></select></label>
        <p className="mut">A smaller amount is kept as a part payment. Anything extra goes to the next month.</p>
        <button className="main">Record payment</button>
      </form>
    </Modal>
  )
}
