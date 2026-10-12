import { tagColor } from '../lib/data.js'

export function TagChip({ tag, tagMeta, onClick, onRemove, active, small }) {
  const className = `tag-chip${active ? ' active' : ''}${small ? ' small' : ''}`
  const style = { '--tag-color': tagColor(tagMeta, tag) }
  const label = <span class="tag-chip-label">{tag}</span>

  return (
    <span class={className} style={style}>
      {onClick ? (
        <button type="button" class="tag-chip-button" onClick={onClick} aria-pressed={Boolean(active)}>
          {label}
        </button>
      ) : (
        label
      )}
      {onRemove && (
        <button
          type="button"
          class="tag-chip-remove"
          onClick={onRemove}
          aria-label={`Remove tag ${tag}`}
          title={`Remove tag ${tag}`}
        >
          ×
        </button>
      )}
    </span>
  )
}
