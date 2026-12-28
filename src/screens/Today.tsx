import { ScreenShell } from '../components/Shell'
import { clock, dayList, longDate, plural, rupees, shortDate } from '../format'
import { absence, cancelled } from '../messages'
import {
  addDays, addVisit, DAY_LONG, DAY_SHORT, dayOfMonth, firstDay, maxOf, minOf, mondayOf, monthOf, removeVisit, saveAttendance, setCancelled, toggleAbsent, weekday, type Batch, type LoanState,
} from '../rules'
import { DEMO_TODAY } from '../state/clock'
import { useApp } from '../state/context'

function Hero() {
  const { book, view, setView } = useApp()
  const { day } = view
  const monday = mondayOf(day)
  const start = minOf(firstDay(book.settings.billingStartMonth), book.today)
  const holiday = book.holidays.get(day)
  const count = (d: string) => book.batchesOn(d).filter((b) => book.isHeld(b.id, d)).length
  const go = (d: string) => setView({ day: d, openBatch: book.batchesOn(d)[0]?.id ?? null })
  return (
    <>
      <div className="row">
        <h1 className="sp">{DAY_LONG[weekday(day)]} {longDate(day)}</h1>
        <button className="ghost" aria-label="Previous week" disabled={monday <= start} onClick={() => go(maxOf(addDays(day, -7), start))}>←</button>
        <button className="ghost" aria-label="Next week" onClick={() => go(addDays(day, 7))}>→</button>
      </div>
      <p className="sub">{holiday ? `${holiday}, no classes` : count(day) ? `${plural(count(day), 'class')} on this day` : 'No classes on this day'}</p>
      <div className="week">
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDays(monday, i)
          return (
            <button key={d} className={d === day ? 'on' : ''} aria-current={d === day ? 'date' : undefined} disabled={d < start} onClick={() => go(d)}>
              {DAY_SHORT[weekday(d)]}<b>{dayOfMonth(d)}</b><small>{d === book.today ? 'Today' : book.holidays.has(d) ? 'Off' : d >= start && count(d) ? count(d) : ''}</small>
            </button>
          )
        })}
      </div>
    </>
  )
}

function ClassCard({ batch: b }: { batch: Batch }) {
  const { book, view, setView, act, show } = useApp()
  const { day } = view
  const { marked } = book.session(b.id, day)
  const roster = book.roster(b.id, day)
  const visitors = book.visitorsAt(b.id, day)
  const absent = roster.filter((s) => book.isAbsent(b.id, day, s.id))
  // Joined the batch, or were given an earlier joining date, after this class was saved.
  const unknown = marked ? roster.filter((s) => book.recordOf(b.id, day, s.id) === null) : []
  const off = !book.isHeld(b.id, day)
  const future = day > book.today
  const early = day < firstDay(book.settings.billingStartMonth)
  const open = view.openBatch === b.id
  const batchDays = dayList(b, day)
  const creditsBy = (id: string) => book.ledger(id).credits.filter((c) => c.from <= day).length
  const late = new Set(book.lending().open.filter((l) => l.overdue).map((l) => l.student.id))
  const others = book.data.students
    .filter((s) => book.attends(s, day) && !roster.includes(s) && !visitors.includes(s))
    .sort((x, y) => creditsBy(y.id) - creditsBy(x.id) || x.name.localeCompare(y.name))

  return (
    <div className="card">
      <div className="row">
        <div className="sp"><div className="big time">{clock(b.time)}</div>{b.level}, {plural(roster.length, 'student')}{visitors.length ? ` and ${plural(visitors.length, 'visitor')}` : ''}</div>
        {off ? <><span className="red">Cancelled</span><button onClick={() => act('Class restored', (d) => setCancelled(d, b.id, day, false))}>Restore</button></> : <>
          <span className="tag">{marked ? `${roster.length - absent.length - unknown.length + visitors.length} present` : early ? 'Before billing' : future ? 'Upcoming' : 'Not marked'}</span>
          <button aria-expanded={open} aria-label={`${open ? 'Close' : future || early ? 'View' : marked ? 'Edit' : 'Mark'} ${clock(b.time)} class`} onClick={() => setView({ openBatch: open ? null : b.id })}>{open ? 'Close' : future || early ? 'View' : marked ? 'Edit' : 'Mark'}</button>
        </>}
      </div>
      {open && !off && (
        <div className="mt">
          {early && <p className="mut" style={{ marginBottom: 8 }}>Billing starts on {longDate(firstDay(book.settings.billingStartMonth))}. Classes can be marked from then.</p>}
          {!future && !early && <p className="mut" style={{ marginBottom: 8 }}>Everyone starts as present. Tap whoever is missing.</p>}
          {roster.map((s) => {
            const away = absent.includes(s)
            const l = book.ledger(s.id, monthOf(day))
            const at = l.slots.findIndex((x) => x.date === day)
            const due = book.ledger(s.id).balance
            return (
              <div className="row flat" key={s.id}>
                <button className="kid" aria-pressed={away} disabled={future || early} onClick={() => act('', (d) => toggleAbsent(d, b.id, day, s.id))}>
                  <span className="n"><b>{s.name}</b><small>{early ? batchDays : at >= l.entitlement ? `Free class, ${l.entitlement} already done` : `Class ${at + 1} of ${l.entitlement}`}{due ? `, ${rupees(due)} due` : ''}</small>{late.has(s.id) && <small className="red">Has items overdue</small>}</span>
                  <span className="tag">{future || early ? 'Expected' : away ? 'Absent' : unknown.includes(s) ? 'Not marked' : 'Present'}</span>
                </button>
                {away && marked && <button aria-label={`Message about ${s.name}`} onClick={() => show({ type: 'message', title: 'Absence message', text: absence(s, day, book.ledger(s.id).credits.length > 0), to: [s.id] })}>Message</button>}
              </div>
            )
          })}
          {visitors.map((s) => {
            const visit = book.allVisits(s.id).find((v) => v.batch.id === b.id && v.date === day)
            const charge = book.termFor(s, monthOf(day)).extraClassCharge
            return (
              <div className="kid" key={s.id}>
                <span className="n"><b>{s.name}</b><small>Visiting from {dayList(book.currentBatch(s.id), day)}</small></span>
                <span className="tag">{visit?.creditKey ? 'Compensation' : `Extra, ${charge ? rupees(charge) : 'free'}`}</span>
                <button aria-label={`Remove ${s.name}`} onClick={() => act(`${s.name} removed`, (d) => removeVisit(d, b.id, day, s.id))}>✕</button>
              </div>
            )
          })}
          {!early && <><div style={{ borderTop: '1px solid var(--line)', padding: '14px 0' }}>
            <label>Add a student from another batch
              <select value="" onChange={(e) => {
                const id = e.target.value
                if (id) act(`${book.student(id).name} added`, (d) => addVisit(d, b.id, day, id))
              }}>
                <option value="">Choose a student</option>
                {others.map((s) => <option key={s.id} value={s.id}>{s.name} ({creditsBy(s.id) ? `${creditsBy(s.id)} to make up` : 'extra class'})</option>)}
              </select>
            </label>
          </div>
          <div className="row">
            {!future && <button className="main" disabled={marked} onClick={() => act(absent.length ? `Saved. ${absent.length} absent` : 'Saved. Everyone was present', (d, today) => saveAttendance(d, today, b.id, day))}>{marked ? 'Attendance saved' : 'Save attendance'}</button>}
            {!marked && <button onClick={() => {
              if (act('Class cancelled', (d) => setCancelled(d, b.id, day, true))) show({ type: 'message', title: 'Tell the batch', text: cancelled(b, day, book.settings.classCount), to: [...roster, ...visitors].map((s) => s.id) })
            }}>Cancel this class</button>}
          </div></>}
        </div>
      )}
    </div>
  )
}

