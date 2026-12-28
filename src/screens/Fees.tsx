import { Link } from 'react-router'
import { MonthNav } from '../components/MonthNav'
import { ScreenShell } from '../components/Shell'
import { batchName, longDate, plural, rupees, shortDate } from '../format'
import { feeReminder } from '../messages'
import { byPaidOn, counts, DAY_LONG, firstDay, monthName, monthOf, weekday, type Ledger } from '../rules'
import { useApp } from '../state/context'

const FILTERS = [['due', 'Due'], ['paid', 'Paid'], ['all', 'All']] as const

export function Fees() {
  const { book, view, setView, show } = useApp()
  const month = view.billMonth
  const live = month === book.currentMonth
  const name = monthName(month)
  const t = book.feeTotals(month)
  const next = book.nextBill()
  const fines = book.billedIn(month).reduce((sum, s) => sum + book.ledger(s.id, month).finesDue, 0)
  const list = book.billedIn(month).map((s) => ({ s, l: book.ledger(s.id, month) }))
    .filter(({ l }) => view.feeFilter === 'all' || (view.feeFilter === 'due') === l.balance > 0)
    .sort((a, b) => b.l.balance - a.l.balance || a.s.name.localeCompare(b.s.name))
  const status = (id: string, l: Ledger) => {
    if (l.balance) return l.received ? `${rupees(l.received)} paid so far` : live ? 'Nothing paid yet' : 'Nothing paid'
    const last = book.data.payments.filter((p) => p.studentId === id && counts(p) && monthOf(p.paidOn) <= month).sort(byPaidOn).at(-1)
    return last ? `Paid ${shortDate(last.paidOn)}, ${last.mode}` : 'Nothing to pay'
  }
  return (
    <ScreenShell hero={<>
      <MonthNav month={month} min={book.settings.billingStartMonth} max={book.currentMonth} onChange={(m) => setView({ billMonth: m })} />
      <h1>{t.due ? `${rupees(t.due)} ${live ? 'still to collect' : `unpaid at the end of ${name}`}` : t.total ? `${name} is fully collected` : 'Nothing to collect yet'}</h1>
      <p className="sub">{rupees(t.total - t.due)} of {rupees(t.total)} in for {name}: {rupees(t.upi)} by UPI, {rupees(t.cash)} in cash.{t.ahead > 0 && ` That includes ${rupees(t.ahead)} paid ahead.`}{fines > 0 && ` ${rupees(fines)} of what’s left is fines.`}</p>
      <div className="bar"><i style={{ width: `${t.total ? (100 * (t.total - t.due)) / t.total : 0}%` }} /></div>
    </>}>
      <div className="row" style={{ marginBottom: 14 }}>
        {FILTERS.map(([key, label]) => <button key={key} className={view.feeFilter === key ? 'main' : ''} aria-pressed={view.feeFilter === key} onClick={() => setView({ feeFilter: key })}>{label}</button>)}
        <span className="sp" /><Link className="btn" to="/summary">Summary</Link>
      </div>
      <section>
        {list.map(({ s, l }) => (
          <div className="kid" key={s.id} style={{ flexWrap: 'wrap' }}>
            <span className="n" style={{ minWidth: 150 }}><b>{s.name}</b><small>{batchName(book.currentBatch(s.id), book.today)}</small></span>
            <span style={{ textAlign: 'right' }}><b className="big" style={{ fontSize: 24, fontWeight: 850 }}>{rupees(l.balance || l.received || l.total)}</b>
              <small>{status(s.id, l)}</small>{l.finesDue > 0 && <small>{rupees(l.finesDue)} of it is a fine</small>}{l.balance > 0 && l.opening > 0 && <small>{rupees(l.opening)} from earlier</small>}</span>
            {l.balance > 0 && live && <span className="row flat">
              <button aria-label={`Remind ${s.name}`} onClick={() => show({ type: 'message', title: 'Fee reminder', text: feeReminder(s, l), to: [s.id] })}>Remind</button>
              <button className="main" aria-label={`Record payment from ${s.name}`} onClick={() => show({ type: 'pay', id: s.id })}>Record</button>
            </span>}
          </div>
        ))}
        {!list.length && <p>{!t.total ? (book.notStarted ? `Nothing is due. Billing starts on ${longDate(firstDay(book.settings.billingStartMonth))}.` : 'No fees yet. They show up once students are added.') : view.feeFilter === 'due' ? `No one here. Every ${name} fee is in.` : 'No one here yet.'}</p>}
      </section>
      {live && <section><h2>Next billing day: {DAY_LONG[weekday(next.date)]} {longDate(next.date)}</h2>
        <p>{plural(next.count, 'student')} at {rupees(book.settings.termFee)} each comes to {rupees(next.amount)}. {name} balances carry over.</p></section>}
    </ScreenShell>
  )
}
