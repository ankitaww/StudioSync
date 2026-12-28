import { useState, type FormEvent } from 'react'
import { Modal } from '../components/Modal'
import { batchName, newId, plural } from '../format'
import { itemsGiven } from '../messages'
import { addDays, lend, shortages } from '../rules'
import { useApp } from '../state/context'

export function LendDialog({ students: first = [], item }: { students?: string[]; item?: string }) {
  const { book, act, show } = useApp()
  const [chosen, setChosen] = useState<string[]>(first)
  const [itemIds, setItemIds] = useState<string[]>(item ? [item] : [])
  /** Typed quantities by student and item. Anything not typed is 1. */
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [eventName, setEventName] = useState('')
  const [lentOn, setLentOn] = useState(book.today)
  const [dueOn, setDueOn] = useState(addDays(book.today, 7))
  const lending = book.lending()
  const here = book.data.students.filter((s) => !book.hasLeft(s.id)).sort((a, b) => a.name.localeCompare(b.name))
  const students = here.filter((s) => chosen.includes(s.id))
  const items = itemIds.flatMap((id) => book.data.items.filter((i) => i.id === id))
  const key = (student: string, itemId: string) => `${student}|${itemId}`
  const quantity = (student: string, itemId: string) => typed[key(student, itemId)] ?? '1'
  const all = students.flatMap((s) => items.map((i) => ({ studentId: s.id, itemId: i.id, text: quantity(s.id, i.id) })))
  const bad = all.some((r) => !/^\d{1,4}$/.test(r.text))
  const rows = all.map(({ text, ...r }) => ({ ...r, quantity: +text })).filter((r) => r.quantity > 0)
  const short = bad ? [] : shortages(book.data, book.today, rows)
  const dates = lentOn > book.today ? 'The lending date can’t be in the future.' : dueOn < lentOn ? 'The due date can’t be before the lending date.' : ''
  const matches = here.filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()))
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (bad || dates || short.length || !rows.length) return
    const loans = rows.map((r) => ({ ...r, id: newId() }))
    const total = rows.reduce((sum, r) => sum + r.quantity, 0)
    if (!act(`${plural(total, 'piece')} lent`, (d, today) => lend(d, today, loans, { lentOn, dueOn, eventName }))) return
    const each = students.flatMap((s) => {
      const own = rows.filter((r) => r.studentId === s.id).map((r) => ({ name: items.find((i) => i.id === r.itemId)!.name, quantity: r.quantity }))
      return own.length ? [{ id: s.id, text: itemsGiven(s, own, eventName, dueOn) }] : []
    })
    show({ type: 'messages', title: each.length > 1 ? 'Tell the parents' : 'Tell the parent', each })
  }
  return (
    <Modal title="Lend items" onClose={() => show(null)}>
      <form onSubmit={submit}>
        <fieldset><legend>Who is it for? {chosen.length > 0 && `${students.length} chosen`}</legend>
          <select aria-label="Add a whole batch" value="" onChange={(e) => {
            const id = e.target.value
            if (id) setChosen((c) => [...new Set([...c, ...here.filter((s) => book.currentBatch(s.id).id === id).map((s) => s.id)])])
          }}>
            <option value="">Add a whole batch</option>
            {book.data.batches.map((b) => <option key={b.id} value={b.id}>{batchName(b, book.today)} ({book.size(b.id)})</option>)}
          </select>
          <input type="search" aria-label="Find a student" placeholder="Find a student" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} />
          <div className="picks">{matches.map((s) => <label className="tick" key={s.id}><input type="checkbox" checked={chosen.includes(s.id)} onChange={() => toggle(s.id)} />{s.name}</label>)}
            {!matches.length && <p style={{ padding: 12 }}>No student matches.</p>}</div>
          {chosen.length > 0 && <p><button type="button" onClick={() => setChosen([])}>Clear students</button></p>}
        </fieldset>
        <label>Add an item
          <select value="" onChange={(e) => { if (e.target.value) setItemIds((x) => [...x, e.target.value]) }}>
            <option value="">Choose an item</option>
            {book.data.items.filter((i) => !i.retired && !itemIds.includes(i.id)).sort((a, b) => a.name.localeCompare(b.name)).map((i) => {
              const { available } = lending.stock(i.id)
              return <option key={i.id} value={i.id} disabled={!available}>{i.name}{i.note && `, ${i.note}`} ({available ? `${available} available` : 'none left'})</option>
            })}
          </select>
        </label>
        {items.length > 0 && <div className="note" aria-live="polite">{items.map((i) => {
          const { available } = lending.stock(i.id)
          const wanted = rows.filter((r) => r.itemId === i.id).reduce((sum, r) => sum + r.quantity, 0)
          const lack = short.find((x) => x.item.id === i.id)
          return (
            <div className="row flat" key={i.id}><span className="sp"><b>{i.name}</b>: {wanted} of {available} available{lack && <span className="red">. {lack.short} short</span>}</span>
              <button type="button" aria-label={`Take out ${i.name}`} onClick={() => setItemIds((x) => x.filter((y) => y !== i.id))}>✕</button></div>
          )
        })}</div>}
        {students.length > 0 && items.length > 0 && <fieldset><legend>How many each? Put 0 to leave one out.</legend>
          {students.map((s) => (
            <div className="box" key={s.id}><b>{s.name}</b>
              {items.map((i) => (
                <label className="qty mt" key={i.id}><span>{i.name}</span>
                  <input type="number" inputMode="numeric" min="0" max="9999" step="1" required aria-label={`${i.name} for ${s.name}`} value={quantity(s.id, i.id)} onChange={(e) => setTyped((t) => ({ ...t, [key(s.id, i.id)]: e.target.value }))} /></label>
              ))}
            </div>
          ))}
        </fieldset>}
        <label>Event, if any<input maxLength={60} value={eventName} onChange={(e) => setEventName(e.target.value)} /></label>
        <label>Given on<input type="date" required max={book.today} value={lentOn} onChange={(e) => setLentOn(e.target.value)} /></label>
        <label>Due back on<input type="date" required min={lentOn} value={dueOn} onChange={(e) => setDueOn(e.target.value)} /></label>
        <p className="red" role="alert">{dates || (short.length ? `Not enough of ${short.map((x) => x.item.name).join(', ')}. Lower the numbers to lend.` : '')}</p>
        <button className="main" disabled={!rows.length || bad || short.length > 0 || dates !== ''}>Lend {rows.length > 0 && !bad ? plural(rows.reduce((sum, r) => sum + r.quantity, 0), 'piece') : ''}</button>
      </form>
    </Modal>
  )
}
