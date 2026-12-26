import { monthTitle } from '../format'
import { addMonths, type Month } from '../rules'

export function MonthNav({ month, min, max, onChange }: { month: Month; min: Month; max?: Month; onChange: (m: Month) => void }) {
  return (
    <div className="row flat months">
      <button className="ghost" aria-label="Previous month" disabled={month <= min} onClick={() => onChange(addMonths(month, -1))}>←</button>
      <b aria-live="polite">{monthTitle(month)}</b>
      <button className="ghost" aria-label="Next month" disabled={max !== undefined && month >= max} onClick={() => onChange(addMonths(month, 1))}>→</button>
    </div>
  )
}
