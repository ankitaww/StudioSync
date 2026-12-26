import type { Ledger } from '../rules'

export const TermStrip = ({ ledger }: { ledger: Ledger }) => (
  <span className="taal" aria-hidden="true">
    {Array.from({ length: ledger.entitlement }, (_, i) => <i key={i} className={ledger.slots[i]?.status ?? 'owed'} />)}
  </span>
)
