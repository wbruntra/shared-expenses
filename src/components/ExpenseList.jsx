import { useEffect, useRef, useState } from 'preact/hooks'
import { FiCopy, FiEdit2, FiPlus, FiTrash2, FiX, FiDroplet, FiUpload } from 'react-icons/fi'
import { collectTags, formatCurrency } from '../lib/data.js'
import { useMediaQuery } from '../lib/use-media-query.js'
import { ExpenseForm } from './ExpenseForm.jsx'
import { ExpenseImporter } from './ExpenseImporter.jsx'
import { TagChip } from './TagChip.jsx'
import { TagManager } from './TagManager.jsx'

export function ExpenseList({ data, onChange }) {
  const money = (value) => formatCurrency(value, data.currency)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [duplicatingExpense, setDuplicatingExpense] = useState(null)
  const [selectedExpenseIds, setSelectedExpenseIds] = useState(() => new Set())
  const [filterTags, setFilterTags] = useState(() => new Set())
  const [showTagManager, setShowTagManager] = useState(false)
  const [showImporter, setShowImporter] = useState(false)
  const formRef = useRef(null)
  const isMobile = useMediaQuery('(max-width: 600px)')
  // The form renders above the list, so bring it into view when it opens.
  useEffect(() => {
    if (showForm) {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [showForm, editingId, duplicatingExpense])

  const peopleById = Object.fromEntries(data.people.map((p) => [p.id, p]))

  const allTags = collectTags(data.expenses)
  const activeFilterTags = [...filterTags].filter((tag) => allTags.includes(tag))
  const sortedExpenses = data.expenses
    .filter(
      (expense) =>
        activeFilterTags.length === 0 ||
        activeFilterTags.some((tag) => expense.tags?.includes(tag))
    )
    .sort((a, b) => new Date(b.date) - new Date(a.date))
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
  const tagTotals = selectedExpenses.reduce((totals, expense) => {
    const amount = Number(expense.amount) || 0
    for (const tag of expense.tags ?? []) {
      totals[tag] = (totals[tag] || 0) + amount
    }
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

  function toggleFilterTag(tag) {
    setFilterTags((current) => {
      const next = new Set(current)
      if (next.has(tag)) {
        next.delete(tag)
      } else {
        next.add(tag)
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
        ([id, amount]) => `${peopleById[id]?.name}: ${money(amount)}`
      )
      .join(', ')
  }

  return (
    <section class="panel">
      <div class="panel-header">
        <h2>Expenses</h2>
        {!showForm && (
          <div class="panel-actions">
            {data.people.length >= 2 && (
              <button
                type="button"
                class="icon-button secondary"
                onClick={() => setShowImporter(true)}
                aria-label="Import CSV"
                title="Import transactions from CSV"
              >
                <FiUpload />
              </button>
            )}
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
          </div>
        )}
      </div>

      {showImporter && (
        <ExpenseImporter
          data={data}
          onClose={() => setShowImporter(false)}
          onImport={(expenses) => {
            onChange({ ...data, expenses: [...data.expenses, ...expenses] })
            setShowImporter(false)
          }}
        />
      )}

      {showForm && (
        <div ref={formRef} class="expense-form-anchor">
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
        </div>
      )}

      {allTags.length > 0 && (
        <div class="tag-filter" role="group" aria-label="Filter by tag">
          {allTags.map((tag) => (
            <TagChip
              key={tag}
              tag={tag}
              tagMeta={data.tagMeta}
              active={filterTags.has(tag)}
              onClick={() => toggleFilterTag(tag)}
            />
          ))}
          {activeFilterTags.length > 0 && (
            <button
              type="button"
              class="tag-filter-clear"
              onClick={() => setFilterTags(new Set())}
            >
              Clear
            </button>
          )}
          <button
            type="button"
            class="icon-button secondary tag-manage-btn"
            onClick={() => setShowTagManager(true)}
            aria-label="Edit tag colors"
            title="Edit tag colors"
          >
            <FiDroplet />
          </button>
        </div>
      )}

      {showTagManager && (
        <TagManager
          data={data}
          onChange={onChange}
          onClose={() => setShowTagManager(false)}
        />
      )}

      {sortedExpenses.length === 0 ? (
        <p class="empty">
          {data.expenses.length === 0 ? 'No expenses yet.' : 'No expenses match the selected tags.'}
        </p>
      ) : isMobile ? (
        <ul class="card-list">
          {sortedExpenses.map((expense) => (
            <li key={expense.id} class="card expense-card">
              <div class="card-header">
                <span class="card-title">{expense.description}</span>
                <span class="card-amount">{money(expense.amount)}</span>
              </div>
              <div class="card-meta">
                <span>{expense.date}</span>
                <span>·</span>
                <span>Paid by {peopleById[expense.paidBy]?.name}</span>
              </div>
              <ExpenseTags expense={expense} tagMeta={data.tagMeta} />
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
                  <td>
                    {expense.description}
                    <ExpenseTags expense={expense} tagMeta={data.tagMeta} />
                  </td>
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
                      {money(expense.amount)}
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
                <strong>{money(selectedTotal)}</strong>
              </div>

              <SummaryList
                title="Paid by"
                totals={paidByTotals}
                peopleById={peopleById}
                money={money}
              />
              {Object.keys(tagTotals).length > 0 && (
                <div class="expense-summary-section">
                  <h4>By tag</h4>
                  <ul class="expense-summary-list">
                    {Object.entries(tagTotals)
                      .sort(([, a], [, b]) => b - a)
                      .map(([tag, amount]) => (
                        <li key={tag}>
                          <TagChip tag={tag} tagMeta={data.tagMeta} small />
                          <strong>{money(amount)}</strong>
                        </li>
                      ))}
                  </ul>
                  <p class="hint">Expenses with several tags count under each.</p>
                </div>
              )}
              <SummaryList
                title="Each person owes"
                totals={owedTotals}
                peopleById={peopleById}
                money={money}
              />
            </aside>
          )}
        </div>
      )}
    </section>
  )
}

function ExpenseTags({ expense, tagMeta }) {
  if (!expense.tags?.length) return null
  return (
    <div class="expense-tags">
      {expense.tags.map((tag) => (
        <TagChip key={tag} tag={tag} tagMeta={tagMeta} small />
      ))}
    </div>
  )
}

function SummaryList({ title, totals, peopleById, money }) {
  return (
    <div class="expense-summary-section">
      <h4>{title}</h4>
      <ul class="expense-summary-list">
        {Object.entries(totals)
          .filter(([, amount]) => amount !== 0)
          .map(([personId, amount]) => (
            <li key={personId}>
              <span>{peopleById[personId]?.name || 'Unknown person'}</span>
              <strong>{money(amount)}</strong>
            </li>
          ))}
      </ul>
    </div>
  )
}
