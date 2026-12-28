import { createBook, type ISODate, type StudioData } from '../rules'
import { diff, isEmpty, TABLES, type Table } from './repository'

const NAMES: Record<Table, string> = {
  students: 'Students', batches: 'Batches', enrolments: 'Batch places', holidays: 'Holidays', sessions: 'Classes with a record',
  terms: 'Monthly bills', payments: 'Payments', attendance: 'Attendance marks',
  items: 'Items', loans: 'Items lent', loanReturns: 'Items returned', fines: 'Fines',
}
export interface Figure { name: string; file: number; saved: number; rupees?: boolean }
export interface Comparison { same: boolean; figures: Figure[] }

/** Checks restored records against the file they came from: counts, dues and credits, then every field. */
export function compare(file: StudioData, saved: StudioData, today: ISODate): Comparison {
  const totals = (data: StudioData) => {
    const book = createBook(data, today)
    const ledgers = data.students.map((s) => book.ledger(s.id))
    const add = (f: (l: (typeof ledgers)[number]) => number) => ledgers.reduce((sum, l) => sum + f(l), 0)
    return { due: add((l) => l.balance), ahead: add((l) => l.ahead), credits: add((l) => l.credits.length), out: book.lending().piecesOut }
  }
  const [a, b] = [totals(file), totals(saved)]
  const figures: Figure[] = [
    ...TABLES.map((t) => ({ name: NAMES[t], file: file[t].length, saved: saved[t].length })),
    { name: 'Still due', file: a.due, saved: b.due, rupees: true },
    { name: 'Paid ahead', file: a.ahead, saved: b.ahead, rupees: true },
    { name: 'Compensation classes left', file: a.credits, saved: b.credits },
    { name: 'Pieces still out', file: a.out, saved: b.out },
  ]
  return { same: isEmpty(diff(file, saved)) && figures.every((f) => f.file === f.saved), figures }
}
