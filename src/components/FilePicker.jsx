import { useState, useEffect } from 'preact/hooks'
import { FiCloud, FiHardDrive, FiLogOut, FiPlus, FiRefreshCw, FiTrash2 } from 'react-icons/fi'
import { createWorkspaceLedger, deleteWorkspace, listWorkspaceLedgers, normalizeContent } from '../lib/json-drop-store.js'
import { deleteLocalFile, getLocalFiles, saveLocalFileData, saveLocalFiles } from '../lib/store.js'

export function FilePicker({ db, connection, onOpenFile, onDisconnect, onConnectClick }) {
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)

  async function refresh() {
    setLoading(true)
    setError('')
    try {
      const localGroups = getLocalFiles().filter((file) => file.type !== 'workspace')
      let allGroups = localGroups
      if (db) {
        const remoteGroups = await listWorkspaceLedgers(db)
        const localById = new Map(localGroups.map((file) => [file.id, file]))
        const remoteIds = new Set(remoteGroups.map((group) => group.id))
        allGroups = remoteGroups.map((group) => ({ ...localById.get(group.id), ...group }))
        for (const local of localGroups) {
          if (!remoteIds.has(local.id)) allGroups.push(local)
        }
      }
      allGroups.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      setGroups(allGroups)
    } catch (e) {
      setError(e.message || 'Could not load shared groups.')
      setGroups(getLocalFiles())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { refresh() }, [db])

  async function handleCreate(e) {
    e.preventDefault()
    const name = newName.trim()
    if (!name || busy) return
    setBusy(true)
    setError('')
    try {
      if (db) {
        const group = await createWorkspaceLedger(db, name)
        saveLocalFileData(group.id, { name, people: [], expenses: [], payments: [] })
        saveLocalFiles([group, ...getLocalFiles().filter((file) => file.id !== group.id)])
        setNewName('')
        setShowNew(false)
        onOpenFile(group)
      } else {
        const id = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
        const group = { id, name, type: 'local', updatedAt: new Date().toISOString() }
        saveLocalFileData(id, { name, people: [], expenses: [], payments: [] })
        saveLocalFiles([group, ...getLocalFiles()])
        setNewName('')
        setShowNew(false)
        onOpenFile(group)
      }
    } catch (e) {
      setError(e.message || 'Could not create this group.')
    } finally {
      setBusy(false)
    }
  }

  async function handleOpen(group) {
    if (group.type !== 'workspace' || !db || busy) {
      onOpenFile(group)
      return
    }
    setBusy(true)
    setError('')
    try {
      const doc = await db.workspace(group.workspaceId).doc(group.documentId).get()
      const localGroup = {
        ...group,
        version: doc.version,
        updatedAt: doc.updated_at || new Date().toISOString(),
        hasUnsavedChanges: false,
      }
      saveLocalFileData(group.id, normalizeContent(doc.content))
      saveLocalFiles([localGroup, ...getLocalFiles().filter((file) => file.id !== group.id)])
      onOpenFile(localGroup)
    } catch (e) {
      setError(e.message || 'Could not open this shared group.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(group) {
    if (!window.confirm(`Delete "${group.name}"?`)) return
    setBusy(true)
    setError('')
    try {
      if (group.type === 'workspace') {
        if (!db) throw new Error('Connect to json-drop before deleting a shared group.')
        await deleteWorkspace(db, group.workspaceId)
      }
      deleteLocalFile(group.id)
      await refresh()
    } catch (e) {
      setError(e.message || 'Could not delete this group.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div class="file-picker">
      <header class="app-header">
        <h1>Shared Expenses</h1>
        {connection && (
          <button type="button" class="icon-button secondary" onClick={onDisconnect} aria-label="Disconnect" title="Disconnect">
            <FiLogOut />
          </button>
        )}
      </header>

      <section class="panel">
        <div class="panel-header">
          <h2>Groups</h2>
          {!showNew && <button type="button" class="icon-button" onClick={() => setShowNew(true)} aria-label="New group" title="New group"><FiPlus /></button>}
        </div>

        {connection ? (
          <div class="connection-info">
            <FiCloud class="text-success" />
            <span style={{ flex: 1 }}>Shared groups connected to <strong>{connection.baseUrl}</strong></span>
            <button type="button" class="icon-button secondary mini-refresh-btn" onClick={refresh} disabled={loading || busy} aria-label="Refresh groups" title="Refresh groups">
              <FiRefreshCw class={loading ? 'spin' : ''} />
            </button>
          </div>
        ) : (
          <div class="connection-info local-only-banner">
            <FiHardDrive />
            <span style={{ flex: 1 }}>Using local storage. Connect json-drop to join shared groups.</span>
            <button type="button" class="button secondary" onClick={onConnectClick}>Connect</button>
          </div>
        )}

        {showNew && (
          <form class="inline-form" onSubmit={handleCreate}>
            <input type="text" placeholder="Group name" value={newName} onInput={(e) => setNewName(e.currentTarget.value)} autoFocus />
            <button type="submit" class="icon-button" disabled={busy} aria-label="Create" title="Create"><FiPlus /></button>
            <button type="button" class="icon-button secondary" onClick={() => { setShowNew(false); setNewName('') }} aria-label="Cancel" title="Cancel">x</button>
          </form>
        )}

        {error && <div class="global-error">{error}</div>}

        {loading ? <p class="empty">Loading groups...</p> : groups.length === 0 ? <p class="empty">No groups yet. Create one to get started.</p> : (
          <ul class="file-list">
            {groups.map((group) => (
              <li key={group.id} class="file-item">
                <button type="button" class="file-open" onClick={() => handleOpen(group)} disabled={busy}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {group.type === 'workspace' ? <FiCloud class="file-icon synced-icon" /> : <FiHardDrive class="file-icon local-icon" />}
                    <span class="file-name">{group.name}</span>
                    {group.hasUnsavedChanges && <span class="badge warning">Pending sync</span>}
                  </div>
                  <span class="file-meta">{group.type === 'workspace' ? 'Shared workspace' : 'Stored on this device'} · Updated {new Date(group.updatedAt).toLocaleDateString()}</span>
                </button>
                <div class="file-actions" style={{ display: 'flex', gap: '4px', paddingRight: '8px' }}>
                  <button type="button" class="icon-button danger" onClick={() => handleDelete(group)} disabled={busy} aria-label="Delete group" title="Delete group"><FiTrash2 /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
