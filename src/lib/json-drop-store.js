import { useState, useEffect, useRef } from 'preact/hooks'
import { JsonDrop, JsonDropError } from '@wbruntra/json-drop'
import { DEFAULT_CURRENCY, createEmptyData, normalizeCurrency, normalizeTagMeta } from './data.js'
import { getLocalFileData, saveLocalFileData, updateFileMetadata } from './store.js'

const CONNECTION_KEY = 'json-drop-connection'
const ACTIVE_FILE_KEY = 'json-drop-active-file'
const LEDGER_COLLECTION = 'shared-expenses'

export function getConnection() {
  try {
    const raw = localStorage.getItem(CONNECTION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function setConnection(config) {
  localStorage.setItem(CONNECTION_KEY, JSON.stringify(config))
}

export function clearConnectionStorage() {
  localStorage.removeItem(CONNECTION_KEY)
  localStorage.removeItem(ACTIVE_FILE_KEY)
}

export function getActiveFile() {
  try {
    const raw = localStorage.getItem(ACTIVE_FILE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function setActiveFileStorage(file) {
  localStorage.setItem(ACTIVE_FILE_KEY, JSON.stringify(file))
}

export function clearActiveFileStorage() {
  localStorage.removeItem(ACTIVE_FILE_KEY)
}

export function createJsonDrop(config) {
  return new JsonDrop({
    baseUrl: config.baseUrl,
    token: config.token || undefined,
  })
}

export function normalizeContent(content) {
  return {
    name: content?.name || 'Untitled',
    people: Array.isArray(content?.people) ? content.people : [],
    expenses: Array.isArray(content?.expenses) ? content.expenses : [],
    payments: Array.isArray(content?.payments) ? content.payments : [],
    tagMeta: normalizeTagMeta(content?.tagMeta),
    currency: normalizeCurrency(content?.currency),
  }
}

function emptyFileData() {
  return { name: 'Untitled', people: [], expenses: [], payments: [], tagMeta: {}, currency: DEFAULT_CURRENCY }
}

function msgFor(error) {
  if (!(error instanceof JsonDropError)) return error.message || 'Network error'
  switch (error.code) {
    case 'unauthenticated': return 'Authentication required — check your token.'
    case 'forbidden': return 'You do not have access to this group.'
    case 'not_found': return 'This group no longer exists on the server.'
    case 'conflict': return 'This group was modified by another member.'
    case 'storage_limit': return 'Storage limit reached for this project.'
    case 'rate_limited': return 'Too many requests — please wait a moment.'
    case 'bad_request': return 'The server rejected the request.'
    default: return error.message || 'Server error.'
  }
}

export async function listWorkspaceLedgers(db) {
  const workspaces = await db.workspaces.list()
  const results = await Promise.all(workspaces.map(async (workspace) => {
    const result = await db.workspace(workspace.id).collection(LEDGER_COLLECTION).list()
    return result.docs.map((doc) => ({
      id: `workspace-${workspace.id}-${doc.id}`,
      type: 'workspace',
      workspaceId: workspace.id,
      documentId: doc.id,
      name: doc.content?.name || workspace.name,
      version: doc.version,
      updatedAt: doc.updated_at,
    }))
  }))
  return results.flat()
}

export async function createWorkspaceLedger(db, name) {
  const workspace = await db.workspaces.create({ name })
  const ledger = await db.workspace(workspace.id).collection(LEDGER_COLLECTION).add({
    name,
    ...createEmptyData(),
  })
  return {
    id: `workspace-${workspace.id}-${ledger.id}`,
    type: 'workspace',
    workspaceId: workspace.id,
    documentId: ledger.id,
    name,
    version: ledger.version,
    updatedAt: ledger.updated_at,
    hasUnsavedChanges: false,
  }
}

export async function deleteWorkspace(db, workspaceId) {
  await db.workspace(workspaceId).delete()
}

function workspaceDoc(db, file) {
  return db.workspace(file.workspaceId).doc(file.documentId)
}

export function useJsonDropFile(db, activeFile, setActiveFileState) {
  const [data, setData] = useState(() => (activeFile ? getLocalFileData(activeFile.id) : emptyFileData()))
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState(null)
  const [errorCode, setErrorCode] = useState(null)
  const saveTimer = useRef(null)
  const isInitialLoad = useRef(true)
  const prevFileId = useRef(activeFile?.id)

  useEffect(() => {
    if (!activeFile) {
      setData(emptyFileData())
      setStatus('idle')
      setError(null)
      setErrorCode(null)
      prevFileId.current = null
      return
    }

    if (prevFileId.current !== activeFile.id) {
      prevFileId.current = activeFile.id
      isInitialLoad.current = true
      setData(getLocalFileData(activeFile.id))
      setStatus('idle')
      setError(null)
      setErrorCode(null)
    }

    if (activeFile.type !== 'workspace' || !db) return

    let cancelled = false
    setStatus('syncing')
    workspaceDoc(db, activeFile).get()
      .then((doc) => {
        if (cancelled) return
        if (doc.version !== activeFile.version) {
          if (activeFile.hasUnsavedChanges) {
            setStatus('conflict')
            return
          }
          const remoteContent = normalizeContent(doc.content)
          const updatedMeta = {
            ...activeFile,
            version: doc.version,
            updatedAt: doc.updated_at || new Date().toISOString(),
          }
          setData(remoteContent)
          saveLocalFileData(activeFile.id, remoteContent)
          updateFileMetadata(activeFile.id, updatedMeta)
          setActiveFileState?.(updatedMeta)
        }
        setStatus('idle')
      })
      .catch((e) => {
        if (cancelled) return
        setStatus('offline')
        setError(msgFor(e))
        setErrorCode(e instanceof JsonDropError ? e.code : null)
      })

    return () => { cancelled = true }
  }, [db, activeFile?.id])

  useEffect(() => {
    if (!activeFile) return
    if (isInitialLoad.current) {
      isInitialLoad.current = false
      return
    }

    saveLocalFileData(activeFile.id, data)
    const pendingMeta = {
      ...activeFile,
      hasUnsavedChanges: activeFile.type === 'workspace',
      updatedAt: new Date().toISOString(),
    }
    updateFileMetadata(activeFile.id, pendingMeta)
    setActiveFileState?.(pendingMeta)

    if (activeFile.type !== 'workspace' || !db || status === 'conflict') return

    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      setStatus('saving')
      try {
        const result = await workspaceDoc(db, activeFile).set(data, { ifMatch: activeFile.version })
        const savedMeta = {
          ...activeFile,
          hasUnsavedChanges: false,
          version: result.version,
          updatedAt: result.updated_at || new Date().toISOString(),
        }
        updateFileMetadata(activeFile.id, savedMeta)
        setActiveFileState?.(savedMeta)
        setStatus('saved')
      } catch (e) {
        if (e instanceof JsonDropError && e.code === 'conflict') {
          setStatus('conflict')
        } else {
          setStatus('offline')
          setError(msgFor(e))
          setErrorCode(e instanceof JsonDropError ? e.code : null)
        }
      }
    }, 1000)

    return () => clearTimeout(saveTimer.current)
  }, [data])

  async function reload() {
    if (!activeFile || activeFile.type !== 'workspace' || !db) return
    setStatus('loading')
    try {
      const doc = await workspaceDoc(db, activeFile).get()
      const remoteContent = normalizeContent(doc.content)
      const updatedMeta = {
        ...activeFile,
        hasUnsavedChanges: false,
        version: doc.version,
        updatedAt: doc.updated_at || new Date().toISOString(),
      }
      setData(remoteContent)
      saveLocalFileData(activeFile.id, remoteContent)
      updateFileMetadata(activeFile.id, updatedMeta)
      setActiveFileState?.(updatedMeta)
      setStatus('idle')
      setError(null)
    } catch (e) {
      setStatus('error')
      setError(msgFor(e))
      setErrorCode(e instanceof JsonDropError ? e.code : null)
    }
  }

  return { data, setData, status, error, errorCode, reload }
}
