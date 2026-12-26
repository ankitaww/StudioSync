import { ToastBox } from '../components/ToastBox'
import { useApp } from '../state/context'
import { AddBatch } from './AddBatch'
import { AddHoliday } from './AddHoliday'
import { AddStudent } from './AddStudent'
import { EditBatch } from './EditBatch'
import { EditStudent } from './EditStudent'
import { MessageDialog } from './MessageDialog'
import { PaymentDialog } from './PaymentDialog'
import { RestoreDialog } from './RestoreDialog'
import { StudentDialog } from './StudentDialog'

export function Dialogs() {
  const { dialog, book } = useApp()
  // Undoing "added" can remove the student whose details are open.
  if (!dialog || ('id' in dialog && !book.data.students.some((s) => s.id === dialog.id))) return <ToastBox />
  switch (dialog.type) {
    case 'student': return <StudentDialog key={dialog.id} id={dialog.id} month={dialog.month} />
    case 'pay': return <PaymentDialog id={dialog.id} />
    case 'message': return <MessageDialog title={dialog.title} text={dialog.text} />
    case 'addStudent': return <AddStudent />
    case 'addBatch': return <AddBatch />
    case 'addHoliday': return <AddHoliday />
    case 'editStudent': return <EditStudent id={dialog.id} />
    case 'editBatch': return <EditBatch batchId={dialog.batchId} />
    case 'restore': return <RestoreDialog />
  }
}
