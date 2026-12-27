import { useState, type FormEvent } from 'react'
import { Modal } from '../components/Modal'
import { rupees } from '../format'
import { changeJoinDate, createBook, editStudent, joinDateProblem, monthName, settle } from '../rules'
import { useApp } from '../state/context'

export function EditStudent({ id }: { id: string }) {
  const { book, act, show } = useApp()
  const s = book.student(id)
  const [name, setName] = useState(s.name)
  const [phone, setPhone] = useState(s.phone)
  const [joinDate, setJoinDate] = useState(s.joinDate)
  const moved = joinDate !== s.joinDate
  const problem = !joinDate ? 'Pick a joining date.' : moved ? joinDateProblem(book.data, book.today, id, joinDate) : null
  const before = book.ledger(id)
  const after = moved && !problem ? createBook(settle(changeJoinDate(book.data, book.today, id, joinDate), book.today), book.today).ledger(id) : null
  const back = () => show({ type: 'student', id, month: book.currentMonth })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (problem) return
    if (!name.trim()) return setName('')
    const done = act('Details saved', (d, today) => {
      const next = editStudent(d, id, { name: name.trim(), phone: phone.trim() })
      return moved ? changeJoinDate(next, today, id, joinDate) : next
    })
    if (done) back()
  }
  return (
    <Modal title={`Edit ${s.name}`} onClose={back}>
      <form onSubmit={submit}>
        <label>Name<input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Parent’s phone<input type="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label>Joined on<input type="date" required value={joinDate} onChange={(e) => setJoinDate(e.target.value)} /></label>
        <p className="red" role="alert">{problem}</p>
        {after && <div className="note" aria-live="polite"><b>This changes the bill.</b>{'\n'}{monthName(book.currentMonth)} fee: {rupees(before.charge)} now, {rupees(after.charge)} after{'\n'}Still due: {rupees(before.balance)} now, {rupees(after.balance)} after{after.ahead ? `, with ${rupees(after.ahead)} paid ahead` : ''}</div>}
        <button className="main" disabled={problem !== null}>Save</button>
      </form>
    </Modal>
  )
}
