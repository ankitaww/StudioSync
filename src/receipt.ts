import { longDate, rupees } from './format'
import type { Book, Payment } from './rules'

export interface Receipt { institute: string; number: number; rows: [string, string][]; amount: string }

export function receiptOf(book: Book, p: Payment): Receipt {
  const left = book.balanceAfter(p)
  return {
    institute: book.settings.instituteName, number: p.receiptNo, amount: rupees(p.amount),
    rows: [
      ['Date', `${longDate(p.paidOn)} ${p.paidOn.slice(0, 4)}`],
      ['Student', book.student(p.studentId).name],
      ['Paid by', p.mode],
      left < 0 ? ['Paid ahead', rupees(-left)] : ['Balance left', rupees(left)],
    ],
  }
}

export const receiptText = (r: Receipt) => [r.institute, `Payment receipt No. ${r.number}`, `Amount: ${r.amount}`, ...r.rows.map(([k, v]) => `${k}: ${v}`)].join('\n')

const WIDTH = 1080
const PAD = 80

/** Draws the receipt as a PNG, always black on white so it reads the same on any phone. */
export async function receiptImage(r: Receipt): Promise<Blob> {
  const font = (weight: number, size: number) => `${weight} ${size}px Archivo, "Helvetica Neue", Arial, sans-serif`
  await Promise.all([400, 650, 850].map((w) => document.fonts.load(font(w, 40)))).catch(() => undefined)
  const canvas = document.createElement('canvas')
  const c = canvas.getContext('2d')
  if (!c) throw new Error('This browser can’t draw the receipt.')
  const wrap = (text: string, width: number) => {
    const lines: string[] = []
    let line = ''
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word
      if (line && c.measureText(next).width > width) { lines.push(line); line = word } else line = next
    }
    return [...lines, line]
  }
  c.font = font(850, 60)
  const name = wrap(r.institute, WIDTH - PAD * 2)
  c.font = font(650, 40)
  const rows = r.rows.map(([k, v]) => [k, wrap(v, 560)] as const)
  const top = 120 + name.length * 70 + 60
  canvas.width = WIDTH
  canvas.height = top + 300 + rows.reduce((h, [, v]) => h + 60 + v.length * 50, 0) + 40

  c.fillStyle = '#fff'
  c.fillRect(0, 0, WIDTH, canvas.height)
  c.fillStyle = '#c40f2c'
  c.fillRect(0, 0, WIDTH, top)
  c.fillStyle = '#fff'
  c.textBaseline = 'alphabetic'
  c.font = font(850, 60)
  name.forEach((line, i) => c.fillText(line, PAD, 130 + i * 70))
  c.font = font(650, 38)
  c.fillText(`Payment receipt No. ${r.number}`, PAD, top - 50)
  c.fillStyle = '#16110f'
  c.font = font(850, 130)
  c.fillText(r.amount, PAD, top + 190)
  let y = top + 270
  for (const [label, lines] of rows) {
    c.fillStyle = '#d9d3d2'
    c.fillRect(PAD, y, WIDTH - PAD * 2, 2)
    c.fillStyle = '#645b59'
    c.font = font(400, 40)
    c.fillText(label, PAD, y + 65)
    c.fillStyle = '#16110f'
    c.font = font(650, 40)
    c.textAlign = 'right'
    lines.forEach((line, i) => c.fillText(line, WIDTH - PAD, y + 65 + i * 50))
    c.textAlign = 'left'
    y += 60 + lines.length * 50
  }
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('This browser can’t draw the receipt.'))), 'image/png'))
}
