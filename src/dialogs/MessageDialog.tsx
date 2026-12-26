import { CopyText } from '../components/CopyText'
import { Modal } from '../components/Modal'
import { useApp } from '../state/context'

export function MessageDialog({ title, text }: { title: string; text: string }) {
  const { show } = useApp()
  return (
    <Modal title={title} onClose={() => show(null)}>
      <div className="stk"><CopyText text={text}><span className="mut sp">Copy this, then paste it into WhatsApp.</span></CopyText></div>
    </Modal>
  )
}
