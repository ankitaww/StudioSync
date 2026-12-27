import { useState } from 'react'
import { readBackup, type Backup } from '../data/backup'
import { emptyData } from '../data/empty'
import { longDate, monthTitle, plural } from '../format'
import { addMonths, firstDay, monthOf, type ISODate, type StudioData } from '../rules'

interface Props {
  today: ISODate
  /** Settings already chosen, if the app was opened before but nothing was recorded. */
  saved: StudioData | null
  onBegin: (data: StudioData) => Promise<void>
  onRestored: (date: ISODate) => void
}

/** Asked once, before there are any records. */
export function Start({ today, saved, onBegin, onRestored }: Props) {
  const thisMonth = monthOf(today)
  const choices = [thisMonth, addMonths(thisMonth, 1)]
  const chosen = saved?.settings.billingStartMonth
  const [month, setMonth] = useState(chosen && choices.includes(chosen) ? chosen : thisMonth)
  const [backup, setBackup] = useState<Backup | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const begin = async (data: StudioData) => {
    setBusy(true)
    setError('')
    try {
      await onBegin(data)
      if (data === backup?.data) onRestored(backup.exportedOn)
    } catch (e) {
      setError(`Nothing was saved. ${e instanceof Error ? e.message : ''}`)
      setBusy(false)
    }
  }
  const choose = async (file: File | undefined) => {
    setBackup(null)
    setError('')
    if (!file) return
    try {
      setBackup(readBackup(await file.text()))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This file can’t be read.')
    }
  }
  const fresh = emptyData(month)
  return (
    <>
      <header className="band"><div className="in"><div className="top"><b>Studio Sync</b></div><h1>Let’s set up</h1><p className="sub">There are no records yet.</p></div></header>
      <main className="band"><div className="in">
        <p className="red" role="alert">{error}</p>
        <section className="stk narrow">
          <fieldset><legend>Start billing from</legend>
            {choices.map((m) => (
              <label className="pick" key={m}><input type="radio" name="start" checked={month === m} onChange={() => setMonth(m)} />
                <span><b>{monthTitle(m)}</b>{m === thisMonth ? 'Everyone here now is billed for this month.' : `Add batches and students now. The first bills come on ${longDate(firstDay(m))}.`}</span></label>
            ))}
          </fieldset>
          <p className="mut">You can change this in Rules until the first payment or marked class.</p>
          <p><button className="main" disabled={busy} onClick={() => void begin(saved ? { ...saved, settings: { ...saved.settings, billingStartMonth: month } } : fresh)}>Start</button></p>
        </section>
        <section className="stk narrow"><h2 style={{ margin: 0 }}>Or restore a backup</h2>
          <label>Backup file<input type="file" accept=".json,application/json" onChange={(e) => void choose(e.target.files?.[0])} /></label>
          {backup && <>
            <div className="note"><b>Backup from {longDate(backup.exportedOn)} {backup.exportedOn.slice(0, 4)}</b>{'\n'}{plural(backup.data.students.length, 'student')} and {plural(backup.data.payments.length, 'payment')}{backup.sample && <>{'\n'}<span className="red">This holds made-up sample students, not real ones.</span></>}</div>
            <p><button className="main" disabled={busy} onClick={() => void begin(backup.data)}>Restore this backup</button></p>
          </>}
        </section>
      </div></main>
    </>
  )
}
