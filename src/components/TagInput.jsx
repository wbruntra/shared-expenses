import { useState } from 'preact/hooks'
import {
  SUGGESTED_TAGS,
  canonicalTag,
  collectTagCounts,
  normalizeTag,
  rankTagSuggestions,
  tagKey,
} from '../lib/data.js'
import { TagChip } from './TagChip.jsx'

const LISTBOX_ID = 'expense-tag-listbox'

export function TagInput({ data, tags, onChange }) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)

  const counts = collectTagCounts(data.expenses)
  const knownTags = Object.keys(counts)
  // Seed suggestions only fill gaps, never shadow a variant already in use.
  const knownKeys = new Set(knownTags.map(tagKey))
  const candidates = { ...counts }
  for (const seed of SUGGESTED_TAGS) {
    if (!knownKeys.has(tagKey(seed))) candidates[seed] = 0
  }

  const selectedKeys = new Set(tags.map(tagKey))
  const available = Object.fromEntries(
    Object.entries(candidates).filter(([tag]) => !selectedKeys.has(tagKey(tag)))
  )
  const suggestions = rankTagSuggestions(text, available)

  const typed = normalizeTag(text)
  const hasExactMatch = suggestions.some((s) => s.rank === 0)
  const alreadySelected = typed && selectedKeys.has(tagKey(typed))
  const showCreate = typed && !hasExactMatch && !alreadySelected

  const options = [
    ...suggestions.map((s) => ({ kind: 'existing', tag: s.tag, count: s.count, rank: s.rank })),
    ...(showCreate ? [{ kind: 'create', tag: typed }] : []),
  ]

  // Without an arrow-key choice, Enter picks the best match only when it is an
  // exact or prefix match. Fuzzy matches are shown but never chosen implicitly.
  const defaultIndex = options[0]?.kind === 'existing' && options[0].rank <= 1 && typed ? 0 : -1
  const highlighted = active >= 0 && active < options.length ? active : defaultIndex

  function addTags(raw) {
    const pool = [...knownTags, ...tags]
    const next = [...tags]
    for (const piece of raw) {
      const tag = canonicalTag(piece, pool)
      if (tag && !next.some((t) => tagKey(t) === tagKey(tag))) next.push(tag)
    }
    if (next.length !== tags.length) onChange(next)
  }

  function reset() {
    setText('')
    setActive(-1)
  }

  function choose(option) {
    addTags([option.tag])
    reset()
  }

  function commitText() {
    const option = options[highlighted]
    if (option) return choose(option)
    addTags(text.split(','))
    reset()
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (options.length === 0) return
      e.preventDefault()
      setOpen(true)
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((highlighted + step + options.length) % options.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      commitText()
    } else if (e.key === ',') {
      e.preventDefault()
      addTags(text.split(','))
      reset()
    } else if (e.key === 'Escape') {
      if (open) {
        e.stopPropagation()
        setOpen(false)
      }
    } else if (e.key === 'Backspace' && text === '' && tags.length > 0) {
      onChange(tags.slice(0, -1))
    }
  }

  function handleBlur() {
    setOpen(false)
    if (text.trim()) {
      addTags(text.split(','))
      reset()
    }
  }

  const listVisible = open && options.length > 0

  return (
    <div class="field tag-field">
      <label for="expense-tags">Tags</label>
      <div class="tag-input">
        {tags.map((tag) => (
          <TagChip
            key={tag}
            tag={tag}
            tagMeta={data.tagMeta}
            onRemove={() => onChange(tags.filter((t) => t !== tag))}
          />
        ))}
        <input
          id="expense-tags"
          type="text"
          role="combobox"
          autocomplete="off"
          autocapitalize="none"
          aria-expanded={listVisible}
          aria-controls={LISTBOX_ID}
          aria-autocomplete="list"
          aria-activedescendant={listVisible && highlighted >= 0 ? `${LISTBOX_ID}-${highlighted}` : undefined}
          placeholder={tags.length === 0 ? 'e.g. grocery' : 'Add tag…'}
          value={text}
          onInput={(e) => {
            setText(e.currentTarget.value)
            setActive(-1)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
        />
      </div>
      {listVisible && (
        <ul class="tag-suggestions" id={LISTBOX_ID} role="listbox">
          {options.map((option, index) => (
            <li
              key={`${option.kind}-${option.tag}`}
              id={`${LISTBOX_ID}-${index}`}
              role="option"
              aria-selected={index === highlighted}
              class={index === highlighted ? 'highlighted' : ''}
              // mousedown keeps focus in the input so blur doesn't commit first
              onMouseDown={(e) => {
                e.preventDefault()
                choose(option)
              }}
              onMouseEnter={() => setActive(index)}
            >
              {option.kind === 'create' ? (
                <span>Create “{option.tag}”</span>
              ) : (
                <>
                  <TagChip tag={option.tag} tagMeta={data.tagMeta} small />
                  <span class="tag-suggestion-meta">
                    {option.rank === 4 && typed ? 'similar' : option.count > 0 ? `${option.count}×` : ''}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
