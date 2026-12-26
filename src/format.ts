import { DAY_SHORT, dayOfMonth, daysOn, MONTH_LONG, monthName, monthOf, WEEK, weekday, type Batch, type ISODate, type Month } from './rules'

export const rupees = (n: number) => '₹' + n.toLocaleString('en-IN')
export function clock(time: string) {
  const [h = '0', m = '00'] = time.split(':')
  return `${+h % 12 || 12}:${m} ${+h < 12 ? 'am' : 'pm'}`
}
export const shortDate = (d: ISODate) => `${DAY_SHORT[weekday(d)]} ${dayOfMonth(d)} ${MONTH_LONG[+d.slice(5, 7) - 1]!.slice(0, 3)}`
export const longDate = (d: ISODate) => `${dayOfMonth(d)} ${monthName(monthOf(d))}`
export const monthTitle = (m: Month) => `${monthName(m)} ${m.slice(0, 4)}`
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : /(s|ch)$/.test(word) ? 'es' : 's'}`
export const listDays = (days: number[]) => WEEK.filter((d) => days.includes(d)).map((d) => DAY_SHORT[d]).join('/')
/** Named by the days it meets on a given date, since days can change. */
export const dayList = (b: Batch, on: ISODate) => listDays(daysOn(b, on))
export const batchName = (b: Batch, on: ISODate) => `${dayList(b, on)} ${clock(b.time)}, ${b.level}`
/** Works without https too, so a phone can open the dev server. */
export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
