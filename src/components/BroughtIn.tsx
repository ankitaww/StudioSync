import { MAX_OPENING_CREDITS } from '../data/validate'

interface Props { owed: string; credits: string; onOwed: (text: string) => void; onCredits: (text: string) => void }

/** What a student brings from before the app was used. */
export function BroughtIn({ owed, credits, onOwed, onCredits }: Props) {
  return (
    <>
      <label>Amount already owed (₹)<input type="number" min="0" step="1" inputMode="numeric" required value={owed} onChange={(e) => onOwed(e.target.value)} /></label>
      <label>Compensation classes left<input type="number" min="0" max={MAX_OPENING_CREDITS} step="1" inputMode="numeric" required value={credits} onChange={(e) => onCredits(e.target.value)} /></label>
      <p className="mut" style={{ fontSize: 14 }}>Both are from before you started using this app. Leave them at 0 for a new student.</p>
    </>
  )
}
