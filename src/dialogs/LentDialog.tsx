import { useEffect } from 'react'
import { CopyText } from '../components/CopyText'
import { Modal } from '../components/Modal'
import { WhatsAppLink } from '../components/WhatsAppLink'
import { useApp } from '../state/context'
import { loansAre } from '../state/store'

/** After lending: a message for each parent, but only once the loans are saved. */
export function LentDialog({ loanIds, each }: { loanIds: string[]; each: { id: string; text: string }[] }) {
  const { book, unsavedLoans, problem, toast, store, show } = useApp()
  const loans = loansAre(loanIds, { book, unsavedLoans })
  const students = new Map(book.data.students.map((s) => [s.id, s]))
  // The reason is shown here, so it isn't needed twice.
  const repeated = loans === 'gone' && toast !== null && toast.text === problem ? toast.id : null
  useEffect(() => { if (repeated !== null) store.dismiss(repeated) }, [repeated, store])
  return (
    <Modal title={loans !== 'saved' ? 'Lend items' : each.length > 1 ? 'Tell the parents' : 'Tell the parent'} onClose={() => show(null)}>
      {loans === 'saving' && <p role="status">Saving. The messages for parents show once it’s saved.</p>}
      {loans === 'gone' && <p className="red" role="alert">{problem ?? 'This was undone, so there is nothing to tell parents.'}</p>}
      {loans === 'saved' && <div className="stk">
        <p className="mut">WhatsApp opens with the message typed in. You press send there.</p>
        {each.map(({ id, text }) => {
          const s = students.get(id)
          return s && <section className="stk" key={id} style={{ margin: 0 }} aria-label={`Message for ${s.name}`}><h3>{s.name}</h3><CopyText text={text}><WhatsAppLink student={s} text={text} /></CopyText></section>
        })}
      </div>}
    </Modal>
  )
}
