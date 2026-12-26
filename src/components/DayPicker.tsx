import { DAY_SHORT, WEEK } from '../rules'

export const DayPicker = ({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) => (
  <fieldset><legend>Days (two or more)</legend><div className="row">
    {WEEK.map((d) => (
      <label key={d} className="row" style={{ gap: 6, minHeight: 44 }}>
        <input type="checkbox" checked={days.includes(d)} onChange={(e) => onChange(WEEK.filter((x) => (x === d ? e.target.checked : days.includes(x))))} />{DAY_SHORT[d]}
      </label>
    ))}
  </div></fieldset>
)
