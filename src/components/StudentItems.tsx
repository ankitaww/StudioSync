import { plural, rupees, shortDate } from '../format'
import { itemReminder } from '../messages'
import { isActiveFine, isUnusable, type LoanReturn, type LoanState, type Month } from '../rules'
import { useApp, type Dialog } from '../state/context'

export const WHAT = { good: 'in good condition', damaged: 'damaged', lost: 'lost' } as const
/** How one lot of returned pieces ended up. */
export const outcome = (r: LoanReturn) =>
  `${r.quantity} ${WHAT[r.condition]} ${shortDate(r.returnedOn)}${r.note ? `: ${r.note}` : ''}${r.resolvedOn ? `. ${r.writtenOff ? 'Written off' : r.condition === 'lost' ? 'Found' : 'Fixed'} ${shortDate(r.resolvedOn)}` : ''}`
export const lateness = (l: LoanState) => (l.daysLate ? `${plural(l.daysLate, 'day')} late` : l.closedOn ? 'on time' : `due ${shortDate(l.loan.dueOn)}`)

/** What a student has, had, and has been fined for. */
export function StudentItems({ id, month, canLend }: { id: string; month: Month; canLend: boolean }) {
  const { book, show } = useApp()
  const lending = book.lending()
  const open = lending.openFor(id)
  const past = lending.pastFor(id)
  const fines = lending.finesOf(id)
  const late = lending.cameBackLate(id)
  const back: Dialog = { type: 'student', id, month }
  const s = book.student(id)
  const row = (l: LoanState) => (
    <div className="kid" key={l.loan.id} style={{ flexWrap: 'wrap' }}>
      <span className="n" style={{ minWidth: 170 }}><b>{l.out || l.loan.quantity} × {l.item.name}</b>
        <small>Lent {shortDate(l.loan.lentOn)}{l.loan.eventName && ` for ${l.loan.eventName}`}{l.out > 0 && l.out < l.loan.quantity ? `, ${l.loan.quantity - l.out} of ${l.loan.quantity} back` : ''}</small>
        {l.returns.map((r) => <small key={r.id}>{outcome(r)}</small>)}</span>
      <span className={l.overdue ? 'red' : 'mut'}>{lateness(l)}</span>
      {l.returns.filter((r) => isUnusable(r) || (r.condition !== 'good' && !lending.fineFor(r.id))).map((r) => (
        <span className="row flat" key={r.id}>
          {isUnusable(r) && <button aria-label={`Put right ${l.item.name}`} onClick={() => show({ type: 'putRight', returnId: r.id, back })}>Put right</button>}
          {!lending.fineFor(r.id) && <button aria-label={`Add a fine for ${l.item.name}`} onClick={() => show({ type: 'fine', returnId: r.id, back })}>Add fine</button>}
        </span>
      ))}
    </div>
  )
  return (
    <div><h3 style={{ marginBottom: 8 }}>Items</h3>
      {open.length ? open.map(row) : <p>Nothing out now.</p>}
      <div className="row mt">
        {canLend && <button onClick={() => show({ type: 'lend', students: [id] })}>Lend</button>}
        {open.length > 0 && <><button className="main" onClick={() => show({ type: 'return', id })}>Return</button>
          <button aria-label={`Remind about items, ${s.name}`} onClick={() => show({ type: 'message', title: 'Item reminder', text: itemReminder(s, open, book.today), to: [id] })}>Remind</button></>}
      </div>
      {past.length > 0 && <details className="mt"><summary>{plural(past.length, 'past loan')}, {late ? `${late} came back late` : 'none late'}</summary>{past.map(row)}</details>}
      {fines.length > 0 && <div className="mt"><h3 style={{ marginBottom: 8 }}>Fines</h3>
        {fines.map(({ fine, back: r, item }) => (
          <div className="kid" key={fine.id} style={{ flexWrap: 'wrap' }}>
            <span className="n" style={{ minWidth: 150 }}><b className={isActiveFine(fine) ? '' : 'void'}>{rupees(fine.amount)}</b><small>{shortDate(fine.chargedOn)}, {item.name} {WHAT[r.condition]}</small>
              {fine.cancelledOn && <small>Cancelled {shortDate(fine.cancelledOn)}: {fine.cancelReason}</small>}</span>
            {isActiveFine(fine) && <button aria-label={`Cancel the ${rupees(fine.amount)} fine`} onClick={() => show({ type: 'cancelFine', fineId: fine.id, back })}>Cancel fine</button>}
          </div>
        ))}</div>}
    </div>
  )
}
