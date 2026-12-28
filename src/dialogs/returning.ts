import { newId } from '../format'
import type { NewReturn } from '../rules'

/** What is typed for one loan in the return form. */
export interface Entry { on: boolean; good: string; damaged: string; lost: string; note: string; damageFine: string; lossFine: string }

/** Everything back in good condition, and no fine. */
export const startEntry = (out: number): Entry => ({ on: false, good: String(out), damaged: '0', lost: '0', note: '', damageFine: '', lossFine: '' })

/** A row for each condition. There is only a fine where someone entered one. */
export function returnRows(loanId: string, e: Entry): NewReturn[] {
  const part = (quantity: string, condition: NewReturn['condition'], fine: string): NewReturn[] => (+quantity ? [{
    id: newId(), loanId, quantity: +quantity, condition, note: condition === 'good' ? '' : e.note, fine: +fine > 0 ? { id: newId(), amount: +fine } : null,
  }] : [])
  return [...part(e.good, 'good', ''), ...part(e.damaged, 'damaged', e.damageFine), ...part(e.lost, 'lost', e.lossFine)]
}
