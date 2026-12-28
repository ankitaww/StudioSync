import { chargeFine, lend, returnPieces, type Item, type StudioData } from '../rules'
import { seed, SEED_TODAY } from './seed'

const ITEMS: [string, Item['category'], number, string, number | null][] = [
  ['Red silk costume', 'Costume', 8, 'Size 30 to 34', 2500],
  ['Green practice saree', 'Costume', 6, '', 900],
  ['Temple jewellery set', 'Jewellery', 5, 'Seven pieces in a red box', 1800],
  ['Ankle bells', 'Jewellery', 12, 'Pairs', 700],
  ['Waist belt', 'Jewellery', 4, '', null],
  ['Hand fan', 'Other', 10, '', 150],
]
const EVENT = 'Annual day'

/** The sample students, with items on time, late, part returned, damaged and lost. Kept out of `seed` so its figures stay as they were. */
export function sample(): StudioData {
  let d = seed()
  d = { ...d, items: ITEMS.map(([name, category, quantity, note, replacementCost], i) => ({ id: `i${i + 1}`, name, category, quantity, note, replacementCost, retired: i === 4 })) }
  const id = (name: string) => d.students.find((s) => s.name === name)!.id
  let n = 0
  const give = (lentOn: string, dueOn: string, rows: [string, string, number][], eventName = EVENT) => {
    d = lend({ ...d, items: d.items.map((i) => ({ ...i, retired: false })) }, SEED_TODAY, rows.map(([who, itemId, quantity]) => ({ id: `l${++n}`, itemId, studentId: id(who), quantity })), { lentOn, dueOn, eventName })
  }
  give('2026-12-20', '2026-12-30', [['Meera T', 'i1', 1], ['Meera T', 'i3', 1], ['Lakshmi N', 'i5', 2]])
  give('2027-01-02', '2027-01-10', [['Diya K', 'i1', 1], ['Diya K', 'i4', 2], ['Kavya J', 'i3', 1], ['Tara V', 'i2', 1]])
  give('2027-01-12', '2027-01-18', [['Ananya R', 'i4', 1], ['Ananya R', 'i6', 2]], '')
  give('2027-01-13', '2027-01-19', [['Sahana I', 'i2', 1]], '')
  give('2027-01-16', '2027-01-25', [['Myra F', 'i1', 2], ['Myra F', 'i6', 3], ['Eesha N', 'i3', 1]], 'Temple show')
  const back = (on: string, loanId: string, quantity: number, condition: 'good' | 'damaged' | 'lost' = 'good', note = '') => {
    d = returnPieces(d, SEED_TODAY, on, [{ id: `r${d.loanReturns.length + 1}`, loanId, quantity, condition, note, fine: null }])
  }
  back('2026-12-29', 'l1', 1)
  back('2027-01-05', 'l2', 1, 'damaged', 'Two beads missing')
  back('2026-12-30', 'l3', 2)
  back('2027-01-09', 'l5', 1)
  back('2027-01-12', 'l6', 1, 'lost', 'Left in the auto')
  d = chargeFine(d, SEED_TODAY, 'f1', 'r5', 1800)
  return { ...d, items: d.items.map((i) => ({ ...i, retired: i.id === 'i5' })) }
}
