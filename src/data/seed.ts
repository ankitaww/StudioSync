import { createBook, daysIn, FROM_THE_START, sessionId, settle, type Level, type StudioData } from '../rules'
import { emptyData } from './empty'

/** The prototype's made-up students, as they stand on this date. */
export const SEED_TODAY = '2027-01-18'

const BATCHES: [Level, number[], string, number, string][] = [
  ['Beginners', [1, 3], '17:00', 8, 'Ananya R,Diya K,Ishita M,Saanvi P,Tara V,Nila S'],
  ['Advanced', [1, 3], '18:30', 6, 'Meera T,Lakshmi N,Arjun B,Gayatri D'],
  ['Beginners', [2, 4], '17:00', 8, 'Kavya J,Riya C,Aadhya L,Pranavi G,Vihaan S'],
  ['Intermediate', [2, 4], '18:30', 8, 'Sahana I,Keerthi A,Anjali W,Harini U'],
  ['Beginners', [6, 0], '09:00', 8, 'Myra F,Zoya H,Aarohi E,Navya O,Siya B,Ira D,Dhruv K,Trisha P'],
  ['Intermediate', [6, 0], '10:30', 8, 'Bhavana R,Charvi M,Eesha N,Varsha T,Rohini S'],
]
const UNPAID = ['Diya K', 'Keerthi A', 'Siya B']
const HALF_PAID = ['Vihaan S', 'Charvi M']
const PAID_CASH = [...HALF_PAID, 'Tara V', 'Arjun B', 'Riya C', 'Ira D', 'Rohini S']
/** Batch and day of January, then who was missing. */
const ABSENT: Record<string, string[]> = {
  'b1|06': ['Ananya R'], 'b1|11': ['Diya K'], 'b1|13': ['Diya K', 'Tara V'], 'b2|11': ['Arjun B'], 'b3|07': ['Riya C'], 'b3|12': ['Aadhya L'],
  'b4|12': ['Harini U'], 'b5|09': ['Zoya H'], 'b5|16': ['Siya B'], 'b5|17': ['Siya B'], 'b6|10': ['Varsha T'],
}
const VISITS: Record<string, string> = { 'b3|12': 'Ananya R', 'b4|07': 'Meera T', 'b1|18': 'Riya C' }

export function seed(): StudioData {
  const data = emptyData('2027-01')
  data.holidays = [{ date: '2027-01-14', name: 'Festival break' }, { date: '2027-01-26', name: 'Republic Day' }]
  BATCHES.forEach(([level, days, time, seats, names], i) => {
    const batchId = `b${i + 1}`
    data.batches.push({ id: batchId, level, schedules: [{ from: FROM_THE_START, days }], time, seats })
    for (const name of names.split(',')) {
      const n = data.students.length + 1
      const id = `s${n}`
      const late = name === 'Nila S'
      const joinDate = late ? '2027-01-11' : '2026-08-01'
      data.students.push({ id, name, phone: `555 01${String(n).padStart(2, '0')}`, joinDate, openingBalance: 0, openingCredits: 0 })
      data.enrolments.push({ id: `e${n}`, studentId: id, batchId, startDate: joinDate, endDate: null })
      if (!UNPAID.includes(name)) data.payments.push({
        id: `p${n}`, studentId: id, amount: HALF_PAID.includes(name) ? 1500 : late ? 2250 : 3000,
        mode: PAID_CASH.includes(name) ? 'Cash' : 'UPI', paidOn: late ? '2027-01-11' : `2027-01-0${(n % 6) + 1}`,
        receiptNo: 0, voidedOn: null, voidReason: '',
      })
    }
  })
  ;[...data.payments].sort((a, b) => (a.paidOn < b.paidOn ? -1 : a.paidOn > b.paidOn ? 1 : 0)).forEach((p, i) => { p.receiptNo = i + 1 })
  data.settings.nextReceiptNo = data.payments.length + 1
  const idOf = (name: string) => data.students.find((s) => s.name === name)!.id
  const book = createBook(data, SEED_TODAY)
  for (const date of daysIn('2027-01').filter((d) => d <= SEED_TODAY)) {
    for (const batch of book.batchesOn(date).filter((b) => book.isHeld(b.id, date))) {
      const id = sessionId(batch.id, date)
      const key = `${batch.id}|${date.slice(8)}`
      const marked = date < SEED_TODAY
      data.sessions.push({ id, batchId: batch.id, date, status: 'scheduled', marked })
      const absent = (ABSENT[key] ?? []).map(idOf)
      if (marked) for (const s of book.roster(batch.id, date))
        data.attendance.push({ sessionId: id, studentId: s.id, kind: 'regular', status: absent.includes(s.id) ? 'absent' : 'present', creditKey: null })
      const visitor = VISITS[key]
      if (visitor) data.attendance.push({ sessionId: id, studentId: idOf(visitor), kind: 'visit', status: 'present', creditKey: null })
    }
  }
  return settle(data, SEED_TODAY)
}
