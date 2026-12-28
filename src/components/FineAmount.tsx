import { rupees } from '../format'

/** A fine's amount. It never fills itself in: the replacement cost is only a button. */
export function FineAmount({ label, value, onChange, cost, quantity, required = false }: {
  label: string; value: string; onChange: (value: string) => void; cost: number | null; quantity: number; required?: boolean
}) {
  const full = (cost ?? 0) * quantity
  return (
    <div className="stk" style={{ gap: 8 }}>
      <label>{label}<input type="number" inputMode="numeric" min={required ? 1 : 0} step="1" required={required} value={value} onChange={(e) => onChange(e.target.value)} /></label>
      {full > 0 && <p><button type="button" onClick={() => onChange(String(full))}>Use replacement cost {rupees(full)}</button></p>}
    </div>
  )
}
