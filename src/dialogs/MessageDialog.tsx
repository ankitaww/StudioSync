import { useRef, useState } from 'react'
import { Modal } from '../components/Modal'
import { useApp } from '../state/context'

export function MessageDialog({ title, text }: { title: string; text: string }) {
  const { show } = useApp()
  const note = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState('Copy message')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setLabel('Copied')
    } catch {
      if (note.current) getSelection()?.selectAllChildren(note.current)
      setLabel('Selected, copy it now')
    }
  }
  return (
    <Modal title={title} onClose={() => show(null)}>
      <div className="stk">
        <div className="note" ref={note}>{text}</div>
        <div className="row"><button className="main" onClick={copy}>{label}</button><span className="mut sp">Copy this, then paste it into WhatsApp.</span></div>
      </div>
    </Modal>
  )
}
