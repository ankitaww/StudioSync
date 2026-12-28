import { addDays, maxOf, monthOf } from './dates'
import type { Condition, Fine, ISODate, Item, Loan, LoanReturn, Student, StudioData } from './types'

/** A return whose pieces can't be lent again yet. */
export const isUnusable = (r: LoanReturn) => r.condition !== 'good' && r.resolvedOn === null
export const isActiveFine = (f: Fine) => f.cancelledOn === null

const whole = (n: number, min: number) => Number.isSafeInteger(n) && n >= min
const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]))
const groupBy = <T,>(rows: T[], key: (row: T) => string) => {
  const map = new Map<string, T[]>()
  for (const row of rows) map.set(key(row), [...(map.get(key(row)) ?? []), row])
  return map
}
const pieces = (rows: { quantity: number }[]) => rows.reduce((sum, r) => sum + r.quantity, 0)
export const dayCount = (from: ISODate, to: ISODate) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

export interface LoanState {
  loan: Loan
  item: Item
  student: Student
  returns: LoanReturn[]
  /** Pieces still with the student. */
  out: number
  /** The day the last piece came back or was reported lost. null while any is out. */
  closedOn: ISODate | null
  overdue: boolean
  /** Days past the due date: up to today while out, or up to the day it was closed. */
  daysLate: number
}
export interface Stock { owned: number; out: number; unusable: number; available: number }

/** Everything about lending, worked out from the records as they stood on a date. Nothing here is stored. */
export function createLending(data: StudioData, on: ISODate) {
  const items = byId(data.items)
  const students = byId(data.students)
  const returnsOf = groupBy(data.loanReturns.filter((r) => r.returnedOn <= on), (r) => r.loanId)
  const loans = data.loans.filter((l) => l.lentOn <= on).map((loan): LoanState => {
    const returns = [...(returnsOf.get(loan.id) ?? [])].sort((a, b) => (a.returnedOn < b.returnedOn ? -1 : a.returnedOn > b.returnedOn ? 1 : 0))
    const out = loan.quantity - pieces(returns)
    const closedOn = out > 0 ? null : returns.at(-1)!.returnedOn
    return { loan, item: items.get(loan.itemId)!, student: students.get(loan.studentId)!, returns, out, closedOn, overdue: out > 0 && loan.dueOn < on, daysLate: Math.max(0, dayCount(loan.dueOn, closedOn ?? on)) }
  })
  const byItem = groupBy(loans, (l) => l.loan.itemId)
  const byStudent = groupBy(loans, (l) => l.loan.studentId)
  const loanById = new Map(loans.map((l) => [l.loan.id, l]))
  const returnById = byId(data.loanReturns)
  const fineOn = new Map(data.fines.filter(isActiveFine).map((f) => [f.returnId, f]))

  const stock = (itemId: string): Stock => {
    const own = byItem.get(itemId) ?? []
    const owned = items.get(itemId)?.quantity ?? 0
    const out = own.reduce((sum, l) => sum + l.out, 0)
    const unusable = pieces(own.flatMap((l) => l.returns).filter(isUnusable))
    return { owned, out, unusable, available: owned - out - unusable }
  }
  const latest = (a: LoanState, b: LoanState) => (a.loan.dueOn < b.loan.dueOn ? -1 : a.loan.dueOn > b.loan.dueOn ? 1 : a.item.name.localeCompare(b.item.name))
  const openFor = (studentId: string) => (byStudent.get(studentId) ?? []).filter((l) => l.out > 0).sort(latest)
  const open = loans.filter((l) => l.out > 0)
  /** Everyone with something out, whoever is latest first. */
  const holders = [...new Set(open.map((l) => l.student))].map((student) => ({ student, loans: openFor(student.id) }))
    .sort((a, b) => (a.loans[0]!.loan.dueOn < b.loans[0]!.loan.dueOn ? -1 : a.loans[0]!.loan.dueOn > b.loans[0]!.loan.dueOn ? 1 : a.student.name.localeCompare(b.student.name)))
  return {
    on, loans, open, holders, stock, openFor, loan: (id: string) => loanById.get(id),
    piecesOut: open.reduce((sum, l) => sum + l.out, 0),
    piecesOverdue: open.filter((l) => l.overdue).reduce((sum, l) => sum + l.out, 0),
    /** Newest first. */
    loansOf: (itemId: string) => [...(byItem.get(itemId) ?? [])].sort((a, b) => (a.loan.lentOn < b.loan.lentOn ? 1 : a.loan.lentOn > b.loan.lentOn ? -1 : 0)),
    pastFor: (studentId: string) => (byStudent.get(studentId) ?? []).filter((l) => l.out === 0).sort((a, b) => (a.closedOn! < b.closedOn! ? 1 : -1)),
    cameBackLate: (studentId: string) => (byStudent.get(studentId) ?? []).filter((l) => l.out === 0 && l.daysLate > 0).length,
    /** The fine still standing for a return, if any. */
    fineFor: (returnId: string) => fineOn.get(returnId) ?? null,
    /** Due today or tomorrow. */
    dueSoon: (l: LoanState) => l.loan.dueOn === on || l.loan.dueOn === addDays(on, 1),
    finesOf: (studentId: string) => data.fines.flatMap((fine) => {
      const back = returnById.get(fine.returnId)
      const from = back && loanById.get(back.loanId)
      return back && from && from.student.id === studentId ? [{ fine, back, item: from.item }] : []
    }).sort((a, b) => (a.fine.chargedOn < b.fine.chargedOn ? 1 : -1)),
  }
}
export type Lending = ReturnType<typeof createLending>

