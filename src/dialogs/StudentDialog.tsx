import { Modal } from '../components/Modal'
import { StudentItems } from '../components/StudentItems'
import { batchName, clock, newId, plural, rupees, shortDate } from '../format'
import { feeReminder } from '../messages'
import { addDays, addVisit, DAY_SHORT, dayOfMonth, firstDay, markLeft, monthName, monthOf, switchBatch, weekday, type GapReason, type Month, type SlotStatus } from '../rules'
import { useApp } from '../state/context'

const STATUS: Record<SlotStatus, string> = { present: 'Came', absent: 'Missed', next: 'To come', unmarked: 'Not marked' }
const GAP: Record<GapReason, string> = { holiday: 'Lost to a holiday', cancelled: 'Class cancelled', joined: 'Before joining', timetable: 'Timetable changed' }

export function StudentDialog({ id, month }: { id: string; month: Month }) {
  const { book, act, show, unconfirmed } = useApp()
  const s = book.student(id)
  const own = book.currentBatch(id)
  const l = book.ledger(id, month)
  const live = month === book.currentMonth
  const left = book.leftOn(id)
  const active = live && left === null
  const options = active && l.credits.length ? book.makeUpOptions(id, Array.from({ length: 10 }, (_, i) => addDays(book.today, i))).slice(0, 4) : []
  const payments = book.paymentsOf(id)
  const phone = s.phone || 'no number'

  return (
    <Modal title={s.name} onClose={() => show(null)}>
      <div className="stk">
        <p>{batchName(own, book.today)}. Parent: {phone}.{s.joinDate > firstDay(month) && ` ${s.joinDate > book.today ? 'Joins' : 'Joined'} ${shortDate(s.joinDate)}.`}{left && ` Left ${shortDate(left)}.`}</p>
        <p><button onClick={() => show({ type: 'editStudent', id })}>Edit details</button></p>
        {l.entitlement > 0 && <div className="term">{Array.from({ length: l.entitlement }, (_, i) => {
          const slot = l.slots[i]
          if (slot) return <div key={i} className={slot.status}><b>{dayOfMonth(slot.date)}</b>{DAY_SHORT[weekday(slot.date)]}<br />{STATUS[slot.status]}</div>
          const gap = l.gaps[i - (l.entitlement - l.gaps.length)]
          return gap ? <div key={i} className="owed"><b>+1</b>{GAP[gap]}</div> : <div key={i} className="owed"><b>–</b>After leaving</div>
        })}</div>}
        <p>{l.entitlement > 0 && <b>{l.done} of {l.entitlement} classes done. </b>} {l.credits.length ? `${plural(l.credits.length, 'compensation class')} to use.` : 'Nothing to make up.'}{book.notStarted && ` Billing starts ${shortDate(firstDay(book.settings.billingStartMonth))}.`}</p>
        {l.visits.map((v) => <p key={v.sessionId}>{v.creditKey ? 'Compensation' : 'Extra class'}: {shortDate(v.date)}, {clock(v.batch.time)}{v.marked ? '' : ' (booked)'}</p>)}
        {options.length > 0 ? (
          <div><h3 style={{ marginBottom: 8 }}>Make up a class</h3>
            {options.map(({ batch, date }) => (
              <div className="kid" key={batch.id + date}>
                <span className="n"><b>{shortDate(date)}, {clock(batch.time)}</b><small>{plural(book.freeSeatsAt(batch, date), 'seat')} free</small></span>
                <button aria-label={`Book ${shortDate(date)}, ${clock(batch.time)}`} onClick={() => act(`Booked for ${shortDate(date)}, ${clock(batch.time)}`, (d) => addVisit(d, batch.id, date, id))}>Book</button>
              </div>
            ))}
          </div>
        ) : active && l.credits.length > 0 && <p className="mut">No other {own.level} batch has a free seat in the next 10 days.</p>}
        <div><h3 style={{ marginBottom: 8 }}>{monthName(month)} {l.fines > 0 ? 'fee and fines' : 'fee'}</h3>
          <div className="row">
            <span className="sp" style={{ minWidth: 190 }}>{rupees(l.total - l.balance)} of {rupees(l.total)} paid
              {l.opening !== 0 && <small className="mut" style={{ display: 'block' }}>{l.opening > 0 ? `Includes ${rupees(l.opening)} from ${book.notStarted ? 'before' : 'earlier months'}` : `${rupees(-l.opening)} was already paid ahead`}</small>}
              {l.fines > 0 && <small className="mut" style={{ display: 'block' }}>Includes {rupees(l.fines)} in fines, apart from the {rupees(l.charge)} fee</small>}
              {l.finesDue > 0 && <small className="mut" style={{ display: 'block' }}>{rupees(l.finesDue)} of what’s due is fines</small>}
              {l.ahead > 0 && <small className="mut" style={{ display: 'block' }}>{rupees(l.ahead)} paid ahead for next month</small>}
            </span>
            {l.balance === 0 ? <span className="tag">{l.total || l.entitlement ? 'Paid' : 'Nothing due'}</span> : live ? <>
              <button onClick={() => show({ type: 'message', title: 'Fee reminder', text: feeReminder(s, l), to: [id] })}>Remind</button>
              <button className="main" onClick={() => show({ type: 'pay', id })}>Record {rupees(l.balance)}</button>
            </> : <span className="red">{rupees(l.balance)} due</span>}
          </div>
        </div>
        {payments.length > 0 && <div><h3 style={{ marginBottom: 8 }}>Payments</h3>
          {payments.map((p) => (
            <div className="kid" key={p.id} style={{ flexWrap: 'wrap' }}>
              <span className="n" style={{ minWidth: 150 }}><b className={p.voidedOn ? 'void' : ''}>{rupees(p.amount)}, {p.mode}</b><small>{shortDate(p.paidOn)} {p.paidOn.slice(0, 4)}, {unconfirmed.has(p.id) ? 'saving…' : `receipt ${p.receiptNo}`}</small>
                {p.voidedOn && <small>Voided {shortDate(p.voidedOn)}: {p.voidReason}</small>}</span>
              {!p.voidedOn && !unconfirmed.has(p.id) && <span className="row flat">
                <button aria-label={`Receipt ${p.receiptNo}`} onClick={() => show({ type: 'receipt', paymentId: p.id })}>Receipt</button>
                <button aria-label={`Correct receipt ${p.receiptNo}`} onClick={() => show({ type: 'correct', paymentId: p.id })}>Correct</button>
              </span>}
            </div>
          ))}
        </div>}
        <StudentItems id={id} month={month} canLend={left === null} />
        {active && <label>{s.joinDate > book.today ? 'Batch' : 'Batch, from the next day'}
          <select value={own.id} onChange={(e) => {
            const to = e.target.value
            const from = s.joinDate > book.today ? s.joinDate : addDays(book.today, 1)
            const enrolmentId = newId()
            act(`Moves to ${batchName(book.batch(to), book.today)} from ${shortDate(from)}`, (d, today) => switchBatch(d, today, id, to, enrolmentId))
          }}>
            {book.data.batches.map((b) => {
              const full = b.id !== own.id && book.isFull(b)
              return <option key={b.id} value={b.id} disabled={full}>{batchName(b, book.today)}{full ? ' (full)' : ''}</option>
            })}
          </select>
        </label>}
        {active && (s.joinDate > book.today
          ? <p><button onClick={() => { if (act(`${s.name} removed`, (d, today) => markLeft(d, today, id))) show(null) }}>Remove student</button></p>
          : <div><button onClick={() => (book.lending().openFor(id).length ? show({ type: 'left', id }) : act(`${s.name} has left. Today was the last day`, (d, today) => markLeft(d, today, id)))}>Student has left</button>
            <p className="mut" style={{ marginTop: 8, fontSize: 14 }}>Today becomes the last day. Billing stops from next month and any balance stays due.</p></div>)}
        {live && left !== null && monthOf(left) === month && <p><button onClick={() => act(`${s.name} is back in the batch`, (d) => ({
          ...d, enrolments: d.enrolments.map((e) => (e.studentId === id && e.endDate === left ? { ...e, endDate: null } : e)),
        }))}>Bring back</button></p>}
      </div>
    </Modal>
  )
}
