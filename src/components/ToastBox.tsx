import { useEffect } from 'react'
import { useApp } from '../state/context'

/** The message after a change, with undo. Drawn inside the dialog while one is open. */
export function ToastBox() {
  const { toast, store } = useApp()
  const id = toast?.id
  useEffect(() => {
    if (id === undefined) return
    const timer = setTimeout(() => store.dismiss(id), 6000)
    return () => clearTimeout(timer)
  }, [id, store])
  return (
    <div role="status">
      {toast && <div className="toast"><span>{toast.text}</span>{toast.canUndo && <button onClick={store.undo}>Undo</button>}</div>}
    </div>
  )
}
