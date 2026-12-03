import { useEffect } from 'preact/hooks'
import { FiArrowLeft, FiPrinter } from 'react-icons/fi'
import { buildReport, todayString } from '../lib/report.js'
import './print.css'

export function PrintView({ data, onBack }) {
  const { name, total, people, settlements, expenses, payments, nameOf, money } = buildReport(data)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  // Browsers use the document title as the suggested PDF filename.
  useEffect(() => {
    const previous = document.title
    document.title = `${name} ${todayString()}`
    return () => {
      document.title = previous
    }
  }, [name])

  const shares = (split) =>
    Object.entries(split)
      .map(([id, amount]) => `${nameOf(id)} ${money(amount)}`)
      .join(', ')

  return (
    <div class="print-view">
      <div class="print-toolbar">
        <button type="button" class="secondary" onClick={onBack}>
          <FiArrowLeft /> Back
        </button>
        <button type="button" onClick={() => window.print()}>
          <FiPrinter /> Print / Save as PDF
        </button>
      </div>

      <article class="print-sheet">
        <h1>{name}</h1>
        <p class="print-meta">
          As of {todayString()} · Total spent {money(total)}
        </p>

        {people.length > 0 && (
          <>
            <h2>Balances</h2>
            <div class="print-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Person</th>
                    <th class="num">Paid</th>
                    <th class="num">Share</th>
                    <th class="num">Sent</th>
                    <th class="num">Received</th>
                    <th class="num">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((p) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td class="num">{money(p.paid)}</td>
                      <td class="num">{money(p.share)}</td>
                      <td class="num">{money(p.sent)}</td>
                      <td class="num">{money(p.received)}</td>
                      <td class="num">
                        <strong>{p.balance > 0 ? '+' : ''}{money(p.balance)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p class="print-meta">A positive balance is owed money; a negative balance owes money.</p>

            <h2>To settle up</h2>
            {settlements.length === 0 ? (
              <p>Everyone is settled up.</p>
            ) : (
              <ul>
                {settlements.map((s) => (
                  <li key={`${s.from}-${s.to}`}>
                    {nameOf(s.from)} pays {nameOf(s.to)} <strong>{money(s.amount)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        <h2>Expenses</h2>
        {expenses.length === 0 ? (
          <p>No expenses.</p>
        ) : (
          <div class="print-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Paid by</th>
                  <th class="num">Amount</th>
                  <th>Shares</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td class="date">{e.date}</td>
                    <td>
                      {e.description}
                      {e.tags?.length > 0 && <div class="print-tags">{e.tags.join(', ')}</div>}
                    </td>
                    <td>{e.paidBy ? nameOf(e.paidBy) : ''}</td>
                    <td class="num">{money(e.amount)}</td>
                    <td>{shares(e.split)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {payments.length > 0 && (
          <>
            <h2>Payments</h2>
            <div class="print-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>From</th>
                    <th>To</th>
                    <th class="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td class="date">{p.date}</td>
                      <td>{nameOf(p.from)}</td>
                      <td>{nameOf(p.to)}</td>
                      <td class="num">{money(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </article>
    </div>
  )
}