/** Who owes each fine still standing. */
export function finesByStudent(data: StudioData): Map<string, Fine[]> {
  if (!data.fines.length) return new Map()
  const loans = byId(data.loans)
  const returns = byId(data.loanReturns)
  return groupBy(data.fines.filter(isActiveFine), (f) => loans.get(returns.get(f.returnId)?.loanId ?? '')?.studentId ?? '')
}

/** Checks that span rows. Run on every save, because an undo can bring pieces back out too. */
export function checkLending(data: StudioData): void {
  const items = byId(data.items)
  const loans = byId(data.loans)
  const returns = byId(data.loanReturns)
  const used = new Map<string, number>()
  const back = new Map<string, number>()
  const add = (map: Map<string, number>, key: string, n: number) => map.set(key, (map.get(key) ?? 0) + n)
  for (const r of data.loanReturns) {
    const loan = loans.get(r.loanId)
    if (!loan) throw new Error('A return points to a missing record')
    if (r.returnedOn < loan.lentOn) throw new Error('A return can’t be from before the item was lent.')
    add(back, loan.id, r.quantity)
    if (isUnusable(r)) add(used, loan.itemId, r.quantity)
  }
  for (const loan of data.loans) {
    const out = loan.quantity - (back.get(loan.id) ?? 0)
    if (out < 0) throw new Error('More pieces would be returned than are still out.')
    add(used, loan.itemId, out)
  }
  for (const [id, n] of used) {
    const item = items.get(id)
    if (item && n > item.quantity) throw new Error(`There aren’t enough of ${item.name}: ${item.quantity} owned, and ${n} would be out, damaged or lost.`)
  }
  for (const f of data.fines) {
    const r = returns.get(f.returnId)
    if (!r) throw new Error('A fine points to a missing record')
    if (r.condition === 'good') throw new Error('A fine is only for something damaged or lost.')
  }
}

