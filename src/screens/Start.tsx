import { useState } from 'react'
import { Plain } from '../components/Plain'
import { readBackup, type Backup } from '../data/backup'
import { emptyData } from '../data/empty'

import { longDate, monthTitle, plural } from '../format'
import { addMonths, firstDay, monthOf, type ISODate, type StudioData } from '../rules'

interface Props {
  today: ISODate
  /** Settings already chosen, if the app was opened before but nothing was recorded. */
  saved: StudioData | null
  onBegin: (data: StudioData) => Promise<void>
  onRestore: (backup: Backup) => Promise<void>
  /** There are records from before the app went online. */
  onDownloadOld: (() => void) | null
}

/** Asked once, before there are any records. */
export function Start({ today, saved, onBegin, onRestore, onDownloadOld }: Props) {
  const thisMonth = monthOf(today)
  const choices = [thisMonth, addMonths(thisMonth, 1)]
  const chosen = saved?.settings.billingStartMonth
  const [month, setMonth] = useState(chosen && choices.includes(chosen) ? chosen : thisMonth)
  const [backup, setBackup] = useState<Backup | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const attempt = async (save: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await save()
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
    <Plain title="Let’s set up" sub="There are no records yet.">
        <p className="red" role="alert">{error}</p>
        <section className="stk narrow">
          <fieldset><legend>Start billing from</legend>
            {choices.map((m) => (
              <label className="pick" key={m}><input type="radio" name="start" checked={month === m} onChange={() => setMonth(m)} />
                <span><b>{monthTitle(m)}</b>{m === thisMonth ? 'Everyone here now is billed for this month.' : `Add batches and students now. The first bills come on ${longDate(firstDay(m))}.`}</span></label>
            ))}
          </fieldset>
          <p className="mut">You can change this in Rules until the first payment or marked class.</p>
          <p><button className="main" disabled={busy} onClick={() => void attempt(() => onBegin(saved ? { ...saved, settings: { ...saved.settings, billingStartMonth: month } } : fresh))}>Start</button></p>
        </section>
        <section className="stk narrow"><h2 style={{ margin: 0 }}>Or restore a backup</h2>
          {onDownloadOld && <div className="note">This browser still holds records from before the app went online. Download them, then choose that file here.{'\n'}<button className="mt" onClick={onDownloadOld}>Download records from this browser</button></div>}
          <label>Backup file<input type="file" accept=".json,application/json" onChange={(e) => void choose(e.target.files?.[0])} /></label>
          {backup && <>
            <div className="note"><b>Backup from {longDate(backup.exportedOn)} {backup.exportedOn.slice(0, 4)}</b>{'\n'}{plural(backup.data.students.length, 'student')} and {plural(backup.data.payments.length, 'payment')}{backup.data.items.length > 0 && `, with ${plural(backup.data.items.length, 'item')} to lend`}{backup.sample && <>{'\n'}<span className="red">This holds made-up sample students, not real ones.</span></>}</div>
            <p><button className="main" disabled={busy} onClick={() => void attempt(() => onRestore(backup))}>Restore this backup</button></p>
          </>}
        </section>
    </Plain>
  )
}
