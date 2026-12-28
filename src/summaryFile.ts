import { batchName, longDate, monthTitle } from './format'
import { attendanceRate, counts, type AttendanceCount, type Book, type MonthSummary } from './rules'
import { amount, bold, day, percent, text, type Sheet, type SheetCell } from './spreadsheet'

const rate = (c: AttendanceCount): SheetCell => {
  const r = attendanceRate(c)
  return r === null ? text('Not marked') : percent(r)
}

export function summarySheets(s: MonthSummary, book: Book): Sheet[] {
  const name = (b: MonthSummary['batches'][number]['batch']) => text(batchName(b, s.seatsOn))
  return [
    { sheet: 'Summary', widths: [36, 16, 16, 16, 16], data: [
      [bold(book.settings.instituteName || 'Studio Sync'), text(monthTitle(s.month))],
      [text(s.live ? 'So far, up to' : 'At the end of the month'), day(s.seatsOn)],
      [],
      [bold('Fees'), bold('₹')],
      [text('Billed'), amount(s.billed)],
      [text('Fines for damaged or lost items'), amount(s.fines)],
      [text('Carried in'), amount(s.carriedIn)],
      [text('Paid ahead in earlier months'), amount(-s.aheadBefore)],
      [text('Received by UPI'), amount(s.upi)],
      [text('Received in cash'), amount(s.cash)],
      [text('Still due'), amount(s.due)],
      [text('Paid ahead'), amount(s.ahead)],
      [],
      [bold('Batch'), bold('Attendance'), bold('Marked'), bold(`Filled ${longDate(s.seatsOn)}`), bold('Seats')],
      ...s.batches.map((b) => [name(b.batch), rate(b), amount(b.marked), amount(b.filled), amount(b.batch.seats)]),
      [bold('All batches'), rate(s.overall), amount(s.overall.marked), amount(s.batches.reduce((a, b) => a + b.filled, 0)), amount(s.batches.reduce((a, b) => a + b.batch.seats, 0))],
    ] },
    { sheet: 'Payments', widths: [12, 14, 26, 12, 10, 12, 40], data: [
      ['Receipt', 'Date', 'Student', 'Amount (₹)', 'Paid by', 'Status', 'Reason if voided'].map(bold),
      ...s.payments.map((p) => [amount(p.receiptNo), day(p.paidOn), text(book.student(p.studentId).name), amount(p.amount), text(p.mode), text(counts(p) ? 'Received' : 'Voided'), text(p.voidReason)]),
      [bold('Total, without voided'), text(''), text(''), amount(s.paymentsTotal)],
    ] },
    { sheet: 'Dues', widths: [26, 34, 18, 16, 12, 12, 12, 12], data: [
      ['Student', 'Batch', 'Parent phone', 'Carried in (₹)', 'Billed (₹)', 'Fines (₹)', 'Received (₹)', 'Due (₹)'].map(bold),
      ...s.dues.map((d) => [text(d.student.name), name(d.batch), text(d.student.phone), amount(d.carriedIn), amount(d.billed), amount(d.fines), amount(d.received), amount(d.due)]),
      [bold('Total'), text(''), text(''), text(''), text(''), text(''), text(''), amount(s.due)],
    ] },
    { sheet: 'Attendance', widths: [14, 34, 26, 12], data: [
      ['Date', 'Batch', 'Student', 'Status'].map(bold),
      ...s.attendance.map((a) => [day(a.date), name(a.batch), text(a.student.name), text(a.status === 'present' ? 'Present' : 'Absent')]),
    ] },
    { sheet: 'Items out', widths: [26, 30, 10, 14, 14, 11, 22], data: [
      ['Student', 'Item', 'Quantity', 'Lent on', 'Due on', 'Days late', 'Replacement cost (₹)'].map(bold),
      ...s.itemsOut.map((l) => [text(l.student.name), text(l.item.name), amount(l.out), day(l.loan.lentOn), day(l.loan.dueOn), amount(l.daysLate), l.item.replacementCost === null ? text('') : amount(l.item.replacementCost * l.out)]),
    ] },
  ]
}
