// Minimal RFC 4180 parser: quoted fields, escaped quotes, CRLF, embedded newlines.
export function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  const src = text.replace(/^﻿/, '')

  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      quoted = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      field = ''
      rows.push(row)
      row = []
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''))
}

// Robinhood card export: Date,Time,Cardholder,Amount,Points,Balance,Status,Type,Merchant,Description
// Returns { transactions, error }. Every data row is kept; callers decide what to import.
export function parseRobinhoodCsv(text) {
  const rows = parseCsv(text)
  if (rows.length === 0) return { transactions: [], error: 'The file is empty.' }

  const header = rows[0].map((h) => h.trim().toLowerCase())
  const col = Object.fromEntries(header.map((name, i) => [name, i]))
  const missing = ['date', 'amount', 'merchant'].filter((name) => !(name in col))
  if (missing.length > 0) {
    return {
      transactions: [],
      error: `This doesn't look like a Robinhood export (missing: ${missing.join(', ')}).`,
    }
  }

  const get = (row, name) => (name in col ? (row[col[name]] ?? '').trim() : '')

  const transactions = rows.slice(1).map((row, index) => {
    const merchant = get(row, 'merchant')
    return {
      key: index,
      date: get(row, 'date'),
      time: get(row, 'time'),
      amount: Number(get(row, 'amount')),
      status: get(row, 'status'),
      type: get(row, 'type'),
      merchant: merchant || get(row, 'description'),
      raw: get(row, 'description'),
    }
  })

  return { transactions, error: '' }
}
