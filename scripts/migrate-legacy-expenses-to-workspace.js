import { JsonDrop } from '@wbruntra/json-drop'
import { JSON_DROP_BASE_URL, JSON_DROP_PROJECT_ID } from '../config.js'
import { JSON_DROP_API_TOKEN } from '../secrets.js'

const SOURCE_PATH = 'shared-expenses/cRLxwVJjPLHP21TcNdKu2i'

const db = new JsonDrop({
  baseUrl: JSON_DROP_BASE_URL,
  token: JSON_DROP_API_TOKEN,
  project: JSON_DROP_PROJECT_ID,
})

function summary(content) {
  return {
    name: content?.name || 'Untitled',
    people: Array.isArray(content?.people) ? content.people.length : 0,
    expenses: Array.isArray(content?.expenses) ? content.expenses.length : 0,
    payments: Array.isArray(content?.payments) ? content.payments.length : 0,
  }
}

async function main() {
  const source = await db.doc(SOURCE_PATH).get()
  const sourceSummary = summary(source.content)

  if (sourceSummary.expenses === 0 && sourceSummary.payments === 0) {
    throw new Error('Refusing to migrate an empty legacy ledger')
  }

  const existing = await db.workspaces.list()
  if (existing.some((workspace) => workspace.name === sourceSummary.name)) {
    throw new Error(`A workspace named "${sourceSummary.name}" already exists; refusing to create a duplicate`)
  }

  const workspace = await db.workspaces.create({
    name: sourceSummary.name,
    projectId: JSON_DROP_PROJECT_ID,
  })
  const ws = db.workspace(workspace.id)

  try {
    const ledger = await ws.collection('shared-expenses').add(source.content)
    const verified = await ws.doc(ledger.id).get()
    const verifiedSummary = summary(verified.content)

    if (JSON.stringify(verifiedSummary) !== JSON.stringify(sourceSummary)) {
      throw new Error('The migrated ledger does not match the legacy ledger summary')
    }

    console.log(JSON.stringify({
      source: { path: source.path, version: source.version, ...sourceSummary },
      workspace: { id: workspace.id, name: workspace.name, projectId: workspace.project_id },
      ledger: { id: ledger.id, version: verified.version, ...verifiedSummary },
    }, null, 2))
  } catch (error) {
    await ws.delete()
    throw error
  }
}

main().catch((error) => {
  console.error('Migration failed:', error)
  process.exit(1)
})
