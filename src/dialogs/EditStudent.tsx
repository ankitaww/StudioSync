import { useState, type FormEvent } from 'react'
import { BroughtIn } from '../components/BroughtIn'
import { Modal } from '../components/Modal'
import { MAX_OPENING_CREDITS } from '../data/validate'
import { rupees } from '../format'
import { changeJoinDate, createBook, editStudent, joinDateProblem, monthName, settle, type StudioData } from '../rules'
import { useApp } from '../state/context'

export function EditStudent({ id }: { id: string }) {
  const { book, act, show } = useApp()
  const s = book.student(id)
  const [seen] = useState(book.data)
  const [name, setName] = useState(s.name)
  const [phone, setPhone] = useState(s.phone)
  const [joinDate, setJoinDate] = useState(s.joinDate)
  const [owed, setOwed] = useState(String(s.openingBalance))
  const [credits, setCredits] = useState(String(s.openingCredits))
  const moved = joinDate !== s.joinDate
  const problem = !joinDate ? 'Pick a joining date.' : moved ? joinDateProblem(book.data, book.today, id, joinDate) : null
  const before = book.ledger(id)
  const change = (d: StudioData, today: string) => {
    const next = editStudent(d, id, { name: name.trim(), phone: phone.trim(), openingBalance: +owed, openingCredits: +credits })
    return moved ? changeJoinDate(next, today, id, joinDate) : next
  }
  const usable = [owed, credits].every((n) => /^\d+$/.test(n)) && +credits <= MAX_OPENING_CREDITS
  const rebilled = moved || +owed !== s.openingBalance || +credits !== s.openingCredits
  const after = rebilled && usable && !problem ? createBook(settle(change(book.data, book.today), book.today), book.today).ledger(id) : null
  const back = () => show({ type: 'student', id, month: book.currentMonth })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (problem) return
    if (!name.trim()) return setName('')
    const done = act('Details saved', change, book.today, seen)
    if (done) back()
  }
  return (
    <Modal title={`Edit ${s.name}`} onClose={back}>
      <form onSubmit={submit}>
        <label>Name<input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Parent’s phone<input type="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label>Joined on<input type="date" required value={joinDate} onChange={(e) => setJoinDate(e.target.value)} /></label>
        <BroughtIn owed={owed} credits={credits} onOwed={setOwed} onCredits={setCredits} />
        <p className="red" role="alert">{problem}</p>
        {after && <div className="note" aria-live="polite"><b>This changes the bill.</b>{'\n'}{monthName(book.currentMonth)} fee: {rupees(before.charge)} now, {rupees(after.charge)} after{'\n'}Still due: {rupees(before.balance)} now, {rupees(after.balance)} after{after.ahead ? `, with ${rupees(after.ahead)} paid ahead` : ''}{'\n'}To make up: {before.credits.length} now, {after.credits.length} after</div>}
        <button className="main" disabled={problem !== null}>Save</button>
      </form>
    </Modal>
  )
}
