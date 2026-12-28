import { Modal } from '../components/Modal'
import { lateness } from '../components/StudentItems'
import { markLeft } from '../rules'
import { useApp } from '../state/context'

/** Asked when a student who still has items is leaving. */
export function LeavingDialog({ id }: { id: string }) {
  const { book, act, show } = useApp()
  const s = book.student(id)
  const loans = book.lending().openFor(id)
  const back = () => show({ type: 'student', id, month: book.currentMonth })
  return (
    <Modal title={`${s.name} still has items`} onClose={back}>
      <div className="stk">
        <div>{loans.map((l) => <div className="kid" key={l.loan.id}><span className="n"><b>{l.out} × {l.item.name}</b></span><span className={l.overdue ? 'red' : 'mut'}>{lateness(l)}</span></div>)}</div>
        <p>If you mark them as left, these stay on the Items screen until they come back.</p>
        <div className="row"><button className="main" onClick={() => { if (act(`${s.name} has left. Today was the last day`, (d, today) => markLeft(d, today, id))) back() }}>Mark as left</button>
          <button onClick={() => show({ type: 'return', id })}>Record a return</button></div>
      </div>
    </Modal>
  )
}
