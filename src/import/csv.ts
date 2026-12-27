/** Reads CSV text into rows, with quoted cells, either line ending, and commas or semicolons. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '')
  const heading = clean.slice(0, clean.search(/[\r\n]|$/))
  const comma = heading.includes(';') && !heading.includes(',') ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]!
    if (quoted) {
      if (c !== '"') cell += c
      else if (clean[i + 1] === '"') { cell += '"'; i++ } else quoted = false
    } else if (c === '"' && cell === '') quoted = true
    else if (c === comma) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && clean[i + 1] === '\n') i++
      row.push(cell); rows.push(row)
      row = []; cell = ''
    } else cell += c
  }
  if (quoted) throw new Error('This file has a quote mark that never closes.')
  if (cell || row.length) rows.push([...row, cell])
  return rows
}