// --- Items -----------------------------------------------------------------------------
export type ItemDetails = Pick<Item, 'name' | 'category' | 'quantity' | 'note' | 'replacementCost'>
const need = <T,>(row: T | undefined, what: string): T => {
  if (!row) throw new Error(`This ${what} is no longer there.`)
  return row
}
const checkDetails = (d: ItemDetails) => {
  if (!d.name.trim()) throw new Error('Give the item a name.')
  if (!whole(d.quantity, 0)) throw new Error('Quantity must be a whole number.')
  if (d.replacementCost !== null && !whole(d.replacementCost, 1)) throw new Error('Replacement cost must be in whole rupees.')
}
export function addItem(data: StudioData, id: string, details: ItemDetails): StudioData {
  checkDetails(details)
  if (details.quantity < 1) throw new Error('Add at least one piece.')
  return { ...data, items: [...data.items, { id, ...details, name: details.name.trim(), note: details.note.trim(), retired: false }] }
}
export function editItem(data: StudioData, today: ISODate, id: string, details: ItemDetails): StudioData {
  checkDetails(details)
  const { out, unusable } = createLending(data, today).stock(id)
  if (details.quantity < out + unusable) throw new Error(`${out} out and ${unusable} damaged or lost, so the quantity can’t go below ${out + unusable}.`)
  need(data.items.find((i) => i.id === id), 'item')
  return { ...data, items: data.items.map((i) => (i.id === id ? { ...i, ...details, name: details.name.trim(), note: details.note.trim() } : i)) }
}
/** A retired item can't be lent. Pieces already out can still come back. */
export const retireItem = (data: StudioData, id: string, retired: boolean): StudioData => ({ ...data, items: data.items.map((i) => (i.id === id ? { ...i, retired } : i)) })
export function removeItem(data: StudioData, id: string): StudioData {
  if (data.loans.some((l) => l.itemId === id)) throw new Error('This item has been lent, so it can be retired but not deleted.')
  return { ...data, items: data.items.filter((i) => i.id !== id) }
}

// --- Lending ---------------------------------------------------------------------------
export interface NewLoan { id: string; itemId: string; studentId: string; quantity: number }
export interface LendTerms { lentOn: ISODate; dueOn: ISODate; eventName: string }

/** Items that would run short, before anything is saved. */
export function shortages(data: StudioData, today: ISODate, loans: Omit<NewLoan, 'id'>[]) {
  const lending = createLending(data, today)
  return [...groupBy(loans, (l) => l.itemId)].flatMap(([itemId, rows]) => {
    const wanted = pieces(rows)
    const { available } = lending.stock(itemId)
    const item = data.items.find((i) => i.id === itemId)
    return item && wanted > available ? [{ item, wanted, available, short: wanted - available }] : []
  })
}

/** Lends everything or nothing. */
export function lend(data: StudioData, today: ISODate, loans: NewLoan[], { lentOn, dueOn, eventName }: LendTerms): StudioData {
  if (!loans.length) throw new Error('Choose at least one item for a student.')
  if (lentOn > today) throw new Error('The lending date can’t be in the future.')
  if (dueOn < lentOn) throw new Error('The due date can’t be before the lending date.')
  for (const l of loans) {
    if (!whole(l.quantity, 1)) throw new Error('Each quantity must be a whole number.')
    if (need(data.items.find((i) => i.id === l.itemId), 'item').retired) throw new Error('A retired item can’t be lent.')
    const student = need(data.students.find((s) => s.id === l.studentId), 'student')
    const last = data.enrolments.filter((e) => e.studentId === l.studentId).sort((a, b) => (a.startDate < b.startDate ? -1 : 1)).at(-1)
    if (last?.endDate && last.endDate <= today) throw new Error(`${student.name} has left, so nothing can be lent to them.`)
  }
  const [short] = shortages(data, today, loans)
  if (short) throw new Error(`Only ${Math.max(0, short.available)} of ${short.item.name} can be lent now, and ${short.wanted} are needed.`)
  return { ...data, loans: [...data.loans, ...loans.map((l) => ({ ...l, lentOn, dueOn, eventName: eventName.trim() }))] }
}

export function changeDue(data: StudioData, loanIds: string[], dueOn: ISODate): StudioData {
  const chosen = new Set(loanIds)
  if (data.loans.some((l) => chosen.has(l.id) && dueOn < l.lentOn)) throw new Error('The due date can’t be before the lending date.')
  return { ...data, loans: data.loans.map((l) => (chosen.has(l.id) ? { ...l, dueOn } : l)) }
}

