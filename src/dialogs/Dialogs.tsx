import { ToastBox } from '../components/ToastBox'
import { useApp } from '../state/context'
import { AddBatch } from './AddBatch'
import { AddHoliday } from './AddHoliday'
import { AddStudent } from './AddStudent'
import { CorrectPayment } from './CorrectPayment'
import { EditBatch } from './EditBatch'
import { EditStudent } from './EditStudent'
import { ImportStudents } from './ImportStudents'
import { CancelFine, ChargeFine } from './FineDialogs'
import { ItemDialog } from './ItemDialog'
import { ItemForm } from './ItemForm'
import { LeavingDialog } from './LeavingDialog'
import { LendDialog } from './LendDialog'
import { LentDialog } from './LentDialog'
import { MessageDialog } from './MessageDialog'
import { PutRight } from './PutRight'
import { PaymentDialog } from './PaymentDialog'
import { ReceiptDialog } from './ReceiptDialog'
import { ReturnDialog } from './ReturnDialog'
import { RestoreDialog } from './RestoreDialog'
import { StudentDialog } from './StudentDialog'

export function Dialogs() {
  const { dialog, book } = useApp()
  // Undoing "added" can remove the student whose details are open.
  if (!dialog || ('id' in dialog && !book.data.students.some((s) => s.id === dialog.id))) return <ToastBox />
  if ('paymentId' in dialog && !book.data.payments.some((p) => p.id === dialog.paymentId)) return <ToastBox />
  if ('itemId' in dialog && !book.data.items.some((i) => i.id === dialog.itemId)) return <ToastBox />
  if ('returnId' in dialog && !book.data.loanReturns.some((r) => r.id === dialog.returnId)) return <ToastBox />
  if ('fineId' in dialog && !book.data.fines.some((f) => f.id === dialog.fineId)) return <ToastBox />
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
    case 'lent': return <LentDialog loanIds={dialog.loanIds} each={dialog.each} />
    case 'addItem': return <ItemForm />
    case 'editItem': return <ItemForm id={dialog.itemId} />
    case 'item': return <ItemDialog key={dialog.itemId} id={dialog.itemId} />
    case 'lend': return <LendDialog students={dialog.students} item={dialog.item} />
    case 'return': return <ReturnDialog id={dialog.id} />
    case 'putRight': return <PutRight returnId={dialog.returnId} back={dialog.back} />
    case 'fine': return <ChargeFine returnId={dialog.returnId} back={dialog.back} />
    case 'cancelFine': return <CancelFine fineId={dialog.fineId} back={dialog.back} />
    case 'left': return <LeavingDialog id={dialog.id} />
  }
}
