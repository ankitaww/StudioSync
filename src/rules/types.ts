/** A calendar date with no time or zone: YYYY-MM-DD. */
export type ISODate = string
/** A calendar month: YYYY-MM. */
export type Month = string
export type Level = 'Beginners' | 'Intermediate' | 'Advanced'
export type PaymentMode = 'UPI' | 'Cash'
/** What a mid-month joiner pays: only the classes left, or the whole fee. */
export type JoinRule = 'part' | 'full'

export interface Settings {
  /** Whole rupees. */
  termFee: number
  classCount: number
  /** Whole rupees. */
  extraClassCharge: number
  joinRule: JoinRule
  /** Nothing before this month is billed or counted. */
  billingStartMonth: Month
  /** Months a credit stays usable after the month it was earned. null = never expires. */
  creditExpiryMonths: number | null
  /** Shown on receipts. */
  instituteName: string
  /** Only ever goes up, even through undo and restore. See keepReceiptCounter. */
  nextReceiptNo: number
}
/** openingBalance: whole rupees owed from before the app was used. openingCredits: compensation classes left from then. */
export interface Student { id: string; name: string; phone: string; joinDate: ISODate; openingBalance: number; openingCredits: number }
/** The weekdays a batch meets from a date on. days: 0 = Sunday … 6 = Saturday, two or more. */
export interface Schedule { from: ISODate; days: number[] }
/** schedules: in date order; each runs until the next one starts. Read them with daysOn. time: 24h HH:MM. */
export interface Batch { id: string; level: Level; schedules: Schedule[]; time: string; seats: number }
/** endDate is the last day in the batch. An ended last enrolment means the student has left. */
export interface Enrolment { id: string; studentId: string; batchId: string; startDate: ISODate; endDate: ISODate | null }
export interface Holiday { date: ISODate; name: string }
/** Only stored once something happens to a class; the timetable itself is generated. */
export interface Session { id: string; batchId: string; date: ISODate; status: 'scheduled' | 'cancelled'; marked: boolean }
/** The rules a student was billed under in one month, so later rule changes leave it alone. */
export interface Term { studentId: string; billingMonth: Month; fee: number; classCount: number; extraClassCharge: number; joinRule: JoinRule }
/** amount: whole rupees. A voided payment stays on record but counts in no total. */
export interface Payment {
  id: string; studentId: string; amount: number; mode: PaymentMode; paidOn: ISODate
  /** Unique and never reused, so numbers can have gaps. */
  receiptNo: number
  voidedOn: ISODate | null
  voidReason: string
}
export interface Attendance {
  sessionId: string
  studentId: string
  kind: 'regular' | 'visit'
  status: 'present' | 'absent'
  /** The credit a visit uses. null on a visit means an extra class. */
  creditKey: string | null
}

export type Category = 'Costume' | 'Jewellery' | 'Other'
/** quantity: pieces owned. note: size or anything else worth knowing. replacementCost: whole rupees for one piece. */
export interface Item { id: string; name: string; category: Category; quantity: number; note: string; replacementCost: number | null; retired: boolean }
/** Pieces of one item lent to one student. eventName can be blank. */
export interface Loan { id: string; itemId: string; studentId: string; quantity: number; lentOn: ISODate; dueOn: ISODate; eventName: string }
export type Condition = 'good' | 'damaged' | 'lost'
/**
 * Pieces that came back, or are known not to be coming. resolvedOn: when damaged or lost pieces were fixed or
 * found, or were written off, which also lowers the quantity owned.
 */
export interface LoanReturn { id: string; loanId: string; quantity: number; returnedOn: ISODate; condition: Condition; note: string; resolvedOn: ISODate | null; writtenOff: boolean }
/** For something damaged or lost. Part of what the student owes, and never part of the fee. A cancelled one counts in no total. */
export interface Fine { id: string; returnId: string; amount: number; chargedOn: ISODate; cancelledOn: ISODate | null; cancelReason: string }

export interface StudioData {
  settings: Settings
  students: Student[]
  batches: Batch[]
  enrolments: Enrolment[]
  holidays: Holiday[]
  sessions: Session[]
  terms: Term[]
  payments: Payment[]
  attendance: Attendance[]
  items: Item[]
  loans: Loan[]
  loanReturns: LoanReturn[]
  fines: Fine[]
}
