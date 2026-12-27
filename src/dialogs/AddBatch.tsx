import { useState, type FormEvent } from 'react'
import { Modal } from '../components/Modal'
import { DayPicker } from '../components/DayPicker'
import { newId } from '../format'
import { addBatch, FROM_THE_START, type Level } from '../rules'
import { useApp } from '../state/context'

export function AddBatch() {
  const { act, show } = useApp()
  const [days, setDays] = useState<number[]>([])
  const [time, setTime] = useState('17:00')
  const [level, setLevel] = useState<Level>('Beginners')
  const [seats, setSeats] = useState('8')
  const [error, setError] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (days.length < 2) return setError('Pick at least two days, so a month can hold 8 classes.')
    const id = newId()
    if (act('Batch added', (d) => addBatch(d, { id, level, schedules: [{ from: FROM_THE_START, days }], time, seats: +seats }))) show(null)
  }
  return (
    <Modal title="Add a batch" onClose={() => show(null)}>
      <form onSubmit={submit}>
        <DayPicker days={days} onChange={setDays} />
        <label>Start time<input type="time" required value={time} onChange={(e) => setTime(e.target.value)} /></label>
        <label>Level<select value={level} onChange={(e) => setLevel(e.target.value as Level)}>{['Beginners', 'Intermediate', 'Advanced'].map((l) => <option key={l}>{l}</option>)}</select></label>
        <label>Seats<input type="number" min="1" max="60" required value={seats} onChange={(e) => setSeats(e.target.value)} /></label>
        <p className="red" role="alert">{error}</p>
        <button className="main">Add batch</button>
      </form>
    </Modal>
  )
}
