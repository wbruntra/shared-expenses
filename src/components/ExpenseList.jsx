import { useState } from 'preact/hooks'
import { FiCopy, FiEdit2, FiPlus, FiTrash2, FiX } from 'react-icons/fi'
import { formatCurrency } from '../lib/data.js'
import { useMediaQuery } from '../lib/use-media-query.js'
import { ExpenseForm } from './ExpenseForm.jsx'

export function ExpenseList({ data, onChange }) {
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [duplicatingExpense, setDuplicatingExpense] = useState(null)
  const [selectedExpenseIds, setSelectedExpenseIds] = useState(() => new Set())
  const isMobile = useMediaQuery('(max-width: 600px)')
  const peopleById = Object.fromEntries(data.people.map((p) => [p.id, p]))

  const sortedExpenses = [...data.expenses].sort(
    (a, b) => new Date(b.date) - new Date(a.date)
  )
  const selectedExpenses = sortedExpenses.filter((expense) =>
    selectedExpenseIds.has(expense.id)
  )
  const selectedTotal = selectedExpenses.reduce(
    (total, expense) => total + (Number(expense.amount) || 0),
    0
  )
  const paidByTotals = selectedExpenses.reduce((totals, expense) => {
    const amount = Number(expense.amount) || 0
    totals[expense.paidBy] = (totals[expense.paidBy] || 0) + amount
    return totals
  }, {})
  const owedTotals = selectedExpenses.reduce((totals, expense) => {
    for (const [personId, share] of Object.entries(expense.split)) {
      totals[personId] = (totals[personId] || 0) + (Number(share) || 0)
    }
    return totals
  }, {})

  function toggleExpenseSelection(id) {
    setSelectedExpenseIds((current) => {
      const next = new Set(current)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  function handleSave(expense) {
    if (editingId) {
      onChange({
        ...data,
        expenses: data.expenses.map((e) => (e.id === editingId ? expense : e)),
      })
      setEditingId(null)
    } else {
      onChange({
        ...data,
        expenses: [...data.expenses, expense],
      })
    }
    setDuplicatingExpense(null)
    setShowForm(false)
  }

  function handleDelete(id) {
    if (window.confirm('Delete this expense?')) {
      onChange({
        ...data,
        expenses: data.expenses.filter((e) => e.id !== id),
      })
      setSelectedExpenseIds((current) => {
        const next = new Set(current)
        next.delete(id)
        return next
      })
    }
  }

  function handleEdit(expense) {
    setEditingId(expense.id)
    setDuplicatingExpense(null)
    setShowForm(true)
  }

  function handleDuplicate(expense) {
    setEditingId(null)
    setDuplicatingExpense(expense)
    setShowForm(true)
  }

  function handleCancel() {
    setShowForm(false)
    setEditingId(null)
    setDuplicatingExpense(null)
  }

  function formatShares(split) {
    return Object.entries(split)
      .map(
        ([id, amount]) => `${peopleById[id]?.name}: ${formatCurrency(amount)}`
      )
      .join(', ')
  }

  return (
    <section class="panel">
      <div class="panel-header">
        <h2>Expenses</h2>
        {!showForm && (
          <button
            type="button"
            class="icon-button"
            onClick={() => {
              setEditingId(null)
              setDuplicatingExpense(null)
              setShowForm(true)
            }}
            aria-label="Add expense"
            title="Add expense"
          >
            <FiPlus />
          </button>
        )}
      </div>

      {showForm && (
        <ExpenseForm
          data={data}
          expense={
            editingId
              ? data.expenses.find((e) => e.id === editingId)
              : undefined
          }
          initialData={duplicatingExpense || undefined}
          onSave={handleSave}
          onCancel={handleCancel}
        />
      )}

      {sortedExpenses.length === 0 ? (
        <p class="empty">No expenses yet.</p>
      ) : isMobile ? (
        <ul class="card-list">
          {sortedExpenses.map((expense) => (
            <li key={expense.id} class="card expense-card">
              <div class="card-header">
                <span class="card-title">{expense.description}</span>
                <span class="card-amount">{formatCurrency(expense.amount)}</span>
              </div>
              <div class="card-meta">
                <span>{expense.date}</span>
                <span>·</span>
                <span>Paid by {peopleById[expense.paidBy]?.name}</span>
              </div>
              <div class="card-shares">{formatShares(expense.split)}</div>
              <div class="card-actions">
                <button
                  type="button"
                  class="icon-button secondary"
                  onClick={() => handleEdit(expense)}
                  aria-label="Edit"
                  title="Edit"
                >
                  <FiEdit2 />
                </button>
                <button
                  type="button"
                  class="icon-button secondary"
                  onClick={() => handleDuplicate(expense)}
                  aria-label="Duplicate"
                  title="Duplicate"
                >
                  <FiCopy />
                </button>
                <button
                  type="button"
                  class="icon-button danger"
                  onClick={() => handleDelete(expense.id)}
                  aria-label="Delete"
                  title="Delete"
                >
                  <FiTrash2 />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div class="expense-selection-layout">
          <div class="table-wrap">
            <table class="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Paid by</th>
                <th class="numeric">Amount</th>
                <th>Shares</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sortedExpenses.map((expense) => (
                <tr
                  key={expense.id}
                  class={selectedExpenseIds.has(expense.id) ? 'selected' : ''}
                  aria-selected={selectedExpenseIds.has(expense.id)}
                >
                  <td>{expense.date}</td>
                  <td>{expense.description}</td>
                  <td>{peopleById[expense.paidBy]?.name}</td>
                  <td class="numeric">
                    <button
                      type="button"
                      class="expense-amount-select"
                      onClick={() => toggleExpenseSelection(expense.id)}
                      aria-pressed={selectedExpenseIds.has(expense.id)}
                      aria-label={`${selectedExpenseIds.has(expense.id) ? 'Deselect' : 'Select'} ${expense.description}`}
                      title={`${selectedExpenseIds.has(expense.id) ? 'Deselect' : 'Select'} expense`}
                    >
                      {formatCurrency(expense.amount)}
                    </button>
                  </td>
                  <td class="shares">{formatShares(expense.split)}</td>
                  <td class="actions" onClick={(event) => event.stopPropagation()}>
                    <button
                      type="button"
                      class="icon-button secondary"
                      onClick={() => handleEdit(expense)}
                      aria-label="Edit"
                      title="Edit"
                    >
                      <FiEdit2 />
                    </button>
                    <button
                      type="button"
                      class="icon-button secondary"
                      onClick={() => handleDuplicate(expense)}
                      aria-label="Duplicate"
                      title="Duplicate"
                    >
                      <FiCopy />
                    </button>
                    <button
                      type="button"
                      class="icon-button danger"
                      onClick={() => handleDelete(expense.id)}
                      aria-label="Delete"
                      title="Delete"
                    >
                      <FiTrash2 />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>

          {selectedExpenses.length > 0 && (
            <aside class="expense-selection-summary" aria-live="polite">
              <div class="expense-selection-summary-header">
                <div>
                  <p class="expense-selection-summary-kicker">
                    {selectedExpenses.length} {selectedExpenses.length === 1 ? 'expense' : 'expenses'} selected
                  </p>
                  <h3>Selection summary</h3>
                </div>
                <button
                  type="button"
                  class="icon-button secondary"
                  onClick={() => setSelectedExpenseIds(new Set())}
                  aria-label="Clear selected expenses"
                  title="Clear selection"
                >
                  <FiX />
                </button>
              </div>

              <div class="expense-summary-total">
                <span>Total paid</span>
                <strong>{formatCurrency(selectedTotal)}</strong>
              </div>

              <SummaryList
                title="Paid by"
                totals={paidByTotals}
                peopleById={peopleById}
              />
              <SummaryList
                title="Each person owes"
                totals={owedTotals}
                peopleById={peopleById}
              />
            </aside>
          )}
        </div>
      )}
    </section>
  )
}

function SummaryList({ title, totals, peopleById }) {
  return (
    <div class="expense-summary-section">
      <h4>{title}</h4>
      <ul class="expense-summary-list">
        {Object.entries(totals)
          .filter(([, amount]) => amount !== 0)
          .map(([personId, amount]) => (
            <li key={personId}>
              <span>{peopleById[personId]?.name || 'Unknown person'}</span>
              <strong>{formatCurrency(amount)}</strong>
            </li>
          ))}
      </ul>
    </div>
  )
}
