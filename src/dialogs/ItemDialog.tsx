import { Modal } from '../components/Modal'
import { lateness, outcome } from '../components/StudentItems'
import { rupees, shortDate } from '../format'
import { isUnusable, removeItem, retireItem, type LoanState } from '../rules'
import { useApp } from '../state/context'

export function ItemDialog({ id }: { id: string }) {
  const { book, act, show } = useApp()
  const item = book.data.items.find((i) => i.id === id)!
  const lending = book.lending()
  const s = lending.stock(id)
  const loans = lending.loansOf(id)
  const open = loans.filter((l) => l.out > 0)
  const broken = loans.flatMap((l) => l.returns.filter(isUnusable).map((r) => ({ l, r })))
  const lines = (l: LoanState) => l.returns.map((r) => <small key={r.id}>{outcome(r)}</small>)
  return (
    <Modal title={item.name} onClose={() => show(null)}>
      <div className="stk">
        <p>{item.category}{item.note && `, ${item.note}`}. {item.replacementCost ? `${rupees(item.replacementCost)} to replace one.` : ''}{item.retired && ' Retired, so it can’t be lent.'}</p>
        <p><b>{s.available} of {s.owned} available.</b> {s.out} out{s.unusable ? `, ${s.unusable} damaged or lost` : ''}.</p>
        <div className="row">
          {!item.retired && <button className="main" disabled={!s.available} onClick={() => show({ type: 'lend', item: id })}>Lend</button>}
          <button onClick={() => show({ type: 'editItem', itemId: id })}>Edit</button>
          <button onClick={() => act(item.retired ? `${item.name} is back in use` : `${item.name} retired`, (d) => retireItem(d, id, !item.retired))}>{item.retired ? 'Use again' : 'Retire'}</button>
          {!book.data.loans.some((l) => l.itemId === id) && <button onClick={() => { if (act(`${item.name} deleted`, (d) => removeItem(d, id))) show(null) }}>Delete</button>}
        </div>
        <div><h3 style={{ marginBottom: 8 }}>Who has it</h3>
          {open.map((l) => (
            <div className="kid" key={l.loan.id} style={{ flexWrap: 'wrap' }}>
              <span className="n" style={{ minWidth: 150 }}><b>{l.student.name}, {l.out}</b><small>Lent {shortDate(l.loan.lentOn)}{l.loan.eventName && ` for ${l.loan.eventName}`}</small>{lines(l)}</span>
              <span className={l.overdue ? 'red' : 'mut'}>{lateness(l)}</span>
              <button aria-label={`Return from ${l.student.name}`} onClick={() => show({ type: 'return', id: l.student.id })}>Return</button>
            </div>
          ))}
          {!open.length && <p>Nobody has one now.</p>}
        </div>
        {broken.length > 0 && <div><h3 style={{ marginBottom: 8 }}>Damaged or lost</h3>
          {broken.map(({ l, r }) => (
            <div className="kid" key={r.id} style={{ flexWrap: 'wrap' }}>
              <span className="n" style={{ minWidth: 150 }}><b>{r.quantity} {r.condition}</b><small>{l.student.name}, {shortDate(r.returnedOn)}{r.note && `: ${r.note}`}</small></span>
              <button aria-label={`Put right, ${r.condition} by ${l.student.name}`} onClick={() => show({ type: 'putRight', returnId: r.id, back: { type: 'item', itemId: id } })}>Put right</button>
            </div>
          ))}
        </div>}
        {loans.length > open.length && <div><h3 style={{ marginBottom: 8 }}>History</h3>
          {loans.filter((l) => l.out === 0).map((l) => (
            <div className="kid" key={l.loan.id}><span className="n"><b>{l.student.name}, {l.loan.quantity}</b><small>Lent {shortDate(l.loan.lentOn)}{l.loan.eventName && ` for ${l.loan.eventName}`}</small>{lines(l)}</span><span className="mut">{lateness(l)}</span></div>
          ))}
        </div>}
      </div>
    </Modal>
  )
}
