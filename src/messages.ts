import { clock, monthTitle, rupees, shortDate } from './format'
import { monthName, type Batch, type ISODate, type Ledger, type LoanState, type Student } from './rules'

export const feeReminder = (s: Student, l: Ledger) => {
  const fees = l.balance - l.finesDue
  if (l.finesDue > 0) return `Namaste! A gentle reminder that ${s.name} has ${rupees(l.balance)} pending: ${fees > 0 ? `${rupees(fees)} in fees and ` : ''}a fine of ${rupees(l.finesDue)} for items that were damaged or lost${l.received ? ` (${rupees(l.received)} received, thank you)` : ''}. You can pay by UPI or in cash at class. If you've already paid, please send us the screenshot.`
  const what = l.opening > 0 ? (l.charge > 0 ? `fees up to ${monthTitle(l.month)} have` : 'fees have') : `${monthName(l.month)} fee has`
  return `Namaste! A gentle reminder that ${s.name}'s ${what} ${rupees(l.balance)} pending${l.received ? ` (${rupees(l.received)} received, thank you)` : ''}. You can pay by UPI or in cash at class. If you've already paid, please send us the screenshot.`
}
export const absence = (s: Student, date: ISODate, hasCredit: boolean) =>
  `Namaste! We missed ${s.name} in class on ${shortDate(date)}. ${hasCredit ? 'You can make up this class in another batch. Reply with a day that suits you and we will book it.' : 'See you at the next class.'}`
export const cancelled = (b: Batch, date: ISODate, classCount: number) =>
  `Namaste! The ${b.level} class on ${shortDate(date)} at ${clock(b.time)} is cancelled. If this leaves your term short of ${classCount} classes, you can make it up in another batch. Sorry for the short notice.`

const list = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] ?? '')
export const itemsGiven = (s: Student, items: { name: string; quantity: number }[], eventName: string, dueOn: ISODate) =>
  `Namaste! ${s.name} has borrowed ${list(items.map((i) => `${i.quantity} × ${i.name}`))}${eventName.trim() ? ` for ${eventName.trim()}` : ''}. Please return ${items.length > 1 || items.some((i) => i.quantity > 1) ? 'everything' : 'it'} by ${shortDate(dueOn)}. Thank you!`
/** Everything a student still has. The wording changes once something is past its date. */
export const itemReminder = (s: Student, loans: LoanState[], today: ISODate) => {
  const lines = loans.map((l) => `• ${l.out} × ${l.item.name}, ${l.overdue ? `was due ${shortDate(l.loan.dueOn)}` : l.loan.dueOn === today ? 'due today' : `due ${shortDate(l.loan.dueOn)}`}`).join('\n')
  return loans.some((l) => l.overdue)
    ? `Namaste! ${s.name} still has these from us:\n${lines}\nPlease send back what is past its date at the next class. If anything is damaged or missing, just let us know. Thank you!`
    : `Namaste! A gentle reminder that ${s.name} has these from us:\n${lines}\nPlease return them by the date shown. Thank you!`
}
