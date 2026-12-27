import type { Student } from '../rules'
import { whatsappLink, whatsappNumber } from '../whatsapp'

/** Opens a chat with the message typed in. Whether it gets sent is up to the person, and the app can't tell. */
export function WhatsAppLink({ student, text }: { student: Student; text: string }) {
  const to = whatsappNumber(student.phone)
  if ('problem' in to) return <>
    <button disabled aria-describedby={`wa-${student.id}`}>Open WhatsApp</button>
    <span id={`wa-${student.id}`} className="mut why">{to.problem}</span>
  </>
  return <a className="btn" href={whatsappLink(to.number, text)} target="_blank" rel="noopener noreferrer" aria-label={`Open WhatsApp for ${student.name}’s parent`}>Open WhatsApp</a>
}
