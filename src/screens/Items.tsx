import { ScreenShell } from '../components/Shell'
import { lateness } from '../components/StudentItems'
import { batchName, plural, shortDate } from '../format'
import { itemReminder } from '../messages'
import { useApp } from '../state/context'

const VIEWS = [['out', 'Out now'], ['all', 'All items']] as const

export function Items() {
  const { book, view, setView, show } = useApp()
  const lending = book.lending()
  const { items } = book.data
  const search = view.itemSearch.trim().toLowerCase()
  const list = items.filter((i) => `${i.name} ${i.note}`.toLowerCase().includes(search) && (!view.itemCategory || i.category === view.itemCategory))
    .sort((a, b) => Number(a.retired) - Number(b.retired) || a.name.localeCompare(b.name))
  return (
    <ScreenShell hero={<>
      <h1>{items.length ? `${plural(lending.piecesOut, 'piece')} out` : 'No items yet'}</h1>
      <p className="sub">{!items.length ? 'Keep track of what you lend to students.' : lending.piecesOverdue ? `${lending.piecesOverdue} overdue.` : lending.piecesOut ? 'Nothing is overdue.' : 'Everything is in.'}</p>
    </>}>
      <div className="row" style={{ marginBottom: 16 }}>
        {VIEWS.map(([key, label]) => <button key={key} className={view.itemView === key ? 'main' : ''} aria-pressed={view.itemView === key} onClick={() => setView({ itemView: key })}>{label}</button>)}
        <span className="sp" />
        <button className={items.length ? 'main' : ''} disabled={!items.length} onClick={() => show({ type: 'lend' })}>Lend</button>
        <button className={items.length ? '' : 'main'} onClick={() => show({ type: 'addItem' })}>Add item</button>
      </div>
      {view.itemView === 'out' ? <section>
        {lending.holders.map(({ student, loans }) => (
          <div className="card" key={student.id}>
            <div className="row"><div className="sp"><h3>{student.name}</h3><small className="mut">{batchName(book.currentBatch(student.id), book.today)}{book.hasLeft(student.id) && ', has left'}</small></div>
              <button aria-label={`Remind ${student.name}`} onClick={() => show({ type: 'message', title: 'Item reminder', text: itemReminder(student, loans, book.today), to: [student.id] })}>Remind</button>
              <button className="main" aria-label={`Return from ${student.name}`} onClick={() => show({ type: 'return', id: student.id })}>Return</button></div>
            {loans.map((l) => (
              <button className="kid" key={l.loan.id} onClick={() => show({ type: 'item', itemId: l.item.id })}>
                <span className="n"><b>{l.out} × {l.item.name}</b><small>Lent {shortDate(l.loan.lentOn)}{l.loan.eventName && ` for ${l.loan.eventName}`}{l.out < l.loan.quantity && `, ${l.loan.quantity - l.out} of ${l.loan.quantity} back`}</small></span>
                <span className={l.overdue ? 'red' : 'mut'}>{lateness(l)}</span>
              </button>
            ))}
          </div>
        ))}
        {!lending.holders.length && <p>{items.length ? 'Nothing is out. Lend something and it shows here.' : 'Add the costumes, jewellery and other things you lend, then record who has them.'}</p>}
      </section> : <>
        <div className="tools">
          <input type="search" placeholder="Search items" aria-label="Search items" value={view.itemSearch} onChange={(e) => setView({ itemSearch: e.target.value })} />
          <select aria-label="Category" value={view.itemCategory} onChange={(e) => setView({ itemCategory: e.target.value })}>
            <option value="">All categories</option>{['Costume', 'Jewellery', 'Other'].map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <section>
          {list.length ? <div className="two">{list.map((i) => {
            const s = lending.stock(i.id)
            return (
              <button className="kid" key={i.id} onClick={() => show({ type: 'item', itemId: i.id })}>
                <span className="n"><b>{i.name}</b><small>{i.category}{i.note && `, ${i.note}`}</small>
                  {(s.out > 0 || s.unusable > 0) && <small>{[s.out && `${s.out} out`, s.unusable && `${s.unusable} damaged or lost`].filter(Boolean).join(', ')}</small>}</span>
                <span className="tag">{i.retired ? 'Retired' : `${s.available} of ${s.owned} available`}</span>
              </button>
            )
          })}</div> : <p>{items.length ? 'No item matches. Try another name or category.' : 'No items yet.'}</p>}
        </section>
      </>}
    </ScreenShell>
  )
}
