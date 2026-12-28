import { batchName } from '../format'
import { bold, saveWorkbook, text } from '../spreadsheet'
import type { Book } from '../rules'
import { COLUMNS, type Cell } from './check'
import { parseCsv } from './csv'

export async function readTable(file: File): Promise<Cell[][]> {
  if (file.size > 5_000_000) throw new Error('This file is too big. A student list should be well under 5 MB.')
  if (/\.csv$/i.test(file.name)) return parseCsv(await file.text())
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Choose an .xlsx or .csv file.')
  const { readSheet } = await import('read-excel-file/browser')
  try {
    return (await readSheet(file)) as Cell[][]
  } catch {
    throw new Error('This spreadsheet can’t be read. Save it again as .xlsx and try once more.')
  }
}

/** Blank rows already formatted, so phones stay text and dates are day/month/year. */
export const saveTemplate = (book: Book) => saveWorkbook('studio-sync-students-template.xlsx', [
  {
    sheet: 'Students', widths: [26, 18, 34, 14, 22, 26],
    data: [COLUMNS.map(bold), ...Array.from({ length: 200 }, () => [
      text(''), text(''), text(''), { type: Date, format: 'dd/mm/yyyy' }, { type: Number, format: '#,##0' }, { type: Number, format: '0' },
    ])],
  },
  {
    sheet: 'Batch names', widths: [40, 60],
    data: [[bold('Copy a batch name from here'), bold('How to fill in the Students sheet')],
      ...Array.from({ length: Math.max(4, book.data.batches.length) }, (_, i) => {
        const b = book.data.batches[i]
        return [text(b ? batchName(b, book.today) : ''), text(['Join date is day/month/year, such as 05/01/2027.', 'Amount already owed is optional: whole rupees from before you started using this app.', 'Compensation classes left is optional: how many they can still make up from before.', 'One student per row. Leave the column names as they are.'][i] ?? '')]
      })],
  },
])
