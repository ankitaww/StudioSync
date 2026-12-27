import { downloadBlob } from './files'
import type { ISODate } from './rules'

interface CellOf<V, T> { value?: V; type: T; format: string; fontWeight?: 'bold' }
export type SheetCell = CellOf<string, StringConstructor> | CellOf<number, NumberConstructor> | CellOf<Date, DateConstructor>
export interface Sheet { sheet: string; widths: number[]; data: SheetCell[][] }

/**
 * Always written as a text cell in Excel's Text format, never as a formula. So a name like "=1+1"
 * is only ever shown, and stays text even if someone edits the cell.
 */
export const text = (value: string): SheetCell => ({ value, type: String, format: '@' })
export const bold = (value: string): SheetCell => ({ ...text(value), fontWeight: 'bold' })
export const amount = (value: number): SheetCell => ({ value, type: Number, format: '#,##0' })
export const percent = (value: number): SheetCell => ({ value, type: Number, format: '0%' })
/** A real date cell. The writer reads a Date's UTC parts, so the day is placed there. */
export const day = (date: ISODate): SheetCell => ({ value: new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8))), type: Date, format: 'dd/mm/yyyy' })

export async function saveWorkbook(name: string, sheets: Sheet[]) {
  const { default: write } = await import('write-excel-file/browser')
  const blob = await write(sheets.map((s) => ({ sheet: s.sheet, data: s.data, columns: s.widths.map((width) => ({ width })) }))).toBlob()
  downloadBlob(name, blob)
}
