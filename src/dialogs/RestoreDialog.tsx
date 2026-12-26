import { useState } from 'react'
import { Modal } from '../components/Modal'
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
      await restore(backup)
      show(null)
    } catch (e) {
      setError(`Nothing was changed. ${e instanceof Error ? e.message : ''}`)
      setBusy(false)
    }
  }
  return (
    <Modal title="Restore a backup" onClose={() => show(null)}>
      <div className="stk">
        <label>Backup file<input type="file" accept=".json,application/json" onChange={(e) => void choose(e.target.files?.[0])} /></label>
        <p className="red" role="alert">{error}</p>
        {backup && <>
          <div className="note"><b>Backup from {longDate(backup.exportedOn)} {backup.exportedOn.slice(0, 4)}</b>{'\n'}{counts(backup.data)}{backup.sample && !DEMO_TODAY && <>{'\n'}<span className="red">This holds made-up sample students, not real ones.</span></>}</div>
          <p>This replaces everything here now: {counts(book.data)}. It can’t be undone, so download the current records first.</p>
          <div className="row"><button onClick={downloadBackup}>Download current records</button><button className="main" disabled={busy} onClick={() => void confirm()}>Replace all records</button></div>
        </>}
      </div>
    </Modal>
  )
}
