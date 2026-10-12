import { JsonDrop, JsonDropError } from '@wbruntra/json-drop'
import { JSON_DROP_BASE_URL } from '../config.js'
import { JSON_DROP_API_TOKEN } from '../secrets.js'

const db = new JsonDrop({
  baseUrl: JSON_DROP_BASE_URL,
  token: JSON_DROP_API_TOKEN,
})

const ledger = {
  name: 'SDK Test Expenses',
  people: [
    { id: 'alice', name: 'Alice' },
    { id: 'bob', name: 'Bob' },
  ],
  expenses: [
    {
      id: 'lodging',
      description: 'Lodging',
      amount: 120,
      paidBy: 'alice',
      date: '2026-07-15',
      split: { alice: 60, bob: 60 },
    },
    {
      id: 'groceries',
      description: 'Groceries',
      amount: 30,
      paidBy: 'bob',
      date: '2026-07-15',
      split: { alice: 15, bob: 15 },
    },
  ],
  payments: [],
}

async function main() {
  console.log('--- authenticated principal ---')
  const me = await db.me()
  console.log({ authenticated: Boolean(me), principalId: me?.id })

  console.log('\n--- create disposable workspace ---')
  const workspace = await db.workspaces.create({ name: '__sdk_expense_test__' })
  const ws = db.workspace(workspace.id)

  try {
    const details = await ws.get()
    if (details.role !== 'owner') {
      throw new Error(`Expected workspace owner role, got ${details.role}`)
    }

    console.log('\n--- add expense ledger with two expenses ---')
    const created = await ws.collection('shared-expenses').add(ledger)
    console.log({ documentId: created.id, version: created.version, expenseCount: ledger.expenses.length })

    console.log('\n--- list workspace ledgers ---')
    const list = await ws.collection('shared-expenses').list()
    if (list.docs.length !== 1 || list.docs[0].id !== created.id) {
      throw new Error('Expected the created expense ledger in the workspace collection')
    }
    console.log({ count: list.docs.length, order: list.order })

    console.log('\n--- read ledger and verify expense data ---')
    const ref = ws.doc(created.id)
    const current = await ref.get()
    const currentContent = current.content
    if (!Array.isArray(currentContent?.expenses) || currentContent.expenses.length !== 2) {
      throw new Error('Expected two expenses after reading the ledger')
    }
    console.log({ version: current.version, expenseCount: currentContent.expenses.length })

    console.log('\n--- reject stale ledger update ---')
    try {
      await ref.set(ledger, { ifMatch: current.version + 1 })
      throw new Error('Expected a stale update to conflict')
    } catch (error) {
      if (!(error instanceof JsonDropError) || error.code !== 'conflict') throw error
      console.log({ conflict: true, status: error.status })
    }

    console.log('\n--- add a third expense with the current version ---')
    const updated = await ref.set(
      {
        ...currentContent,
        expenses: [
          ...currentContent.expenses,
          {
            id: 'museum',
            description: 'Museum tickets',
            amount: 40,
            paidBy: 'alice',
            date: '2026-07-16',
            split: { alice: 20, bob: 20 },
          },
        ],
      },
      { ifMatch: current.version },
    )
    const verified = await ref.get()
    const updatedContent = verified.content
    if (!Array.isArray(updatedContent?.expenses) || updatedContent.expenses.length !== 3) {
      throw new Error('Expected three expenses after the versioned update')
    }
    console.log({ version: updated.version, verifiedVersion: verified.version, expenseCount: updatedContent.expenses.length })
  } finally {
    console.log('\n--- cleanup disposable workspace ---')
    await ws.delete()
    console.log('deleted')
  }

  console.log('\nAll workspace expense checks passed.')
}

main().catch((error) => {
  console.error('Unhandled error:', error)
  process.exit(1)
})
