import { MonthNav } from '../components/MonthNav'
import { ScreenShell } from '../components/Shell'
import { TermStrip } from '../components/TermStrip'
import { batchName, plural, rupees, shortDate } from '../format'
import { firstDay } from '../rules'
import { useApp } from '../state/context'

export function Students() {
  const { book, view, setView, show } = useApp()
  const month = view.billMonth
  const live = month === book.currentMonth
  const all = book.studentsIn(month)
  const here = all.filter((s) => !book.hasLeft(s.id, month))
  const credits = all.reduce((sum, s) => sum + book.ledger(s.id, month).credits.length, 0)
  const search = view.search.trim().toLowerCase()
  const list = all.filter((s) => s.name.toLowerCase().includes(search) && (!view.batchFilter || book.currentBatch(s.id).id === view.batchFilter))
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <ScreenShell hero={<>
      <MonthNav month={month} min={book.settings.billingStartMonth} max={book.currentMonth} onChange={(m) => setView({ billMonth: m })} />
      <h1>{plural(here.length, 'student')}</h1>
      <p className="sub">{plural(credits, 'compensation class')} {live ? 'still to be used.' : 'left at the end of the month.'}</p>
    </>}>
      <div className="tools">
        <input type="search" placeholder="Search by name" aria-label="Search by name" value={view.search} onChange={(e) => setView({ search: e.target.value })} />
        <select aria-label="Batch" value={view.batchFilter} onChange={(e) => setView({ batchFilter: e.target.value })}>
          <option value="">All batches</option>
          {book.data.batches.map((b) => <option key={b.id} value={b.id}>{batchName(b, book.today)}</option>)}
        </select>
        <button className="main" onClick={() => show({ type: 'addStudent' })}>Add student</button>
        <button onClick={() => show({ type: 'import' })}>Import</button>
      </div>
      <p className="mut" style={{ fontSize: 14 }}>Each strip is one term: solid came, red missed, grey to come, dashed lost to a holiday.</p>
      <section>
        {list.length ? <div className="two">{list.map((s) => {
          const l = book.ledger(s.id, month)
          const left = book.leftOn(s.id)
          return (
            <button className="kid" key={s.id} onClick={() => show({ type: 'student', id: s.id, month })}>
              <span className="n"><b>{s.name}</b><small>{batchName(book.currentBatch(s.id), book.today)}</small>
                <small>{left && book.hasLeft(s.id, month) ? `Left ${shortDate(left)}, ` : ''}{l.entitlement ? `${l.done} of ${l.entitlement} classes` : s.joinDate > book.today ? `Joins ${shortDate(s.joinDate)}` : `Billing starts ${shortDate(firstDay(book.settings.billingStartMonth))}`}{l.credits.length ? `, ${l.credits.length} to make up` : ''}</small></span>
              <TermStrip ledger={l} />
              <span className="fee">{l.balance ? <span className="red">{rupees(l.balance)} due</span> : l.entitlement ? 'Paid' : ''}</span>
            </button>
          )
        })}</div> : <p style={{ padding: '16px 0' }}>{all.length ? 'No student matches. Try another name or batch.' : 'No students yet.'}</p>}
      </section>
    </ScreenShell>
  )
}
