import { clock, monthTitle, rupees, shortDate } from './format'
import { monthName, type Batch, type ISODate, type Ledger, type Student } from './rules'

export const feeReminder = (s: Student, l: Ledger) => {
  const what = l.opening > 0 ? (l.charge > 0 ? `fees up to ${monthTitle(l.month)} have` : 'fees have') : `${monthName(l.month)} fee has`
  return `Namaste! A gentle reminder that ${s.name}'s ${what} ${rupees(l.balance)} pending${l.received ? ` (${rupees(l.received)} received, thank you)` : ''}. You can pay by UPI or in cash at class. If you've already paid, please send us the screenshot.`
}
export const absence = (s: Student, date: ISODate, hasCredit: boolean) =>
  `Namaste! We missed ${s.name} in class on ${shortDate(date)}. ${hasCredit ? 'You can make up this class in another batch. Reply with a day that suits you and we will book it.' : 'See you at the next class.'}`
export const cancelled = (b: Batch, date: ISODate, classCount: number) =>
  `Namaste! The ${b.level} class on ${shortDate(date)} at ${clock(b.time)} is cancelled. If this leaves your term short of ${classCount} classes, you can make it up in another batch. Sorry for the short notice.`
