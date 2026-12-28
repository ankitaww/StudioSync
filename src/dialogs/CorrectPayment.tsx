import { useState, type FormEvent } from 'react'
import { Modal } from '../components/Modal'
import { newId, rupees, shortDate } from '../format'
import { correctPayment, type PaymentMode } from '../rules'
import { useApp } from '../state/context'

export function CorrectPayment({ paymentId }: { paymentId: string }) {
  const { book, act, show } = useApp()
  const p = book.data.payments.find((x) => x.id === paymentId)!
  const [replace, setReplace] = useState(true)
  const [amount, setAmount] = useState(String(p.amount))
  const [mode, setMode] = useState<PaymentMode>(p.mode)
  const [paidOn, setPaidOn] = useState(p.paidOn)
  const [reason, setReason] = useState('')
  const back = () => show({ type: 'student', id: p.studentId, month: book.currentMonth })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const newOne = replace ? { id: newId(), amount: +amount, mode, paidOn } : null
    if (act(replace ? `Receipt ${p.receiptNo} voided and corrected` : `Receipt ${p.receiptNo} voided`,
      (d, today) => correctPayment(d, today, paymentId, reason, newOne))) back()
  }
  return (
    <Modal title={`Correct receipt ${p.receiptNo}`} onClose={back}>
      <form onSubmit={submit}>
        <p>{rupees(p.amount)} by {p.mode} from {book.student(p.studentId).name}, {shortDate(p.paidOn)}. It stays on record as voided and stops counting.</p>
        <fieldset><legend>What should happen?</legend>
          <label className="pick"><input type="radio" name="fix" checked={replace} onChange={() => setReplace(true)} /><span><b>Record it correctly</b>The right details get a new receipt number.</span></label>
          <label className="pick"><input type="radio" name="fix" checked={!replace} onChange={() => setReplace(false)} /><span><b>Only void it</b>For a payment that was never made, or was put against the wrong student.</span></label>
        </fieldset>
        {replace && <>
          <label>Amount (₹)<input type="number" min="1" step="1" inputMode="numeric" required value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label>Paid by<select value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)}><option>UPI</option><option>Cash</option></select></label>
          <label>Paid on<input type="date" required max={book.today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></label>
        </>}
        <label>Reason<input required maxLength={80} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <button className="main">{replace ? 'Void and record again' : 'Void payment'}</button>
      </form>
    </Modal>
  )
}
