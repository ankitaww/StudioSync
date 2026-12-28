import type { ISODate, Month } from './types'

export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
export const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const
/** Weekdays in the order a week is shown. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0] as const

const pad = (n: number) => String(n).padStart(2, '0')

// Date-only values are built and read back as local calendar parts, never through UTC.
// Noon keeps clear of daylight-saving jumps if the device is set to another zone.
const toLocal = (d: ISODate) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 12)
const fromLocal = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** The calendar date in India at a given instant. */
export function dateInIndia(now: Date): ISODate {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function addDays(date: ISODate, days: number): ISODate {
  const d = toLocal(date)
  d.setDate(d.getDate() + days)
  return fromLocal(d)
}
export const weekday = (date: ISODate) => toLocal(date).getDay()
export const dayOfMonth = (date: ISODate) => +date.slice(8)
export const mondayOf = (date: ISODate) => addDays(date, -((weekday(date) + 6) % 7))

export const monthOf = (date: ISODate): Month => date.slice(0, 7)
export const firstDay = (month: Month): ISODate => `${month}-01`
export function addMonths(month: Month, n: number): Month {
  const total = +month.slice(0, 4) * 12 + +month.slice(5) - 1 + n
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`
}
export const lastDay = (month: Month): ISODate => addDays(firstDay(addMonths(month, 1)), -1)
export const daysIn = (month: Month): ISODate[] => Array.from({ length: dayOfMonth(lastDay(month)) }, (_, i) => `${month}-${pad(i + 1)}`)
export function monthRange(from: Month, to: Month): Month[] {
  const out: Month[] = []
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m)
  return out
}
export const monthName = (month: Month) => MONTH_LONG[+month.slice(5) - 1] ?? ''
export const minOf = <T extends string>(a: T, b: T): T => (a < b ? a : b)
export const maxOf = <T extends string>(a: T, b: T): T => (a > b ? a : b)