// --- Returning -------------------------------------------------------------------------
export interface NewReturn { id: string; loanId: string; quantity: number; condition: Condition; note: string; fine: { id: string; amount: number } | null }

export function returnPieces(data: StudioData, today: ISODate, returnedOn: ISODate, rows: NewReturn[]): StudioData {
  if (!rows.length) throw new Error('Choose what came back.')
  if (returnedOn > today) throw new Error('A return can’t be dated in the future.')
  const loans = byId(data.loans)
  for (const r of rows) {
    if (!whole(r.quantity, 1)) throw new Error('Each quantity must be a whole number.')
    if (returnedOn < need(loans.get(r.loanId), 'loan').lentOn) throw new Error('A return can’t be from before the item was lent.')
  }
  const next = { ...data, loanReturns: [...data.loanReturns, ...rows.map(({ id, loanId, quantity, condition, note }): LoanReturn => ({ id, loanId, quantity, returnedOn, condition, note: note.trim(), resolvedOn: null, writtenOff: false }))] }
  checkLending(next)
  return rows.reduce((d, r) => (r.fine ? chargeFine(d, today, r.fine.id, r.id, r.fine.amount) : d), next)
}

/**
 * Damaged or lost pieces that are fixed, found or gone for good. Written-off pieces leave the
 * quantity owned. Doing only some of them splits the return in two; `restId` is for the new row.
 */
export function resolveReturn(data: StudioData, today: ISODate, returnId: string, quantity: number, on: ISODate, writtenOff: boolean, restId: string): StudioData {
  const row = need(data.loanReturns.find((r) => r.id === returnId), 'return')
  if (!isUnusable(row)) throw new Error('This has already been put right.')
  if (!whole(quantity, 1) || quantity > row.quantity) throw new Error(`Choose between 1 and ${row.quantity}.`)
  if (on > today) throw new Error('This date can’t be in the future.')
  if (on < row.returnedOn) throw new Error('This date can’t be before the return.')
  const done = { ...row, quantity, resolvedOn: on, writtenOff }
  // A fine stays with the pieces that still aren't right.
  const rows = quantity === row.quantity ? [done] : [{ ...row, quantity: row.quantity - quantity }, { ...done, id: restId }]
  const itemId = data.loans.find((l) => l.id === row.loanId)!.itemId
  return {
    ...data, loanReturns: data.loanReturns.flatMap((r) => (r.id === returnId ? rows : [r])),
    items: writtenOff ? data.items.map((i) => (i.id === itemId ? { ...i, quantity: i.quantity - quantity } : i)) : data.items,
  }
}

// --- Fines -----------------------------------------------------------------------------
export function chargeFine(data: StudioData, today: ISODate, id: string, returnId: string, amount: number): StudioData {
  const row = need(data.loanReturns.find((r) => r.id === returnId), 'return')
  if (row.condition === 'good') throw new Error('A fine is only for something damaged or lost.')
  if (!whole(amount, 1)) throw new Error('A fine must be in whole rupees, at least ₹1.')
  if (data.fines.some((f) => f.returnId === returnId && isActiveFine(f))) throw new Error('There is already a fine for this. Cancel it first.')
  return { ...data, fines: [...data.fines, { id, returnId, amount, chargedOn: today, cancelledOn: null, cancelReason: '' }] }
}
/** The fine stays on record and stops counting. If it was paid, the money counts as paid ahead. */
export function cancelFine(data: StudioData, today: ISODate, id: string, reason: string): StudioData {
  const fine = need(data.fines.find((f) => f.id === id), 'fine')
  if (!isActiveFine(fine)) throw new Error('This fine is already cancelled.')
  if (!reason.trim()) throw new Error('Say why this fine is being cancelled.')
  return { ...data, fines: data.fines.map((f) => (f.id === id ? { ...f, cancelledOn: maxOf(today, f.chargedOn), cancelReason: reason.trim() } : f)) }
}

/** Fines charged in a month that still stand. */
export const finesIn = (fines: Fine[], test: (month: string) => boolean) => fines.filter((f) => test(monthOf(f.chargedOn))).reduce((sum, f) => sum + f.amount, 0)
