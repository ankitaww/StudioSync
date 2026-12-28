import { useState, type FormEvent } from 'react'
import { DayPicker } from '../components/DayPicker'
import { Modal } from '../components/Modal'
import { batchName, listDays, shortDate } from '../format'
import { addDays, changeDays, daysOn, editBatch, nextSchedule, visitsLost, type Level } from '../rules'
import { useApp } from '../state/context'

export function EditBatch({ batchId }: { batchId: string }) {
  const { book, act, show } = useApp()
  const b = book.batch(batchId)
  const [seen] = useState(book.data)
  const tomorrow = addDays(book.today, 1)
  const planned = nextSchedule(b, book.today)
  const now = daysOn(b, book.today)
  const [level, setLevel] = useState<Level>(b.level)
  const [time, setTime] = useState(b.time)
  const [seats, setSeats] = useState(String(b.seats))
  const [days, setDays] = useState(planned?.days ?? now)
  const [from, setFrom] = useState(planned?.from ?? tomorrow)
  const start = planned && listDays(days) === listDays(now) ? tomorrow : from
  const changed = planned ? listDays(days) !== listDays(planned.days) || start !== planned.from : listDays(days) !== listDays(now)
  const lost = changed && start >= tomorrow ? visitsLost(book.data, batchId, start, days) : []
  const taken = book.size(batchId)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (days.length < 2) return
    const done = act('Batch saved', (d, today) => {
      const next = editBatch(d, today, batchId, { level, time, seats: +seats })
      return changed ? changeDays(next, today, batchId, start, days) : next
    }, book.today, seen)
    if (done) show(null)
  }
  return (
    <Modal title={`Edit ${batchName(b, book.today)}`} onClose={() => show(null)}>
      <form onSubmit={submit}>
        <label>Level<select value={level} onChange={(e) => setLevel(e.target.value as Level)}>{['Beginners', 'Intermediate', 'Advanced'].map((l) => <option key={l}>{l}</option>)}</select></label>
        <label>Start time<input type="time" required value={time} onChange={(e) => setTime(e.target.value)} /></label>
        <label>Seats ({taken} taken)<input type="number" min={Math.max(1, taken)} max="60" required value={seats} onChange={(e) => setSeats(e.target.value)} /></label>
        <DayPicker days={days} onChange={setDays} />
        {days.length < 2 && <p className="red" role="alert">Pick at least two days, so a month can hold {book.settings.classCount} classes.</p>}
        {(changed || planned) && listDays(days) !== listDays(now) && <label>New days start on<input type="date" required min={tomorrow} value={from} onChange={(e) => setFrom(e.target.value)} /></label>}
        {planned && <p className="mut">{listDays(planned.days)} is already planned from {shortDate(planned.from)}. {listDays(days) === listDays(now) ? 'Saving cancels that change.' : start > planned.from ? 'That still happens, and these days take over later.' : 'Saving here replaces it.'}</p>}
        {changed && <p className="mut">Classes before then stay as they were. This month’s fees don’t change, and any class lost becomes a compensation class.</p>}
        {lost.length > 0 && <div className="note"><b>These booked visits will be removed:</b>{lost.map((v) => `\n${book.student(v.studentId).name}, ${shortDate(v.date)}`)}{'\n'}Any compensation class used is given back.</div>}
        <button className="main" disabled={days.length < 2}>{lost.length ? 'Remove visits and save' : 'Save'}</button>
      </form>
    </Modal>
  )
}
