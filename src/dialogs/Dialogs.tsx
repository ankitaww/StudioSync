import { ToastBox } from '../components/ToastBox'
import { useApp } from '../state/context'
import { AddBatch } from './AddBatch'
import { AddHoliday } from './AddHoliday'
import { AddStudent } from './AddStudent'
import { CorrectPayment } from './CorrectPayment'
import { EditBatch } from './EditBatch'
import { EditStudent } from './EditStudent'
import { ImportStudents } from './ImportStudents'
import { MessageDialog } from './MessageDialog'
import { PaymentDialog } from './PaymentDialog'
import { ReceiptDialog } from './ReceiptDialog'
import { RestoreDialog } from './RestoreDialog'
import { StudentDialog } from './StudentDialog'

export function Dialogs() {
  const { dialog, book } = useApp()
  // Undoing "added" can remove the student whose details are open.
  if (!dialog || ('id' in dialog && !book.data.students.some((s) => s.id === dialog.id))) return <ToastBox />
  if ('paymentId' in dialog && !book.data.payments.some((p) => p.id === dialog.paymentId)) return <ToastBox />
  switch (dialog.type) {
    case 'student': return <StudentDialog key={dialog.id} id={dialog.id} month={dialog.month} />
    case 'pay': return <PaymentDialog id={dialog.id} />
    case 'correct': return <CorrectPayment paymentId={dialog.paymentId} />
    case 'receipt': return <ReceiptDialog key={dialog.paymentId} paymentId={dialog.paymentId} />
    case 'message': return <MessageDialog title={dialog.title} text={dialog.text} to={dialog.to} />
    case 'addStudent': return <AddStudent />
    case 'addBatch': return <AddBatch />
    case 'addHoliday': return <AddHoliday />
    case 'editStudent': return <EditStudent id={dialog.id} />
    case 'editBatch': return <EditBatch batchId={dialog.batchId} />
    case 'import': return <ImportStudents />
    case 'restore': return <RestoreDialog />
  }
}
