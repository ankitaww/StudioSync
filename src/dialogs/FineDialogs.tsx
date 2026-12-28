import { useState, type FormEvent } from 'react'
import { Modal } from '../components/Modal'
import { newId, rupees } from '../format'
import { cancelFine, chargeFine } from '../rules'
import { useApp, type Dialog } from '../state/context'

export function ChargeFine({ returnId, back }: { returnId: string; back: Dialog | null }) {
  const { book, act, show } = useApp()
  const r = book.data.loanReturns.find((x) => x.id === returnId)!
  const { item, student } = book.lending().loan(r.loanId)!
  const [amount, setAmount] = useState(r.condition === 'lost' && item.replacementCost ? String(item.replacementCost * r.quantity) : '')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const id = newId()
    if (act(`${rupees(+amount)} fine added`, (d, today) => chargeFine(d, today, id, returnId, +amount))) show(back)
  }
  return (
    <Modal title={`Fine for ${student.name}`} onClose={() => show(back)}>
      <form onSubmit={submit}>
        <p>For {r.quantity} × {item.name}, {r.condition}. It’s added to what they owe from today, apart from the fee.</p>
        <label>Amount (₹)<input type="number" inputMode="numeric" min="1" step="1" required value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <button className="main">Add fine</button>
      </form>
    </Modal>
  )
}

export function CancelFine({ fineId, back }: { fineId: string; back: Dialog | null }) {
  const { book, act, show } = useApp()
  const fine = book.data.fines.find((f) => f.id === fineId)!
  const [reason, setReason] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (act('Fine cancelled', (d, today) => cancelFine(d, today, fineId, reason))) show(back)
  }
  return (
    <Modal title={`Cancel the ${rupees(fine.amount)} fine`} onClose={() => show(back)}>
      <form onSubmit={submit}>
        <p>It stays on record as cancelled and is no longer owed. If it was already paid, the money counts as paid ahead.</p>
        <label>Reason<input required maxLength={80} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <button className="main">Cancel fine</button>
      </form>
    </Modal>
  )
}
