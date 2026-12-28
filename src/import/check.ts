import { batchName } from '../format'
import { MAX_OPENING_CREDITS } from '../data/validate'
import { createBook, importStudents, settle, type Book, type ISODate, type NewStudent } from '../rules'

export type Cell = string | number | boolean | Date | null | undefined
export const COLUMNS = ['Name', 'Parent phone', 'Batch', 'Join date', 'Amount already owed', 'Compensation classes left'] as const
const OPTIONAL: string[] = ['Amount already owed', 'Compensation classes left']

export interface CheckedRow {
  /** Row number as the spreadsheet shows it. */
  line: number
  name: string
  phone: string
  batch: string
  joinDate: ISODate | null
  owed: number
  credits: number
  problems: string[]
  /** What this student will owe once imported. */
  due: number
}
export interface Checked { rows: CheckedRow[]; good: NewStudent[] }

const tidy = (s: string) => s.trim().replace(/\s+/g, ' ')
const plain = (s: string) => tidy(s).toLowerCase()
const words = (c: Cell) => (typeof c === 'number' ? String(c) : c instanceof Date || c === null || c === undefined ? '' : tidy(String(c)))
const pad = (n: number) => String(n).padStart(2, '0')

/** Day/month/year text, year-month-day text, or an Excel date cell. */
export function readDate(cell: Cell): ISODate | null {
  let parts: [number, number, number]
  if (cell instanceof Date) {
    // The spreadsheet reader hands over a date cell as midnight UTC, so its day is only right in UTC parts.
    if (Number.isNaN(cell.getTime())) return null
    parts = [cell.getUTCFullYear(), cell.getUTCMonth() + 1, cell.getUTCDate()]
  } else {
    const text = words(cell)
    const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text)
    const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
    if (typeof cell !== 'string' || (!dmy && !ymd)) return null
    parts = dmy ? [+dmy[3]!, +dmy[2]!, +dmy[1]!] : [+ymd![1]!, +ymd![2]!, +ymd![3]!]
  }
  const [y, m, d] = parts
  const real = new Date(y, m - 1, d, 12)
  return y >= 1950 && y < 2100 && real.getMonth() === m - 1 && real.getDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null
}

function readWhole(cell: Cell): number | null {
  const text = words(cell).replace(/^(₹|rs\.?)\s*/i, '').replace(/,/g, '')
  if (text === '') return 0
  return /^\d+(\.0+)?$/.test(text) && Number.isSafeInteger(+text) ? +text : null
}
const phoneKey = (phone: string) => phone.replace(/\D/g, '').slice(-10)

/** Checks every row against the records and the rows above it. Changes nothing. */
export function checkRows(table: Cell[][], book: Book, newId: () => string): Checked {
  const isBlank = (row: Cell[]) => row.every((c) => words(c) === '' && !(c instanceof Date))
  const top = table.findIndex((r) => !isBlank(r))
  const heading = (table[top] ?? []).map((c) => plain(words(c)))
  const at = COLUMNS.map((c) => heading.indexOf(c.toLowerCase()))
  const missing = COLUMNS.filter((c, i) => at[i] === -1 && !OPTIONAL.includes(c))
  if (missing.length) throw new Error(`The first row needs these column names: ${missing.join(', ')}. The template has them.`)

  const known = new Set(book.data.students.filter((s) => !book.hasLeft(s.id)).map((s) => `${plain(s.name)}|${phoneKey(s.phone)}`))
  const taken = new Map(book.data.batches.map((b) => [b.id, book.size(b.id)]))
  const good: NewStudent[] = []
  const ids = new Map<CheckedRow, string>()
  const rows = table.flatMap((raw, i): CheckedRow[] => {
    if (i <= top || isBlank(raw)) return []
    const cell = (column: number) => (at[column] === -1 ? null : raw[at[column]!])
    const name = words(cell(0))
    const phone = words(cell(1))
    const batch = words(cell(2))
    const joinDate = readDate(cell(3))
    const owed = readWhole(cell(4))
    const credits = readWhole(cell(5))
    const problems: string[] = []
    if (!name) problems.push('No name')
    else if (name.length > 60) problems.push('Name is over 60 characters')
    if (phone.length > 20) problems.push('Phone is over 20 characters')
    if (/\d[eE]\+?\d/.test(phone)) problems.push('The spreadsheet cut this phone number short. Format the column as text and type it again')
    const matches = book.data.batches.filter((b) => plain(batchName(b, book.today)) === plain(batch))
    if (!matches.length) problems.push(batch ? `No batch called “${batch}”` : 'No batch')
    if (matches.length > 1) problems.push('Two batches have this name')
    if (!joinDate) problems.push(words(cell(3)) ? `“${words(cell(3))}” isn’t a day/month/year date` : 'No join date')
    if (owed === null) problems.push('Amount owed isn’t in whole rupees')
    if (credits === null || credits > MAX_OPENING_CREDITS) problems.push(`Compensation classes left isn’t a whole number up to ${MAX_OPENING_CREDITS}`)
    const key = `${plain(name)}|${phoneKey(phone)}`
    if (name && known.has(key)) problems.push('Looks like a duplicate: same name and phone')
    const to = matches[0]
    if (!problems.length && to && (taken.get(to.id) ?? 0) >= to.seats) problems.push(`Batch is full (${to.seats} seats)`)
    const row: CheckedRow = { line: i + 1, name, phone, batch, joinDate, owed: owed ?? 0, credits: credits ?? 0, problems, due: 0 }
    if (!problems.length && to && joinDate) {
      known.add(key)
      taken.set(to.id, (taken.get(to.id) ?? 0) + 1)
      const id = newId()
      ids.set(row, id)
      good.push({ student: { id, name, phone, joinDate, openingBalance: row.owed, openingCredits: row.credits }, batchId: to.id, enrolmentId: newId() })
    }
    return [row]
  })
  const after = createBook(settle(importStudents(book.data, good), book.today), book.today)
  return { good, rows: rows.map((r) => (ids.has(r) ? { ...r, due: after.ledger(ids.get(r)!).balance } : r)) }
}
