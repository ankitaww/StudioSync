import { useState } from 'react'
import { Modal } from '../components/Modal'
import { RestoreResult } from '../components/RestoreResult'
import type { Comparison } from '../data/compare'
import { UnreachableError } from '../data/repository'
import { readBackup, type Backup } from '../data/backup'
import { longDate, plural } from '../format'
import type { StudioData } from '../rules'
import { DEMO_TODAY } from '../state/clock'
import { useApp } from '../state/context'

const counts = (d: StudioData) => `${plural(d.students.length, 'student')}, ${plural(d.batches.length, 'batch')} and ${plural(d.payments.length, 'payment')}`

export function RestoreDialog() {
  const { book, show, restore, downloadBackup } = useApp()
  const [backup, setBackup] = useState<Backup | null>(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Comparison | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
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
  const confirm = async () => {
    if (!backup) return
    setBusy(true)
    try {
      setResult(await restore(backup))
    } catch (e) {
      setError(e instanceof UnreachableError ? 'Couldn’t confirm that this was saved. Close this and check the records once you’re connected.' : `Nothing was changed. ${e instanceof Error ? e.message : ''}`)
      setBusy(false)
    }
  }
  if (result !== undefined) return <Modal title="Backup restored" onClose={() => show(null)}><RestoreResult result={result} onDone={() => show(null)} /></Modal>
  return (
    <Modal title="Restore a backup" onClose={() => show(null)}>
      <div className="stk">
        <label>Backup file<input type="file" accept=".json,application/json" onChange={(e) => void choose(e.target.files?.[0])} /></label>
        <p className="red" role="alert">{error}</p>
        {backup && <>
          <div className="note"><b>Backup from {longDate(backup.exportedOn)} {backup.exportedOn.slice(0, 4)}</b>{'\n'}{counts(backup.data)}{backup.sample && !DEMO_TODAY && <>{'\n'}<span className="red">This holds made-up sample students, not real ones.</span></>}</div>
          {book.data.items.length > 0 && backup.data.items.length === 0 && <p className="red">This backup has no items or loans. Restoring it removes the {plural(book.data.items.length, 'item')} here, with who has them and any fines.</p>}
          <p>This replaces everything here now: {counts(book.data)}. It can’t be undone, so download the current records first.</p>
          <div className="row"><button onClick={downloadBackup}>Download current records</button><button className="main" disabled={busy} onClick={() => void confirm()}>Replace all records</button></div>
        </>}
      </div>
    </Modal>
  )
}
