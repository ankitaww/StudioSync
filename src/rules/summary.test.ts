import { readSheet } from 'read-excel-file/node'
import write from 'write-excel-file/node'
import { describe, expect, it } from 'vitest'
import { seed, SEED_TODAY as T } from '../data/seed'
import { summarySheets } from '../summaryFile'
import { addDays, attendanceRate, correctPayment, createBook, editStudent, markLeft, monthSummary, recordPayment, saveAttendance, settle, type StudioData } from '.'

const at = (data: StudioData, today = T) => createBook(settle(data, today), today)
const id = (name: string) => seed().students.find((s) => s.name === name)!.id
const feb = '2027-02-10'

/** Part payments, money ahead, a void, someone who left: everything that could make totals drift. */
const busy = () => {
  let d = recordPayment(seed(), T, 'x1', id('Kavya J'), { amount: 5000, mode: 'Cash', paidOn: T })
  d = recordPayment(settle(d, feb), feb, 'x2', id('Diya K'), { amount: 4000, mode: 'UPI', paidOn: '2027-02-02' })
  d = recordPayment(d, feb, 'x3', id('Myra F'), { amount: 999, mode: 'Cash', paidOn: '2027-02-03' })
  d = correctPayment(d, feb, 'x3', 'Wrong student', null)
  return markLeft(d, feb, id('Siya B'))
}

describe('the monthly summary', () => {
  it('matches the Fees screen, and adds up', () => {
    const book = at(busy(), feb)
    for (const month of ['2027-01', '2027-02']) {
      const s = monthSummary(book, month)
      expect({ total: s.total, due: s.due, ahead: s.ahead, upi: s.upi, cash: s.cash }).toEqual(book.feeTotals(month))
      expect(s.carriedIn + s.billed - s.aheadBefore - s.upi - s.cash).toBe(s.due - s.ahead)
      expect(s.paymentsTotal).toBe(s.upi + s.cash)
      expect(s.dues.reduce((a, d) => a + d.due, 0)).toBe(s.due)
    }
    expect(monthSummary(book, '2027-02')).toMatchObject({ carriedIn: 12000, aheadBefore: 5000, billed: 96000, upi: 4000, cash: 0 })
  })
  it('counts attendance in own-batch classes only', () => {
    const s = monthSummary(at(seed()), '2027-01')
    // 12 absences in the sample, and 2 past visits that are left out.
    expect([s.overall.marked - s.overall.present, s.overall.marked]).toEqual([12, seed().attendance.filter((a) => a.kind === 'regular').length])
    expect(attendanceRate(s.batches[0]!)).toBeCloseTo(1 - 4 / s.batches[0]!.marked)
    expect(attendanceRate({ present: 0, marked: 0 })).toBeNull()
  })
  it('fills seats as of the last day, or today', () => {
    const book = at(busy(), feb)
    expect(monthSummary(book, '2027-01').batches[4]!.filled).toBe(8)
    expect(monthSummary(at(busy(), addDays(feb, 1)), '2027-02').batches[4]!.filled).toBe(7)
  })
})

describe('the spreadsheet', () => {
  const file = async (data = busy()) => {
    const book = at(data, feb)
    const sheets = summarySheets(monthSummary(book, '2027-02'), book)
    return { sheets, buffer: await write(sheets.map(({ sheet, data }) => ({ sheet, data }))).toBuffer() }
  }
  it('has real numbers and dates, on the right day', async () => {
    const { buffer } = await file()
    const rows = await readSheet(buffer, 'Payments')
    expect(rows[1]).toEqual([31, new Date('2027-02-02T00:00:00Z'), 'Diya K', 4000, 'UPI', 'Received', null])
    expect(rows[2]!.slice(5)).toEqual(['Voided', 'Wrong student'])
    expect(rows.at(-1)![3]).toBe(4000)
  })
  it('keeps text that looks like a formula as text', async () => {
    const names = ['=1+1', '+91 98765', '-2', '@SUM(A1)']
    const data = names.reduce((d, name, i) => editStudent(d, d.students[i]!.id, { name, phone: '=HYPERLINK("x")' }), saveAttendance(settle(seed(), feb), feb, 'b1', '2027-02-01'))
    const { sheets, buffer } = await file(data)
    const got = (await readSheet(buffer, 'Attendance')).map((r) => r[2])
    for (const name of names.slice(0, 4)) expect(got).toContain(name)
    for (const cell of sheets.flatMap((s) => s.data.flat())) if (typeof cell.value === 'string') expect(cell).toMatchObject({ type: String, format: '@' })
  })
})
