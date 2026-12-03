import { useState } from 'preact/hooks'
import { FiChevronDown, FiChevronRight, FiUpload, FiX } from 'react-icons/fi'
import { parseRobinhoodCsv } from '../lib/csv.js'
import { createExpense, equalSplit, formatCurrency, roundMoney } from '../lib/data.js'

function isDuplicate(existing, tx) {
  return existing.some(
    (e) =>
      e.date === tx.date &&
      Math.abs(Number(e.amount) - tx.amount) < 0.005 &&
      e.description.trim().toLowerCase() === tx.merchant.toLowerCase()
  )
}

function buildRows(transactions, expenses) {
  return transactions.map((tx) => {
    const isPurchase = tx.type.toLowerCase() === 'purchase' && tx.amount > 0
    const duplicate = isPurchase && isDuplicate(expenses, tx)
    return {
      ...tx,
      payable: isPurchase,
      duplicate,
      include: isPurchase && !duplicate,
      paidBy: '', // empty = use the default payor
      custom: null, // null = equal split, otherwise { personId: amount }
      open: false,
    }
  })
}

function rowSplit(row, people) {
  return row.custom ?? equalSplit(row.amount, people.map((p) => p.id))
}

function splitProblem(row, money) {
  if (!row.custom) return ''
  const total = Object.values(row.custom).reduce((a, b) => a + b, 0)
  const diff = roundMoney(row.amount - total)
  return Math.abs(diff) > 0.01 ? `Shares are off by ${money(Math.abs(diff))}` : ''
}

