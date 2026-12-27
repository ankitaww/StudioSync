import { describe, expect, it } from 'vitest'
import { seed, SEED_TODAY as T } from '../data/seed'
import { validate } from '../data/validate'
import { createBook, importStudents, settle, type StudioData } from '../rules'
import { checkRows, COLUMNS, readDate, type Cell } from './check'
import { parseCsv } from './csv'

const B1 = 'Mon/Wed 5:00 pm, Beginners'
const at = (data: StudioData, today = T) => { const s = settle(data, today); validate(s); return createBook(s, today) }
const check = (rows: Cell[][], book = at(seed())) => { let n = 0; return checkRows([[...COLUMNS], ...rows], book, () => `new${++n}`) }
const problems = (row: Cell[]) => check([row]).rows[0]!.problems

describe('CSV', () => {
  it('handles quotes, commas, line endings and a byte order mark', () => {
    expect(parseCsv('\uFEFFa,"b, ""c"""\r\n"two\nlines",\n')).toEqual([['a', 'b, "c"'], ['two\nlines', '']])
    expect(parseCsv('a;b\n1;2,5')).toEqual([['a', 'b'], ['1', '2,5']])
    expect(() => parseCsv('a,"b')).toThrow('quote')
  })
})

describe('dates', () => {
  it('are day first', () => {
    expect([readDate('05/01/2027'), readDate('5-1-2027'), readDate('2027-01-05')]).toEqual(Array(3).fill('2027-01-05'))
  })
  it('come out of Excel cells on the right day', () => {
    expect(readDate(new Date('2027-01-05T00:00:00Z'))).toBe('2027-01-05')
  })
  it('refuse nonsense', () => {
    for (const bad of ['31/02/2027', '01/13/2027', '5/1/27', 'soon', '', 46027, null]) expect(readDate(bad)).toBeNull()
  })
})

describe('checking rows', () => {
  it('accepts a good row, whatever the case and spacing of the batch', () => {
    const { rows, good } = check([[' Asha  M ', 9876543210, 'mon/wed  5:00 PM, beginners', '18/01/2027', '']])
    expect(rows[0]).toMatchObject({ line: 2, name: 'Asha M', phone: '9876543210', problems: [], due: 1500 })
    expect(good[0]).toMatchObject({ batchId: 'b1', student: { joinDate: T, openingBalance: 0 } })
  })
  it('names each problem', () => {
    expect(problems(['', '1', B1, '18/01/2027', ''])).toEqual(['No name'])
    expect(problems(['A', '1', 'Kathak', '18/01/2027', ''])).toEqual(['No batch called “Kathak”'])
    expect(problems(['A', '1', B1, '01/18/2027', ''])).toEqual(['“01/18/2027” isn’t a day/month/year date'])
    expect(problems(['A', '1', B1, '18/01/2027', '10.5'])).toEqual(['Amount owed isn’t in whole rupees'])
    expect(problems(['A', '9.87654E+09', B1, '18/01/2027', ''])[0]).toContain('cut this phone number short')
    expect(problems(['ananya r', '555-0101', B1, '18/01/2027', ''])).toEqual(['Looks like a duplicate: same name and phone'])
  })
  it('skips repeats in the file and rows past the last seat', () => {
    const { rows, good } = check(['A', 'A', 'B', 'C'].map((n) => [n, '1', B1, '18/01/2027', '']))
    expect(good).toHaveLength(2)
    expect(rows.map((r) => r.problems[0] ?? '')).toEqual(['', 'Looks like a duplicate: same name and phone', '', 'Batch is full (8 seats)'])
  })
  it('needs the column names', () => {
    expect(() => checkRows([['Name', 'Batch']], at(seed()), () => 'x')).toThrow('Parent phone, Join date')
  })
})

describe('billing imported students', () => {
  const add = (join: string, owed: number, today: string) => {
    const book = at(seed(), today)
    const { good, rows } = check([['Asha', '1', B1, join, owed]], book)
    const after = at(importStudents(book.data, good), today)
    expect(rows[0]!.due).toBe(after.ledger('new1').balance)
    return after
  }
  it('charges long-standing students in full from the billing start month', () => {
    const book = add('10/06/2024', 500, '2027-03-05')
    expect(book.data.terms.filter((t) => t.studentId === 'new1').map((t) => t.billingMonth)).toEqual(['2027-01', '2027-02', '2027-03'])
    expect(book.ledger('new1')).toMatchObject({ opening: 6500, charge: 3000, balance: 9500 })
    expect(book.ledger('new1', '2027-01')).toMatchObject({ opening: 500, balance: 3500 })
  })
  it('uses the mid-month rule for someone who joined after billing began', () => {
    expect(add('18/01/2027', 0, '2027-02-05').ledger('new1')).toMatchObject({ opening: 1500, balance: 4500 })
  })
  it('gives no attendance or credits for classes marked without them', () => {
    expect(add('10/06/2024', 0, T).ledger('new1')).toMatchObject({ done: 0, credits: [], charge: 3000 })
  })
})
