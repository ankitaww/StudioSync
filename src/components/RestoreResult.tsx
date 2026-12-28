import type { Comparison } from '../data/compare'
import { rupees } from '../format'

/** How the restored records compare with the file. null if they couldn't be read back. */
export function RestoreResult({ result, onDone }: { result: Comparison | null; onDone: () => void }) {
  return (
    <div className="stk">
      {!result ? <p className="red" role="alert">The backup was saved, but it couldn’t be read back to check it. Look through the records once you’re connected.</p>
        : result.same ? <p role="status"><b>Everything matches the file.</b></p>
        : <p className="red" role="alert">The saved records don’t match the file. Keep the file, and don’t rely on these records yet.</p>}
      {result && <div>
        <div className="kid"><span className="n mut">Up to today</span><b className="num">In the file</b><b className="num">Saved</b></div>
        {result.figures.map((f) => {
          const show = (n: number) => (f.rupees ? rupees(n) : n)
          return <div className="kid" key={f.name}><span className="n">{f.name}</span><b className="num">{show(f.file)}</b><b className={f.file === f.saved ? 'num' : 'num red'}>{show(f.saved)}</b></div>
        })}
      </div>}
      <button className="main" onClick={onDone}>Done</button>
    </div>
  )
}
