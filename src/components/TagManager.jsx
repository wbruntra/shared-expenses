import { FiRotateCcw } from 'react-icons/fi'
import { collectTags, tagColor } from '../lib/data.js'

export function TagManager({ data, onChange, onClose }) {
  const tags = collectTags(data.expenses)
  const tagMeta = data.tagMeta || {}

  function setColor(tag, color) {
    onChange({ ...data, tagMeta: { ...tagMeta, [tag]: { color } } })
  }

  function resetColor(tag) {
    const { [tag]: _removed, ...rest } = tagMeta
    onChange({ ...data, tagMeta: rest })
  }

  return (
    <div class="dialog-modal">
      <div class="dialog-backdrop" onClick={onClose} />
      <div class="dialog-content">
        <header class="dialog-header">
          <h2>Tag colors</h2>
          <button
            type="button"
            class="icon-button secondary"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            style={{ border: 'none', padding: '4px', fontSize: '18px', background: 'transparent' }}
          >
            ✕
          </button>
        </header>
        <div class="dialog-body">
          {tags.length === 0 ? (
            <p class="empty">No tags yet. Add tags to an expense first.</p>
          ) : (
            <ul class="tag-color-list">
              {tags.map((tag) => (
                <li key={tag}>
                  <input
                    type="color"
                    value={tagColor(tagMeta, tag)}
                    onInput={(e) => setColor(tag, e.currentTarget.value)}
                    aria-label={`Color for ${tag}`}
                  />
                  <span class="tag-color-name">{tag}</span>
                  {tagMeta[tag] && (
                    <button
                      type="button"
                      class="icon-button secondary"
                      onClick={() => resetColor(tag)}
                      aria-label={`Reset color for ${tag}`}
                      title="Reset to default"
                    >
                      <FiRotateCcw />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
