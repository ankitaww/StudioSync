import { useState, type FormEvent } from 'react'
import { Modal } from '../components/Modal'
import { newId } from '../format'
import { addItem, editItem, type Category } from '../rules'
import { useApp } from '../state/context'

/** Adds an item, or edits one. */
export function ItemForm({ id }: { id?: string }) {
  const { book, act, show } = useApp()
  const [seen] = useState(book.data)
  const old = book.data.items.find((i) => i.id === id)
  const [name, setName] = useState(old?.name ?? '')
  const [category, setCategory] = useState<Category>(old?.category ?? 'Costume')
  const [quantity, setQuantity] = useState(String(old?.quantity ?? 1))
  const [note, setNote] = useState(old?.note ?? '')
  const [cost, setCost] = useState(old?.replacementCost ? String(old.replacementCost) : '')
  const stock = old && book.lending().stock(old.id)
  const min = stock ? stock.out + stock.unusable : 1
  const back = () => show(old ? { type: 'item', itemId: old.id } : null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setName('')
    const details = { name, category, quantity: +quantity, note, replacementCost: cost.trim() ? +cost : null }
    const itemId = old?.id ?? newId()
    if (act(old ? 'Item saved' : `${name.trim()} added`, (d, today) => (old ? editItem(d, today, itemId, details) : addItem(d, itemId, details)), book.today, seen)) back()
  }
  return (
    <Modal title={old ? `Edit ${old.name}` : 'Add an item'} onClose={back}>
      <form onSubmit={submit}>
        <label>Name<input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Category<select value={category} onChange={(e) => setCategory(e.target.value as Category)}>{['Costume', 'Jewellery', 'Other'].map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>How many you own<input type="number" inputMode="numeric" min={min} max="9999" step="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} /></label>
        {stock && min > 0 && <p className="mut">At least {min}, because {stock.out} {stock.out === 1 ? 'is' : 'are'} out and {stock.unusable} damaged or lost.</p>}
        <label>Size or note, if any<input maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <label>Replacement cost of one (₹), if known<input type="number" inputMode="numeric" min="1" step="1" value={cost} onChange={(e) => setCost(e.target.value)} /></label>
        <button className="main">{old ? 'Save' : 'Add item'}</button>
      </form>
    </Modal>
  )
}