export function Today() {
  const { book, view, setView, act, show } = useApp()
  const { day } = view
  const holiday = book.holidays.get(day)
  const batches = book.batchesOn(day)
  const unmarked = book.unmarkedClasses()
  const missing = book.data.students.filter((s) => !book.hasLeft(s.id)).map((s) => ({ s, l: book.ledger(s.id) }))
    .filter((x) => x.l.missedInARow > 1).sort((a, b) => b.l.balance - a.l.balance)
  const lending = book.lending()
  const holders = lending.holders.map((h) => ({ ...h, overdue: h.loans.filter((l) => l.overdue) })).filter((h) => h.overdue.length || lending.dueSoon(h.loans[0]!))
  const names = (list: LoanState[]) => list.map((l) => l.item.name).join(', ')
  const pieces = (list: LoanState[]) => list.reduce((sum, l) => sum + l.out, 0)
  return (
    <ScreenShell hero={<Hero />}>
      <div className="cols">
        <section><h2>Classes</h2>
          {holiday ? <p>{holiday}. Students in these batches get the lost class back as a compensation class.</p>
            : batches.length ? batches.map((b) => <ClassCard key={b.id} batch={b} />)
            : book.data.batches.length ? <p>Pick another day above, or use this free day for a rehearsal.</p>
            : <><p style={{ marginBottom: 14 }}>Start by adding a batch. Its classes will show up here.</p><button className="main" onClick={() => show({ type: 'addBatch' })}>Add batch</button></>}
          {DEMO_TODAY && day > book.today && <p className="mt"><button onClick={() => act(`Today is now ${shortDate(day)}`, (d) => d, day)}>Make this “today” in the demo</button></p>}
        </section>
        <section><h2>Needs a look</h2>
          {unmarked.map(({ batch, date }) => (
            <button className="kid" key={batch.id + date} onClick={() => { setView({ day: date, openBatch: batch.id }); scrollTo(0, 0) }}>
              <span className="n"><b>{shortDate(date)}, {clock(batch.time)}</b><small>Attendance not marked</small></span><span className="tag">Mark</span>
            </button>
          ))}
          {missing.map(({ s, l }) => (
            <button className="kid" key={s.id} onClick={() => show({ type: 'student', id: s.id, month: book.currentMonth })}>
              <span className="n"><b>{s.name}</b><small>Missed the last {l.missedInARow} classes{l.balance ? ` and has ${rupees(l.balance)} due` : ''}</small></span><span className="tag">Open</span>
            </button>
          ))}
          {holders.map(({ student, loans, overdue }) => (
            <button className="kid" key={`items-${student.id}`} onClick={() => show({ type: 'return', id: student.id })}>
              <span className="n"><b>{student.name}</b><small>{overdue.length ? `${plural(pieces(overdue), 'piece')} overdue: ${names(overdue)}` : `Due ${loans[0]!.loan.dueOn === book.today ? 'today' : 'tomorrow'}: ${names(loans.filter((l) => l.loan.dueOn === loans[0]!.loan.dueOn))}`}</small></span>
              <span className="tag">{overdue.length ? plural(Math.max(...overdue.map((l) => l.daysLate)), 'day') + ' late' : 'Items'}</span>
            </button>
          ))}
          {!unmarked.length && !missing.length && !holders.length && <p>Nothing right now. Students who miss two classes in a row, and items that are due, show up here.</p>}
        </section>
      </div>
    </ScreenShell>
  )
}
