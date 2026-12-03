import { calculateBalances, calculateSettlement } from './balances.js'
import { formatCurrency, normalizeCurrency, roundMoney } from './data.js'

// Local calendar date; toISOString() would give tomorrow or yesterday near midnight.
export function todayString(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function buildReport(data) {
  const names = Object.fromEntries(data.people.map((p) => [p.id, p.name]))
  const nameOf = (id) => names[id] || 'Unknown person'
  const byDate = (a, b) => String(a.date).localeCompare(String(b.date))
  const balances = calculateBalances(data)

  const people = data.people.map((person) => {
    let paid = 0
    let share = 0
    let sent = 0
    let received = 0
    for (const expense of data.expenses) {
      if (!expense.paidBy) continue
      if (expense.paidBy === person.id) paid += Number(expense.amount) || 0
      share += Number(expense.split[person.id]) || 0
    }
    for (const payment of data.payments) {
      if (payment.from === person.id) sent += Number(payment.amount) || 0
      if (payment.to === person.id) received += Number(payment.amount) || 0
    }
    return {
      id: person.id,
      name: person.name,
      paid: roundMoney(paid),
      share: roundMoney(share),
      sent: roundMoney(sent),
      received: roundMoney(received),
      balance: balances[person.id] || 0,
    }
  })

  return {
    name: data.name || 'Shared Expenses',
    total: roundMoney(data.expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0)),
    people,
    settlements: calculateSettlement(data),
    expenses: [...data.expenses].sort(byDate),
    payments: [...data.payments].sort(byDate),
    nameOf,
    money: (value) => formatCurrency(value, data.currency),
  }
}

export function buildSummaryText(data) {
  const { name, total, people, settlements, expenses, nameOf, money } = buildReport(data)
  const lines = [
    `${name} (as of ${todayString()})`,
    `Total spent: ${money(total)} across ${expenses.length} ${expenses.length === 1 ? 'expense' : 'expenses'}`,
  ]

  if (people.length > 0) {
    lines.push('', 'Balances:')
    for (const { name: person, balance } of people) {
      if (balance > 0) lines.push(`• ${person} is owed ${money(balance)}`)
      else if (balance < 0) lines.push(`• ${person} owes ${money(-balance)}`)
      else lines.push(`• ${person} is settled up`)
    }

    lines.push('', 'To settle up:')
    if (settlements.length === 0) lines.push('• Nothing to pay, everyone is settled up.')
    for (const s of settlements) {
      lines.push(`• ${nameOf(s.from)} pays ${nameOf(s.to)} ${money(s.amount)}`)
    }
  }

  return lines.join('\n')
}

// Spreadsheets run cells starting with these characters as formulas, and other
// group members can type anything into a name or description.
function textCell(value) {
  const text = String(value ?? '')
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
}

function csvField(value) {
  const text = typeof value === 'number' ? value.toFixed(2) : textCell(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

// One row per expense or payment, with a column for each person's share.
export function buildCsv(data) {
  const { expenses, payments, nameOf } = buildReport(data)
  const currency = normalizeCurrency(data.currency)

  const header = [
    'Type', 'Date', 'Description', 'Paid by', 'Paid to', 'Amount', 'Currency', 'Tags',
    ...data.people.map((p) => `Share: ${p.name}`),
  ]

  const expenseRows = expenses.map((e) => [
    'Expense', e.date, e.description, e.paidBy ? nameOf(e.paidBy) : '', '',
    Number(e.amount) || 0, currency, (e.tags ?? []).join('; '),
    ...data.people.map((p) => (p.id in e.split ? Number(e.split[p.id]) || 0 : '')),
  ])

  const paymentRows = payments.map((p) => [
    'Payment', p.date, '', nameOf(p.from), nameOf(p.to),
    Number(p.amount) || 0, currency, '',
    ...data.people.map(() => ''),
  ])

  const rows = [...expenseRows, ...paymentRows].sort((a, b) => String(a[1]).localeCompare(String(b[1])))
  return [header, ...rows].map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n'
}