export function ExpenseImporter({ data, onImport, onClose }) {
  const money = (value) => formatCurrency(value, data.currency)
  const people = data.people
  const [rows, setRows] = useState(null)
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [defaultPayor, setDefaultPayor] = useState(people[0]?.id || '')

  const personName = (id) => people.find((p) => p.id === id)?.name || '?'

  async function handleFile(e) {
    const input = e.currentTarget
    const file = input.files?.[0]
    if (!file) return
    const { transactions, error: parseError } = parseRobinhoodCsv(await file.text())
    input.value = ''
    if (parseError) return setError(parseError)
    setError('')
    setFileName(file.name)
    setRows(buildRows(transactions, data.expenses))
  }

  function patch(key, changes) {
    setRows((current) => current.map((r) => (r.key === key ? { ...r, ...changes } : r)))
  }

  function setAllIncluded(include) {
    setRows((current) =>
      current.map((r) => (r.payable ? { ...r, include } : r))
    )
  }

  function setCustom(row, personId, value) {
    const next = { ...(row.custom ?? rowSplit(row, people)), [personId]: roundMoney(Number(value) || 0) }
    if (people.length === 2) {
      const other = people.find((p) => p.id !== personId)
      next[other.id] = roundMoney(Math.max(0, row.amount - next[personId]))
    }
    patch(row.key, { custom: next })
  }

  function onlyPerson(row, personId) {
    patch(row.key, { custom: { ...Object.fromEntries(people.map((p) => [p.id, 0])), [personId]: row.amount } })
  }

  const selected = rows?.filter((r) => r.include) ?? []
  const problems = selected.filter((r) => splitProblem(r, money) || !(r.paidBy || defaultPayor))
  const total = selected.reduce((sum, r) => sum + r.amount, 0)

  function handleImport() {
    const expenses = selected.map((row) => {
      const split = Object.fromEntries(
        Object.entries(rowSplit(row, people)).filter(([, share]) => share > 0)
      )
      return createExpense({
        description: row.merchant,
        amount: roundMoney(row.amount),
        date: row.date,
        paidBy: row.paidBy || defaultPayor,
        split,
      })
    })
    onImport(expenses)
  }

  return (
    <div class="dialog-modal">
      <div class="dialog-backdrop" onClick={onClose} />
      <div class="dialog-content importer">
        <header class="dialog-header">
          <h2>Import transactions</h2>
          <button
            type="button"
            class="icon-button secondary"
            onClick={onClose}
            aria-label="Close"
            title="Close"
          >
            <FiX />
          </button>
        </header>

        <div class="dialog-body importer-body">
          {error && <div class="error">{error}</div>}

          {!rows ? (
            <label class="importer-drop">
              <FiUpload />
              <span>Choose a Robinhood CSV export</span>
              <input type="file" accept=".csv,text/csv" class="hidden" onChange={handleFile} />
            </label>
          ) : (
            <>
              <div class="importer-toolbar">
                <div class="field">
                  <label for="importer-payor">Paid by (default)</label>
                  <select
                    id="importer-payor"
                    value={defaultPayor}
                    onChange={(e) => setDefaultPayor(e.currentTarget.value)}
                  >
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div class="importer-bulk">
                  <button type="button" class="secondary" onClick={() => setAllIncluded(true)}>
                    All
                  </button>
                  <button type="button" class="secondary" onClick={() => setAllIncluded(false)}>
                    None
                  </button>
                </div>
              </div>
              <p class="hint">
                {fileName} · Everything splits evenly unless you open a row and change it.
                Payments, credits and likely duplicates are unchecked.
              </p>

              <ul class="importer-list">
                {rows.map((row) => {
                  const problem = row.include ? splitProblem(row, money) : ''
                  const payor = row.paidBy || defaultPayor
                  const split = rowSplit(row, people)
                  return (
                    <li
                      key={row.key}
                      class={`importer-row${row.include ? '' : ' off'}${problem ? ' invalid' : ''}`}
                    >
                      <div class="importer-line">
                        <input
                          type="checkbox"
                          checked={row.include}
                          disabled={!row.payable}
                          onChange={(e) => patch(row.key, { include: e.currentTarget.checked })}
                          aria-label={`Import ${row.merchant}`}
                        />
                        <span class="importer-date">{row.date.slice(5)}</span>
                        <input
                          type="text"
                          class="importer-desc"
                          value={row.merchant}
                          onInput={(e) => patch(row.key, { merchant: e.currentTarget.value })}
                          aria-label="Description"
                        />
                        <span class="importer-amount">{money(row.amount)}</span>
                        <button
                          type="button"
                          class={`importer-split${row.custom ? ' custom' : ''}`}
                          onClick={() => patch(row.key, { open: !row.open })}
                          disabled={!row.payable}
                          aria-expanded={row.open}
                          title="Change split"
                        >
                          {row.open ? <FiChevronDown /> : <FiChevronRight />}
                          {row.custom ? 'Custom' : '50/50'}
                        </button>
                      </div>

                      <div class="importer-notes">
                        {row.duplicate && <span class="importer-flag">Already added?</span>}
                        {!row.payable && <span class="importer-flag">{row.type || 'Skipped'}</span>}
                        {row.status.toLowerCase() === 'pending' && (
                          <span class="importer-flag">Pending</span>
                        )}
                        {row.paidBy && row.paidBy !== defaultPayor && (
                          <span class="importer-flag">Paid by {personName(row.paidBy)}</span>
                        )}
                        {row.custom && (
                          <span class="importer-flag plain">
                            {people.map((p) => `${p.name} ${money(split[p.id] || 0)}`).join(' · ')}
                          </span>
                        )}
                        {problem && <span class="importer-flag bad">{problem}</span>}
                      </div>

                      {row.open && (
                        <div class="importer-detail">
                          <div class="importer-presets">
                            <button
                              type="button"
                              class="secondary"
                              onClick={() => patch(row.key, { custom: null })}
                            >
                              Even
                            </button>
                            {people.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                class="secondary"
                                onClick={() => onlyPerson(row, p.id)}
                              >
                                {p.name} owes all
                              </button>
                            ))}
                          </div>
                          {people.map((p) => (
                            <div key={p.id} class="split-row">
                              <span>{p.name}</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={split[p.id] ?? 0}
                                onInput={(e) => setCustom(row, p.id, e.currentTarget.value)}
                              />
                            </div>
                          ))}
                          <div class="split-row">
                            <span>Paid by</span>
                            <select
                              value={row.paidBy}
                              onChange={(e) => patch(row.key, { paidBy: e.currentTarget.value })}
                            >
                              <option value="">Default ({personName(defaultPayor)})</option>
                              {people.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>

              <div class="importer-footer">
                <span>
                  {selected.length} selected · {money(total)}
                </span>
                <div class="form-actions">
                  <button
                    type="button"
                    onClick={handleImport}
                    disabled={selected.length === 0 || problems.length > 0}
                  >
                    Import {selected.length}
                  </button>
                  <button type="button" class="secondary" onClick={onClose}>
                    Cancel
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
