import { useState } from 'react'
import { Link } from 'react-router'
import { MonthNav } from '../components/MonthNav'
import { ScreenShell } from '../components/Shell'
import { batchName, longDate, monthTitle, rupees } from '../format'
import { attendanceRate, monthSummary, type AttendanceCount } from '../rules'
import { saveWorkbook } from '../spreadsheet'
import { useApp } from '../state/context'
import { summarySheets } from '../summaryFile'

const rate = (c: AttendanceCount) => {
  const r = attendanceRate(c)
  return r === null ? 'Not marked' : `${Math.round(100 * r)}%`
}

export function Summary() {
  const { book, view, setView } = useApp()
  const [error, setError] = useState('')
  const month = view.billMonth
  const s = monthSummary(book, month)
  const line = (label: string, value: string, note = '') => <div className="kid" key={label}><span className="n"><b>{label}</b>{note && <small>{note}</small>}</span><b className="big" style={{ fontSize: 24, fontWeight: 850 }}>{value}</b></div>
  const download = async () => {
    setError('')
    try {
      await saveWorkbook(`studio-sync-summary-${month}.xlsx`, summarySheets(s, book))
    } catch {
      setError('The spreadsheet couldn’t be made. Reload the page and try again.')
    }
  }
  return (
    <ScreenShell hero={<>
      <MonthNav month={month} min={book.settings.billingStartMonth} max={book.currentMonth} onChange={(m) => setView({ billMonth: m })} />
      <h1>{monthTitle(month)} summary</h1>
      <p className="sub">{s.live ? `So far, up to ${longDate(book.today)}.` : 'As it stood at the end of the month.'}</p>
    </>}>
      <div className="row" style={{ marginBottom: 24 }}><Link className="btn" to="/fees">Back to Fees</Link><button className="main" onClick={() => void download()}>Download spreadsheet</button><span className="red" role="alert">{error}</span></div>
      <div className="cols">
        <section><h2>Fees</h2>
          {line('Billed', rupees(s.billed), 'This month’s fees and extra classes')}
          {line('Fines', rupees(s.fines), 'For damaged or lost items, apart from fees')}
          {line('Carried in', rupees(s.carriedIn), 'Owed from earlier months')}
          {s.aheadBefore > 0 && line('Paid ahead earlier', `−${rupees(s.aheadBefore)}`, 'Used against this month')}
          {line('Received by UPI', rupees(s.upi))}
          {line('Received in cash', rupees(s.cash))}
          {line('Still due', rupees(s.due), s.finesDue ? `${rupees(s.finesDue)} of it is fines` : '')}
          {line('Paid ahead', rupees(s.ahead), 'Goes to the next month')}
        </section>
        <section><h2>Attendance: {rate(s.overall)}</h2>
          <p className="mut" style={{ marginBottom: 12 }}>{s.overall.marked ? `${s.overall.present} present of ${s.overall.marked} marked. ` : ''}Visits to other batches aren’t counted. Seats are for {longDate(s.seatsOn)}.</p>
          {s.batches.map((b) => (
            <div className="kid" key={b.batch.id}><span className="n"><b>{batchName(b.batch, s.seatsOn)}</b><small>{b.filled} of {b.batch.seats} seats filled</small></span><span className="tag">{rate(b)}</span></div>
          ))}
          {!s.batches.length && <p>No batches yet.</p>}
        </section>
      </div>
    </ScreenShell>
  )
}
