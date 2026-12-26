import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { ToastBox } from './ToastBox'

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  // Layout effect: closing before removal hands focus back to the button that opened it.
  useLayoutEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
    return () => el?.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="row flat" style={{ alignItems: 'start', marginBottom: 16 }}>
        <h2 className="sp">{title}</h2>
        <button aria-label="Close" onClick={onClose}>✕</button>
      </div>
      {children}
      <ToastBox />
    </dialog>
  )
}
