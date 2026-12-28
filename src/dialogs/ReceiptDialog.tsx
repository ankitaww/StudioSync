import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CopyText } from '../components/CopyText'
import { Modal } from '../components/Modal'
import { WhatsAppLink } from '../components/WhatsAppLink'
import { downloadBlob } from '../files'
import { receiptImage, receiptOf, receiptText } from '../receipt'
import { setInstituteName } from '../rules'
import { useApp } from '../state/context'

function NameFirst() {
  const { act } = useApp()
  const [name, setName] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim()) act('Institute name saved', (d) => setInstituteName(d, name))
  }
  return (
    <form onSubmit={submit}>
      <p>Receipts carry your institute’s name. You can change it later in Rules.</p>
      <label>Institute name<input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <button className="main">Save name</button>
    </form>
  )
}

export function ReceiptDialog({ paymentId }: { paymentId: string }) {
  const { unconfirmed, show } = useApp()
  // Its number can still change until the payment is saved.
  if (unconfirmed.has(paymentId)) return <Modal title="Payment receipt" onClose={() => show(null)}><p>Saving the payment. The receipt shows once it has its number.</p></Modal>
  return <Receipt paymentId={paymentId} />
}

function Receipt({ paymentId }: { paymentId: string }) {
  const { book, show } = useApp()
  const p = book.data.payments.find((x) => x.id === paymentId)!
  const receipt = useMemo(() => receiptOf(book, p), [book, p])
  const [image, setImage] = useState<{ file: File; url: string } | null>(null)
  const [error, setError] = useState('')
  const named = receipt.institute !== ''
  useEffect(() => {
    if (!named) return
    let url = ''
    let gone = false
    // Drawn ahead of the tap, because a phone only opens its share sheet straight from one.
    receiptImage(receipt).then((blob) => {
      if (gone) return
      url = URL.createObjectURL(blob)
      setImage({ file: new File([blob], `receipt-${receipt.number}.png`, { type: 'image/png' }), url })
    }, (e: unknown) => setError(e instanceof Error ? e.message : 'The image couldn’t be made.'))
    return () => { gone = true; URL.revokeObjectURL(url) }
  }, [receipt, named])
  const back = () => show({ type: 'student', id: p.studentId, month: book.currentMonth })
  const canShare = image !== null && typeof navigator.canShare === 'function' && navigator.canShare({ files: [image.file] })
  const share = async () => {
    if (!image) return
    try {
      await navigator.share({ files: [image.file] })
    } catch (e) {
      // Closing the share sheet isn't a problem.
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError('Sharing didn’t work. Download the image instead.')
    }
  }
  return (
    <Modal title={`Payment receipt No. ${p.receiptNo}`} onClose={back}>
      {!named ? <NameFirst /> : <div className="stk">
        {image && <img src={image.url} alt={receiptText(receipt)} style={{ width: '100%', maxWidth: 360, border: '1px solid var(--line)' }} />}
        <p className="red" role="alert">{error}</p>
        <div className="row">
          {canShare && <button className="main" onClick={() => void share()}>Share image</button>}
          <button className={canShare ? '' : 'main'} disabled={!image} onClick={() => image && downloadBlob(image.file.name, image.file)}>Download image</button>
        </div>
        <h3>As a message</h3>
        <CopyText text={receiptText(receipt)}><WhatsAppLink student={book.student(p.studentId)} text={receiptText(receipt)} /></CopyText>
      </div>}
    </Modal>
  )
}
