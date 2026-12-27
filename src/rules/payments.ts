import { addPayment } from './actions'
import type { ISODate, Payment, PaymentMode, StudioData } from './types'

export interface PaymentEntry { amount: number; mode: PaymentMode; paidOn: ISODate }

export const counts = (p: Payment) => p.voidedOn === null
/** Order payments were made in. Two on one day go by receipt number. */
export const byPaidOn = (a: Payment, b: Payment) => (a.paidOn < b.paidOn ? -1 : a.paidOn > b.paidOn ? 1 : a.receiptNo - b.receiptNo)

export function recordPayment(data: StudioData, today: ISODate, id: string, studentId: string, entry: PaymentEntry): StudioData {
  if (entry.paidOn > today) throw new Error('A payment can’t be dated in the future.')
  if (!(entry.amount >= 1)) throw new Error('Enter an amount of at least ₹1.')
  return addPayment(data, id, studentId, entry.amount, entry.mode, entry.paidOn)
}

/** Voids a payment and, if there is a correct version, records that in its place under a new number. */
export function correctPayment(data: StudioData, today: ISODate, paymentId: string, reason: string, replacement: ({ id: string } & PaymentEntry) | null): StudioData {
  const old = data.payments.find((p) => p.id === paymentId)
  if (!old || !counts(old)) throw new Error('This payment is already voided.')
  if (!reason.trim()) throw new Error('Say why this payment is being voided.')
  const voided = { ...data, payments: data.payments.map((p) => (p.id === paymentId ? { ...p, voidedOn: today, voidReason: reason.trim() } : p)) }
  return replacement ? recordPayment(voided, today, replacement.id, old.studentId, replacement) : voided
}

export const setInstituteName = (data: StudioData, name: string): StudioData => ({ ...data, settings: { ...data.settings, instituteName: name.trim() } })

/** Stops the receipt counter going back when older records return, so no number is given out twice. */
export const keepReceiptCounter = (data: StudioData, issued: number): StudioData =>
  data.settings.nextReceiptNo >= issued ? data : { ...data, settings: { ...data.settings, nextReceiptNo: issued } }
