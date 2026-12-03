import { useEffect, useRef, useState } from 'preact/hooks'
import { FiCopy, FiFileText, FiPrinter, FiShare2, FiX } from 'react-icons/fi'
import { downloadFile } from '../lib/download.js'
import { buildCsv, buildSummaryText, todayString } from '../lib/report.js'

export function ShareDialog({ data, onClose, onPrintView }) {
  const dialogRef = useRef(null)
  const textRef = useRef(null)
  const [message, setMessage] = useState('')
  const summary = buildSummaryText(data)
  const canShare = typeof navigator.share === 'function'

  useEffect(() => {
    dialogRef.current.showModal()
  }, [])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(summary)
      setMessage('Summary copied.')
    } catch {
      // No clipboard access (e.g. plain http): leave the text selected instead.
      textRef.current.select()
      setMessage('Could not copy automatically. The text is selected, so copy it manually.')
    }
  }

  async function handleShare() {
    setMessage('')
    try {
      await navigator.share({ title: data.name, text: summary })
    } catch (e) {
      if (e.name !== 'AbortError') await handleCopy()
    }
  }

  function handleCsv() {
    // The byte order mark makes Excel read the file as UTF-8.
    downloadFile(`﻿${buildCsv(data)}`, `${data.name || 'shared-expenses'}-${todayString()}.csv`, 'text/csv;charset=utf-8')
    setMessage('CSV downloaded.')
  }

  return (
    <dialog
      ref={dialogRef}
      class="dialog-content share-dialog"
      aria-labelledby="share-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
    >
      <header class="dialog-header">
        <h2 id="share-title">Share</h2>
        <button
          type="button"
          class="icon-button secondary"
          onClick={() => dialogRef.current.close()}
          aria-label="Close"
          title="Close"
        >
          <FiX />
        </button>
      </header>
      <div class="dialog-body">
        <label for="share-summary">Summary</label>
        <textarea id="share-summary" ref={textRef} class="share-summary" rows={10} readOnly value={summary} />
        <div class="share-actions">
          {canShare && (
            <button type="button" onClick={handleShare}>
              <FiShare2 /> Share
            </button>
          )}
          <button type="button" class={canShare ? 'secondary' : ''} onClick={handleCopy}>
            <FiCopy /> Copy
          </button>
        </div>
        <p class="hint share-status" role="status">{message}</p>

        <h3>Full records</h3>
        <div class="share-actions">
          <button type="button" class="secondary" onClick={onPrintView}>
            <FiPrinter /> Print / PDF
          </button>
          <button type="button" class="secondary" onClick={handleCsv}>
            <FiFileText /> Download CSV
          </button>
        </div>
      </div>
    </dialog>
  )
}
