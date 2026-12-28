import { CopyText } from '../components/CopyText'
import { Modal } from '../components/Modal'
import { WhatsAppLink } from '../components/WhatsAppLink'
import { useApp } from '../state/context'

/** A different message for each student, one after another. */
export function MessagesDialog({ title, each }: { title: string; each: { id: string; text: string }[] }) {
  const { book, show } = useApp()
  const students = new Map(book.data.students.map((s) => [s.id, s]))
  return (
    <Modal title={title} onClose={() => show(null)}>
      <div className="stk">
        <p className="mut">WhatsApp opens with the message typed in. You press send there.</p>
        {each.map(({ id, text }) => {
          const s = students.get(id)
          return s && <section className="stk" key={id} style={{ margin: 0 }} aria-label={`Message for ${s.name}`}><h3>{s.name}</h3><CopyText text={text}><WhatsAppLink student={s} text={text} /></CopyText></section>
        })}
      </div>
    </Modal>
  )
}

/** One student gets a button beside Copy. A whole class gets a link each. */
export function MessageDialog({ title, text, to }: { title: string; text: string; to: string[] }) {
  const { book, show } = useApp()
  const students = book.data.students.filter((s) => to.includes(s.id))
  const [only] = students
  return (
    <Modal title={title} onClose={() => show(null)}>
      <div className="stk">
        <CopyText text={text}>{students.length === 1 && only && <WhatsAppLink student={only} text={text} />}</CopyText>
        <p className="mut">WhatsApp opens with the message typed in. You press send there.</p>
        {students.length > 1 && <div><h3 style={{ marginBottom: 8 }}>Parents to tell</h3>
          {students.map((s) => <div className="kid" key={s.id} style={{ flexWrap: 'wrap' }}><span className="n" style={{ minWidth: 100 }}><b>{s.name}</b></span><WhatsAppLink student={s} text={text} /></div>)}
        </div>}
      </div>
    </Modal>
  )
}
