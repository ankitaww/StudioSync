import { useState, type FormEvent } from 'react'
import { BroughtIn } from '../components/BroughtIn'
import { Modal } from '../components/Modal'
import { batchName, longDate, newId, plural, rupees } from '../format'
import { addMonths, addStudent, firstDay, monthName, quote } from '../rules'
import { useApp } from '../state/context'

export function AddStudent() {
  const { book, act, show } = useApp()
  const { batches } = book.data
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [batchId, setBatchId] = useState((batches.find((b) => !book.isFull(b)) ?? batches[0])?.id ?? '')
  const [joinDate, setJoinDate] = useState(book.today)
  const [owed, setOwed] = useState('0')
  const [credits, setCredits] = useState('0')
  const close = () => show(null)
  if (!batchId) return <Modal title="Add a student" onClose={close}><div className="stk"><p>Students join a batch, so add a batch first.</p><button className="main" onClick={() => show({ type: 'addBatch' })}>Add batch</button></div></Modal>

  const min = firstDay(book.currentMonth)
  const q = joinDate >= min ? quote(book.data, book.today, joinDate, batchId) : null
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setName('')
    const student = { id: newId(), name: trimmed, phone: phone.trim(), joinDate, openingBalance: +owed, openingCredits: +credits }
    const enrolmentId = newId()
    if (act(`${trimmed} added`, (d) => addStudent(d, student, batchId, enrolmentId))) show(null)
  }
  return (
    <Modal title="Add a student" onClose={close}>
      <form onSubmit={submit}>
        <label>Name<input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Parent’s phone<input type="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label>Batch<select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
          {batches.map((b) => <option key={b.id} value={b.id}>{batchName(b, book.today)} ({book.size(b.id)}/{b.seats})</option>)}
        </select></label>
        <label>Joins on<input type="date" required min={min} value={joinDate} onChange={(e) => setJoinDate(e.target.value)} /></label>
        <BroughtIn owed={owed} credits={credits} onOwed={setOwed} onCredits={setCredits} />
        <div className="note" aria-live="polite">
          {q && q.month < book.settings.billingStartMonth ? `No bill for ${monthName(q.month)}. ${rupees(book.settings.termFee)} from ${longDate(firstDay(book.settings.billingStartMonth))}.` : q ? <><span className="big" style={{ fontSize: 30 }}>{rupees(q.charge)}</span> for {monthName(q.month)}, covering {plural(q.entitlement, 'class')}{q.gaps ? `, ${q.gaps} of them as compensation` : ''}. Then {rupees(book.settings.termFee)} from {longDate(firstDay(addMonths(q.month, 1)))}.</> : 'Pick a joining date in this month or later.'}
          {+owed > 0 && `\nPlus ${rupees(+owed)} already owed.`}
          {book.isFull(book.batch(batchId)) && <>{'\n'}<span className="red">This batch is already full.</span></>}
        </div>
        <button className="main">Add student</button>
      </form>
    </Modal>
  )
}
