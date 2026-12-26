import { useState, type FormEvent } from 'react'
import { Modal } from '../components/Modal'
import { newId } from '../format'
import { addBatch, DAY_SHORT, WEEK, type Level } from '../rules'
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
    show(null)
    act('Batch added', (d) => addBatch(d, { id: newId(), level, days: WEEK.filter((x) => days.includes(x)), time, seats: +seats }))
  }
  return (
    <Modal title="Add a batch" onClose={() => show(null)}>
      <form onSubmit={submit}>
        <fieldset><legend>Days (two or more)</legend><div className="row">
          {WEEK.map((d) => (
            <label key={d} className="row" style={{ gap: 6, minHeight: 44 }}>
              <input type="checkbox" checked={days.includes(d)} onChange={(e) => setDays(e.target.checked ? [...days, d] : days.filter((x) => x !== d))} />{DAY_SHORT[d]}
            </label>
          ))}
        </div></fieldset>
        <label>Start time<input type="time" required value={time} onChange={(e) => setTime(e.target.value)} /></label>
        <label>Level<select value={level} onChange={(e) => setLevel(e.target.value as Level)}>{['Beginners', 'Intermediate', 'Advanced'].map((l) => <option key={l}>{l}</option>)}</select></label>
        <label>Seats<input type="number" min="1" max="60" required value={seats} onChange={(e) => setSeats(e.target.value)} /></label>
        <p className="red" role="alert">{error}</p>
        <button className="main">Add batch</button>
      </form>
    </Modal>
  )
}
