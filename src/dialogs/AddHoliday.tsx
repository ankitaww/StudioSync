import { useState, type FormEvent } from 'react'
import { Modal } from '../components/Modal'
import { addHoliday, monthOf } from '../rules'
import { useApp } from '../state/context'

export function AddHoliday() {
  const { book, act, show, setView } = useApp()
  const [seen] = useState(book.data)
  const [date, setDate] = useState('')
  const [name, setName] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setName('')
    if (!act('Holiday added', (d) => addHoliday(d, date, name.trim()), book.today, seen)) return
    show(null)
    setView({ planMonth: monthOf(date) })
  }
  return (
    <Modal title="Add a holiday" onClose={() => show(null)}>
      <form onSubmit={submit}>
        <label>Date<input type="date" required min={book.today} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label>Name<input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className="main">Add holiday</button>
      </form>
    </Modal>
  )
}
