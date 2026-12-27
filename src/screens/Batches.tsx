import { MonthNav } from '../components/MonthNav'
import { ScreenShell } from '../components/Shell'
import { batchName, clock, listDays, plural, shortDate } from '../format'
import { DAY_SHORT, daysOn, lastDay, maxOf, monthName, monthOf, nextSchedule, removeHoliday, WEEK } from '../rules'
import { useApp } from '../state/context'

export function Batches() {
  const { book, view, setView, act, show } = useApp()
  const month = maxOf(view.planMonth, book.settings.billingStartMonth)
  const { batches, holidays } = book.data
  const on = month === book.currentMonth ? book.today : lastDay(month)
  const full = batches.filter(book.isFull).length
  const count = book.settings.classCount
  const off = holidays.filter((h) => monthOf(h.date) === month).sort((a, b) => (a.date < b.date ? -1 : 1))
  return (
    <ScreenShell hero={<>
      <MonthNav month={month} min={book.settings.billingStartMonth} onChange={(m) => setView({ planMonth: m })} />
      <h1>{plural(batches.length, 'batch')} a week</h1>
      <p className="sub">{plural(book.openSeats(), 'open seat')}. {full ? `${plural(full, 'batch')} full.` : 'No batch is full.'}</p>
    </>}>
      <section>
        <div className="row" style={{ marginBottom: 12 }}><h2 className="sp" style={{ margin: 0 }}>Weekly batches</h2><button className="main" onClick={() => show({ type: 'addBatch' })}>Add batch</button></div>
        <div className="two">
          {batches.map((b) => {
            const n = book.size(b.id)
            const days = daysOn(b, on)
            const next = nextSchedule(b, on)
            const held = book.heldDates(b, month).length
            return (
              <div className="card" key={b.id}>
                <div className="row"><div className="sp"><div className="big time">{clock(b.time)}</div>{b.level}</div>
                  <div className="days" role="img" aria-label={listDays(days)}>{WEEK.map((d) => <span key={d} className={days.includes(d) ? 'y' : ''}>{DAY_SHORT[d][0]}</span>)}</div></div>
                <div className="seat"><i className={n >= b.seats ? 'full' : ''} style={{ width: `${Math.min(100, (100 * n) / b.seats)}%` }} /></div>
                <p style={{ marginTop: 6 }}>{n >= b.seats ? `Full, ${n} of ${b.seats} seats` : `${n} of ${b.seats} seats taken`}. <span className="mut">{plural(held, 'class')} {month === book.currentMonth ? 'this' : 'in'} {monthName(month)}{held < count ? `, ${count - held} owed as compensation` : held > count ? `, the last ${held - count} free` : ''}.</span></p>
                {next && <p className="mut">{listDays(next.days)} from {shortDate(next.from)}.</p>}
                <p style={{ marginTop: 8 }}><button aria-label={`Edit ${batchName(b, on)}`} onClick={() => show({ type: 'editBatch', batchId: b.id })}>Edit</button></p>
              </div>
            )
          })}
        </div>
        {!batches.length && <p>No batches yet.</p>}
      </section>
      <section><h2>Holidays</h2>
        {off.map((h) => (
          <div className="kid" key={h.date}><span className="n"><b>{h.name}</b><small>{shortDate(h.date)}, affects {plural(book.batchesOn(h.date).length, 'batch')}</small></span>
            <button aria-label={`Remove ${h.name}`} onClick={() => act('Holiday removed', (d) => removeHoliday(d, h.date))}>Remove</button></div>
        ))}
        {!off.length && <p>No holidays in {monthName(month)}.</p>}
        <p style={{ marginTop: 12 }}><button onClick={() => show({ type: 'addHoliday' })}>Add holiday</button></p>
      </section>
    </ScreenShell>
  )
}
