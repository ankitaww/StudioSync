import { useRef, useState, type ReactNode } from 'react'

/** A message to copy, with room for other buttons beside Copy. */
export function CopyText({ text, children }: { text: string; children?: ReactNode }) {
  const note = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState('Copy message')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setLabel('Copied')
    } catch {
      if (note.current) getSelection()?.selectAllChildren(note.current)
      setLabel('Selected, copy it now')
    }
  }
  return <>
    <div className="note" ref={note}>{text}</div>
    <div className="row"><button className="main" onClick={() => void copy()}>{label}</button>{children}</div>
  </>
}
