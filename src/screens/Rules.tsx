import { useState } from 'react'
import { ScreenShell } from '../components/Shell'
import { monthTitle, rupees, shortDate } from '../format'
import { addMonths, billingStartProblem, changeBillingStart, changeRules, maxOf, setInstituteName, type JoinRule } from '../rules'
import { useApp } from '../state/context'

/** Saves when the field is left or Enter is pressed. A blank or part-rupee entry goes back to what it was. */
function RupeeField({ label, value, onSave }: { label: string; value: number; onSave: (n: number) => boolean }) {
  const [text, setText] = useState(String(value))
  const save = () => {
    const n = Number(text)
    if (text.trim() === '' || !Number.isSafeInteger(n) || n < 0) setText(String(value))
    else if (n !== value && !onSave(n)) setText(String(value))
  }
  return <label>{label}<input type="number" min="0" step="1" inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save() }} /></label>
}

function NameField({ value, onSave }: { value: string; onSave: (name: string) => boolean }) {
  const [text, setText] = useState(value)
  const save = () => { if (text.trim() !== value && !onSave(text)) setText(value) }
  return <label>Institute name, shown on receipts<input maxLength={60} value={text} onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save() }} /></label>
}

export function Rules() {
  const { book, act, show, lastBackup, downloadBackup, keptOnline, logOut, store } = useApp()
  const [leaving, setLeaving] = useState('')
  const leave = async () => {
    // Let the last change finish saving first.
    await store.saved()
    setLeaving((await logOut?.()) ?? '')
  }
  const r = book.settings
  const n = r.classCount
  const left = Math.min(6, n)
  const joins: [JoinRule, number, string][] = [
    ['part', Math.round((r.termFee * left) / n), `Only for the ${left} classes left, then the full fee from the 1st.`],
    ['full', r.termFee, `The full fee. The ${n - left} classes they can't get this month become compensation classes.`],
  ]
  const locked = billingStartProblem(book.data)
  const starts = [...new Set([r.billingStartMonth, book.currentMonth, addMonths(book.currentMonth, 1)])].sort()
  const facts = [
    ['A student misses a class', `It still counts towards the ${n} and gives one compensation class. No refund.`],
    ['The institute cancels, or there’s a holiday', `If the batch falls short of ${n}, the gap becomes compensation classes.`],
    [`A month has more than ${n} classes`, `Classes after the ${n}th are free. Missing one gives nothing back.`],
    ['A student visits another batch', 'It uses a compensation class if they have one. If not, it is logged as an extra.'],
    ['A student switches batch', 'Their count, compensation and fees move with them.'],
    ['A new month starts', 'Unpaid balances and unused compensation classes carry over.'],
  ]
  return (
    <ScreenShell hero={<><h1>{rupees(r.termFee)} for {n} classes</h1><p className="sub">Change a rule and every bill from {monthTitle(maxOf(book.currentMonth, r.billingStartMonth))} on updates. Earlier bills stay as they were.</p></>}>
      <div className="cols">
        <section className="stk"><h2 style={{ margin: 0 }}>Fees</h2>
          <RupeeField key={`fee${r.termFee}`} label="Term fee (₹)" value={r.termFee} onSave={(v) => act('Rule updated', (d, today) => changeRules(d, today, { termFee: v }))} />
          <RupeeField key={`extra${r.extraClassCharge}`} label="Charge per extra class (₹)" value={r.extraClassCharge} onSave={(v) => act('Rule updated', (d, today) => changeRules(d, today, { extraClassCharge: v }))} />
          <label>Billing starts from
            <select value={r.billingStartMonth} disabled={locked !== null} onChange={(e) => { const month = e.target.value; act(`Billing starts from ${monthTitle(month)}`, (d, today) => changeBillingStart(d, today, month)) }}>
              {starts.map((m) => <option key={m} value={m}>{monthTitle(m)}</option>)}
            </select>
            <small className="mut">{locked ?? 'You can change this until the first payment or marked class.'}</small>
          </label>
          <fieldset><legend>Someone joins mid-month with {left} classes left. They pay:</legend>
            {joins.map(([key, amount, text]) => (
              <label className="pick" key={key}>
                <input type="radio" name="join" checked={r.joinRule === key} onChange={() => act('Rule updated', (d, today) => changeRules(d, today, { joinRule: key }))} />
                <span><b>{rupees(amount)}</b>{text}</span>
              </label>
            ))}
          </fieldset>
        </section>
        <section><h2>How the count works</h2>
          {facts.map(([title, text]) => <div className="kid" key={title}><span className="n"><b>{title}</b><small style={{ fontSize: 15 }}>{text}</small></span></div>)}
        </section>
      </div>
      <section className="stk narrow"><h2 style={{ margin: 0 }}>Receipts</h2>
        <NameField key={r.instituteName} value={r.instituteName} onSave={(name) => act('Institute name saved', (d) => setInstituteName(d, name))} />
      </section>
      <section><h2>Records</h2>
        <p>{lastBackup ? `Last backup downloaded ${shortDate(lastBackup)} ${lastBackup.slice(0, 4)}.` : keptOnline ? 'No backup has been downloaded in this browser yet.' : 'No backup has been made in this browser yet.'} {keptOnline ? 'Records are saved online. A backup is still worth keeping, in case something is changed or deleted by mistake.' : 'Records are only in this browser, so download one often.'}</p>
        <p className="mut" style={{ margin: '6px 0 14px' }}>The file holds children’s names, phone numbers and fees. Keep it private.</p>
        <div className="row"><button className="main" onClick={downloadBackup}>Download backup</button><button onClick={() => show({ type: 'restore' })}>Restore a backup</button></div>
      </section>
      {logOut && <section><h2>Account</h2>
        <p style={{ marginBottom: 14 }}>You stay logged in on this device until you log out. Log out on a phone or computer you share.</p>
        <p className="red" role="alert">{leaving}</p>
        <p><button onClick={() => void leave()}>Log out</button></p>
      </section>}
    </ScreenShell>
  )
}
