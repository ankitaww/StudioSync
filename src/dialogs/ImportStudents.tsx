import { useMemo, useState } from 'react'
import { Modal } from '../components/Modal'
import { newId, plural, rupees, shortDate } from '../format'
import { checkRows, type Cell, type Checked } from '../import/check'
import { readTable, saveTemplate } from '../import/files'
import { importStudents, monthName, monthOf } from '../rules'
import { useApp } from '../state/context'

export function ImportStudents() {
  const { book, act, show } = useApp()
  const [table, setTable] = useState<Cell[][] | null>(null)
  const [readError, setReadError] = useState('')
  const [skipped, setSkipped] = useState<Checked['rows'] | null>(null)
  const { checked, checkError } = useMemo((): { checked?: Checked; checkError?: string } => {
    if (!table) return {}
    try {
      return { checked: checkRows(table, book, newId) }
    } catch (e) {
      return { checkError: e instanceof Error ? e.message : 'This file can’t be used.' }
    }
  }, [table, book])
  const message = (e: unknown) => setReadError(e instanceof Error ? e.message : 'This file can’t be read.')
  const choose = async (file: File | undefined) => {
    setTable(null)
    setReadError('')
    if (!file) return
    try {
      setTable(await readTable(file))
    } catch (e) {
      message(e)
    }
  }
  const close = () => show(null)
  const list = (rows: Checked['rows']) => rows.map((r) => (
    <div className="kid" key={r.line} style={{ flexWrap: 'wrap' }}>
      <span className="n" style={{ minWidth: 180 }}><b>{r.name || 'No name'}</b><small>Row {r.line}{r.phone && `, ${r.phone}`}</small>
        <small>{r.batch || 'No batch'}{r.joinDate && `, joined ${shortDate(r.joinDate)} ${r.joinDate.slice(0, 4)}`}</small>
        {r.problems.map((p) => <small key={p} className="red">{p}</small>)}</span>
      {r.problems.length ? <span className="tag">Skipped</span> : <span style={{ textAlign: 'right' }}><b>{rupees(r.due)} due</b>{r.owed > 0 && <small>{rupees(r.owed)} from before</small>}{r.credits > 0 && <small>{r.credits} to make up</small>}</span>}
    </div>
  ))

  if (skipped) return (
    <Modal title="Students imported" onClose={close}>
      <div className="stk">
        {skipped.length ? <><p>{plural(skipped.length, 'row')} skipped. Fix these in the file and import it again. Students already added will show as duplicates.</p><div>{list(skipped)}</div></> : <p>Every row was added.</p>}
        <button className="main" onClick={close}>Done</button>
      </div>
    </Modal>
  )
  const rows = checked?.rows ?? []
  const good = checked?.good ?? []
  const bad = rows.filter((r) => r.problems.length)
  const early = good.some((g) => monthOf(g.student.joinDate) < book.currentMonth) && book.settings.billingStartMonth < book.currentMonth
  return (
    <Modal title="Import students" onClose={close}>
      <div className="stk">
        {book.data.batches.length === 0 && <p className="red">Add your batches first. Students are matched to them by name.</p>}
        <p>Fill in the template, then choose it here. Nothing is saved until you confirm.</p>
        <p><button onClick={() => { saveTemplate(book).catch(message) }}>Download template</button></p>
        <label>Student list (.xlsx or .csv)<input type="file" accept=".xlsx,.csv" onChange={(e) => void choose(e.target.files?.[0])} /></label>
        <p className="red" role="alert">{readError || checkError}</p>
        {checked && (rows.length === 0 ? <p>There are no students in this file.</p> : <>
          <div className="note" role="status"><b>{plural(good.length, 'student')} ready, {plural(bad.length, 'row')} to skip</b>{'\n'}They will owe {rupees(rows.reduce((a, r) => a + r.due, 0))} in all.{book.notStarted && `\n${monthName(book.settings.billingStartMonth)} fees are added when billing starts on the 1st.`}{early && `\nThat includes fees for every month since they joined or billing began, whichever is later. If “Amount already owed” covers those months too, take them out of it.`}</div>
          <button className="main" disabled={!good.length} onClick={() => { if (act(`${plural(good.length, 'student')} imported`, (d) => importStudents(d, good))) { setSkipped(bad); setTable(null) } }}>Import {plural(good.length, 'student')}</button>
          <div>{list([...bad, ...rows.filter((r) => !r.problems.length)])}</div>
        </>)}
      </div>
    </Modal>
  )
}
