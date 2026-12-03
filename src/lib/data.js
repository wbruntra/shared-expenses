export const STORAGE_KEY = 'shared-expenses-data'

export function createId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
}

export function createEmptyData() {
  return {
    people: [],
    expenses: [],
    payments: [],
    tagMeta: {},
    currency: DEFAULT_CURRENCY,
  }
}

export function createPerson(name) {
  return { id: createId(), name: name.trim() }
}

export function createExpense(values = {}) {
  return {
    id: createId(),
    description: '',
    amount: 0,
    date: new Date().toISOString().slice(0, 10),
    paidBy: '',
    split: {},
    tags: [],
    ...values,
  }
}

export function createPayment(values = {}) {
  return {
    id: createId(),
    from: '',
    to: '',
    amount: 0,
    date: new Date().toISOString().slice(0, 10),
    ...values,
  }
}

export function isPersonReferenced(data, personId) {
  return (
    data.expenses.some(
      (e) => e.paidBy === personId || Object.keys(e.split).includes(personId)
    ) || data.payments.some((p) => p.from === personId || p.to === personId)
  )
}

export function roundMoney(value) {
  return Math.round(value * 100) / 100
}

export const CURRENCIES = {
  USD: { symbol: '$', label: 'USD ($)' },
  EUR: { symbol: '€', label: 'EUR (€)' },
}

// Groups created before currencies existed were all in euros.
export const DEFAULT_CURRENCY = 'EUR'

export function normalizeCurrency(currency) {
  return currency in CURRENCIES ? currency : DEFAULT_CURRENCY
}

export function formatCurrency(value, currency = DEFAULT_CURRENCY) {
  const amount = Number(value)
  const text = Math.abs(amount).toFixed(2)
  return `${amount < 0 ? '-' : ''}${CURRENCIES[normalizeCurrency(currency)].symbol}${text}`
}

export function equalSplit(amount, personIds) {
  if (!personIds.length) return {}
  const base = roundMoney(amount / personIds.length)
  const split = Object.fromEntries(personIds.map((id) => [id, base]))
  // Distribute rounding remainder to the first person so sums match exactly.
  const currentTotal = Object.values(split).reduce((a, b) => a + b, 0)
  const diff = roundMoney(amount - currentTotal)
  if (diff !== 0 && personIds.length > 0) {
    split[personIds[0]] = roundMoney(split[personIds[0]] + diff)
  }
  return split
}

export const SUGGESTED_TAGS = ['utility', 'grocery', 'dining', 'vacation']

const TAG_PALETTE = [
  '#e07a5f',
  '#3d85c6',
  '#6aa84f',
  '#d9a21b',
  '#8e63ce',
  '#d9588c',
  '#2fa4a9',
  '#a1887f',
]

export function normalizeTag(tag) {
  return String(tag).trim().toLowerCase().replace(/\s+/g, ' ')
}

export function normalizeTags(tags) {
  if (!Array.isArray(tags)) return []
  return [...new Set(tags.map(normalizeTag).filter(Boolean))]
}

// Folds spelling variants of a tag onto one key, so "Eating Out", "eating-out"
// and "groceries"/"grocery" are treated as the same tag.
export function tagKey(tag) {
  let key = normalizeTag(tag).replace(/[^\p{L}\p{N}]/gu, '')
  if (key.length > 3) {
    if (key.endsWith('ies')) key = `${key.slice(0, -3)}y`
    else if (key.endsWith('sses') || key.endsWith('xes') || key.endsWith('ches') || key.endsWith('shes')) key = key.slice(0, -2)
    else if (key.endsWith('s') && !key.endsWith('ss')) key = key.slice(0, -1)
  }
  return key
}

function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const temp = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = temp
    }
  }
  return row[b.length]
}

export function collectTagCounts(expenses) {
  const counts = {}
  for (const expense of expenses) {
    for (const tag of expense.tags ?? []) counts[tag] = (counts[tag] || 0) + 1
  }
  return counts
}

// Returns the existing tag equivalent to `input`, or the normalized input.
export function canonicalTag(input, knownTags) {
  const tag = normalizeTag(input)
  const key = tagKey(tag)
  if (!key) return ''
  return knownTags.find((known) => known === tag) ||
    knownTags.find((known) => tagKey(known) === key) ||
    tag
}

// Ranks known tags against what the user has typed. Lower rank is better.
export function rankTagSuggestions(query, counts, limit = 6) {
  const q = normalizeTag(query)
  const qKey = tagKey(q)
  const results = []
  for (const [tag, count] of Object.entries(counts)) {
    const key = tagKey(tag)
    let rank
    if (!q) rank = 5
    else if (key === qKey) rank = 0
    else if (tag.startsWith(q) || key.startsWith(qKey)) rank = 1
    else if (tag.split(' ').some((word) => word.startsWith(q))) rank = 2
    else if (tag.includes(q)) rank = 3
    else if (
      qKey.length >= 4 &&
      editDistance(key, qKey) <= (qKey.length >= 7 ? 2 : 1)
    ) rank = 4
    else continue
    results.push({ tag, count, rank })
  }
  results.sort((a, b) => a.rank - b.rank || b.count - a.count || a.tag.localeCompare(b.tag))
  return results.slice(0, limit)
}

export function collectTags(expenses) {
  const tags = new Set()
  for (const expense of expenses) {
    for (const tag of expense.tags ?? []) tags.add(tag)
  }
  return [...tags].sort()
}

export function normalizeTagMeta(tagMeta) {
  if (!tagMeta || typeof tagMeta !== 'object' || Array.isArray(tagMeta)) return {}
  const result = {}
  for (const [tag, meta] of Object.entries(tagMeta)) {
    if (typeof meta?.color === 'string' && /^#[0-9a-f]{6}$/i.test(meta.color)) {
      result[tag] = { color: meta.color }
    }
  }
  return result
}

export function tagColor(tagMeta, tag) {
  const custom = tagMeta?.[tag]?.color
  if (custom) return custom
  let hash = 0
  for (const char of tag) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return TAG_PALETTE[hash % TAG_PALETTE.length]
}
