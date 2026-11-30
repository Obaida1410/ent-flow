// =========================================================
// fields.jsx
// The input controls used everywhere. Every choice in the system is a
// dropdown with search (autocomplete), and every dropdown also accepts
// a value that is not in the list:
//
//   <Combo field="residence" value={v} onChange={setV} />        one value
//   <MultiCombo field="complaint" value={list} onChange={...} />  several values (chips)
//   <LongText field="hpiPhrases" value={t} onChange={...} />      long text + phrase chips + dictation
//
// "field" names a list on the backend (/api/options/:field). Values used
// before in this clinic come first. Pass "options" instead to use a
// fixed local list. Ranking, typo tolerance, abbreviations and caching
// live in autocomplete.js. Tab accepts the first suggestion.
// =========================================================
import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, X, Mic, MicOff, Plus } from 'lucide-react'
import { loadList, remember, rank, highlightParts } from './autocomplete.js'

// Suggestions for a field as the user types. The full list is loaded once
// per field (autocomplete.js) and filtered locally, so typing is instant.
function useSuggestions(field, options, text, open) {
  const [items, setItems] = useState([])
  useEffect(() => {
    if (!open) return undefined
    let alive = true
    loadList(field, options).then((all) => { if (alive) setItems(rank(all, text, 50)) })
    return () => { alive = false }
  }, [field, options, text, open])
  return items
}

function rememberValue(field, value) {
  remember(field, value)
}

// One option with the typed letters highlighted
function Highlighted({ item, typed }) {
  return highlightParts(item, typed).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))
}

// The shared dropdown list with keyboard support
function SuggestionList({ items, active, onPick, typed, allowCustom }) {
  const showCustom = allowCustom && typed.trim() && !items.some((i) => i.toLowerCase() === typed.trim().toLowerCase())
  // The list is only empty while it is still loading (rank() always offers the closest values)
  if (!items.length && !showCustom) return <div className="combo-list"><div className="combo-empty">Loading suggestions…</div></div>
  return (
    <div className="combo-list" role="listbox">
      {items.closest && typed.trim() && <div className="combo-group">Closest suggestions</div>}
      {showCustom && (
        <button type="button" className={'combo-option custom' + (active === -1 ? ' active' : '')} onMouseDown={(e) => { e.preventDefault(); onPick(typed.trim()) }}>
          <Plus size={13} /> Use “{typed.trim()}”
        </button>
      )}
      {items.map((item, i) => (
        <button type="button" key={item} role="option" aria-selected={i === active} className={'combo-option' + (i === active ? ' active' : '')} onMouseDown={(e) => { e.preventDefault(); onPick(item) }}>
          <span><Highlighted item={item} typed={typed} /></span>
          {i === 0 && typed.trim() && <span className="opt-hint"><span className="kbd">Tab</span></span>}
        </button>
      ))}
    </div>
  )
}

export function Combo({ field, options, value, onChange, placeholder = 'Select or type', allowCustom = true, disabled = false, id, dir }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(value || '')
  const [active, setActive] = useState(-1)
  const items = useSuggestions(field, options, open && text !== value ? text : '', open)

  useEffect(() => { setText(value || '') }, [value])

  function pick(item) {
    onChange(item)
    rememberValue(field, item)
    setText(item)
    setOpen(false)
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') { setOpen(true); setActive((a) => Math.min(items.length - 1, a + 1)); e.preventDefault() }
    if (e.key === 'ArrowUp') { setActive((a) => Math.max(-1, a - 1)); e.preventDefault() }
    if (e.key === 'Enter' && open) { e.preventDefault(); if (active >= 0 && items[active]) pick(items[active]); else if (text.trim() && allowCustom) pick(text.trim()) }
    if (e.key === 'Tab' && open && text.trim() && text !== value && items[0] && !items.closest) { e.preventDefault(); pick(items[active >= 0 ? active : 0]) }
    if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="combo">
      <input
        id={id}
        dir={dir}
        className="field"
        value={text}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => { setOpen(true); setActive(-1) }}
        onBlur={() => {
          setOpen(false)
          // Typed text counts when the user leaves the field
          if (allowCustom && text.trim() !== (value || '')) { onChange(text.trim()); rememberValue(field, text.trim()) }
          if (!allowCustom) setText(value || '')
        }}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1) }}
        onKeyDown={onKeyDown}
      />
      {value && !disabled && <button type="button" className="combo-clear" title="Clear" onMouseDown={(e) => { e.preventDefault(); onChange(''); setText('') }}><X size={13} /></button>}
      <ChevronDown size={15} className="combo-arrow" />
      {open && !disabled && <SuggestionList items={items} active={active} typed={text} allowCustom={allowCustom} onPick={pick} />}
    </div>
  )
}

export function MultiCombo({ field, options, value = [], onChange, placeholder = 'Select or type', allowCustom = true, disabled = false }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [active, setActive] = useState(-1)
  const all = useSuggestions(field, options, text, open)
  const items = all.filter((i) => !value.includes(i))
  items.closest = all.closest
  const inputRef = useRef(null)

  function add(item) {
    if (!item || value.includes(item)) return
    onChange([...value, item])
    rememberValue(field, item)
    setText('')
    setActive(-1)
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') { setOpen(true); setActive((a) => Math.min(items.length - 1, a + 1)); e.preventDefault() }
    if (e.key === 'ArrowUp') { setActive((a) => Math.max(-1, a - 1)); e.preventDefault() }
    if (e.key === 'Enter') { e.preventDefault(); if (active >= 0 && items[active]) add(items[active]); else if (text.trim() && allowCustom) add(text.trim()) }
    if (e.key === 'Tab' && text.trim() && items[0] && !items.closest) { e.preventDefault(); add(items[active >= 0 ? active : 0]) }
    if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
    if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className={'combo multi' + (disabled ? ' disabled' : '')} onClick={() => inputRef.current && inputRef.current.focus()}>
      <div className="tag-input">
        {value.map((v) => (
          <span key={v} className="tag soft-blue">
            {v}
            {!disabled && <button type="button" title="Remove" onClick={(e) => { e.stopPropagation(); onChange(value.filter((x) => x !== v)) }}><X size={11} /></button>}
          </span>
        ))}
        {!disabled && (
          <input
            ref={inputRef}
            value={text}
            placeholder={value.length ? '' : placeholder}
            autoComplete="off"
            onFocus={() => setOpen(true)}
            onBlur={() => { setOpen(false); if (allowCustom && text.trim()) add(text.trim()) }}
            onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1) }}
            onKeyDown={onKeyDown}
          />
        )}
      </div>
      {open && !disabled && <SuggestionList items={items} active={active} typed={text} allowCustom={allowCustom} onPick={add} />}
    </div>
  )
}

// ---------- Browser dictation (Web Speech API) ----------
const SpeechRecognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
export const dictationSupported = Boolean(SpeechRecognition)

// Mic button: speech is appended to the text. Language: 'en-US' or 'ar-EG'.
export function DictationButton({ onText, lang = 'en-US' }) {
  const [listening, setListening] = useState(false)
  const recognition = useRef(null)

  useEffect(() => () => recognition.current && recognition.current.stop(), [])

  if (!dictationSupported) return null

  function toggle() {
    if (listening) { recognition.current.stop(); return }
    const r = new SpeechRecognition()
    r.lang = lang
    r.continuous = true
    r.interimResults = false
    r.onresult = (e) => {
      const said = [...e.results].slice(e.resultIndex).filter((x) => x.isFinal).map((x) => x[0].transcript).join(' ')
      if (said.trim()) onText(said.trim())
    }
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    recognition.current = r
    r.start()
    setListening(true)
  }

  return (
    <button type="button" className={'mic' + (listening ? ' on' : '')} title={listening ? 'Stop dictation' : `Dictate (${lang === 'ar-EG' ? 'Arabic' : 'English'})`} onClick={toggle}>
      {listening ? <MicOff size={14} /> : <Mic size={14} />}
    </button>
  )
}

// Long text with quick phrase chips, inline phrase suggestions and dictation.
// - Only the 6 most used phrases show as chips; "+ more" shows the rest.
// - While typing, phrases that match the words after the last comma or
//   full stop appear under the box; Tab (or a click) completes them.
const CHIPS_SHOWN = 6

export function LongText({ field, value = '', onChange, rows = 3, placeholder = 'Type, pick a phrase or dictate' }) {
  const [phrases, setPhrases] = useState([])
  const [allChips, setAllChips] = useState(false)
  const [lang, setLang] = useState('en-US')
  const [focused, setFocused] = useState(false)
  const id = useId()
  useEffect(() => {
    let alive = true
    loadList(field).then((list) => { if (alive) setPhrases(list) })
    return () => { alive = false }
  }, [field])
  const append = (text) => onChange(value ? (/[\s\n]$/.test(value) ? value + text : value + (value.endsWith('.') ? ' ' : ', ') + text) : text)

  // The fragment being typed now: text after the last comma, full stop or new line
  // Only the last 1-3 words are matched, and only phrases that START with them
  // (no fuzzy guesses here, so the hint is never noise)
  const cut = Math.max(value.lastIndexOf(','), value.lastIndexOf('.'), value.lastIndexOf('\n'))
  const words = value.slice(cut + 1).split(/\s+/).filter(Boolean)
  let fragment = ''
  let inline = []
  if (focused && !/\s$/.test(value)) {
    for (let n = Math.min(3, words.length); n >= 1 && !inline.length; n--) {
      const tail = words.slice(-n).join(' ')
      if (tail.length < 2) continue
      const lower = tail.toLowerCase()
      const hits = phrases.filter((p) => p.toLowerCase().startsWith(lower) && p.toLowerCase() !== lower).slice(0, 4)
      if (hits.length) { fragment = tail; inline = hits }
    }
  }
  const complete = (phrase) => onChange(value.slice(0, value.length - fragment.length) + phrase)

  function onKeyDown(e) {
    if (e.key === 'Tab' && inline.length && !e.shiftKey) {
      e.preventDefault()
      complete(inline[0])
    }
  }

  const chips = allChips ? phrases.slice(0, 30) : phrases.slice(0, CHIPS_SHOWN)
  return (
    <div className="longtext">
      <div className="longtext-box">
        <textarea id={id} className="field" rows={rows} value={value} placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)} onBlur={() => setTimeout(() => setFocused(false), 150)} />
        <div className="longtext-tools">
          <DictationButton onText={append} lang={lang} />
          {dictationSupported && <button type="button" className="lang-mini" onClick={() => setLang(lang === 'en-US' ? 'ar-EG' : 'en-US')}>{lang === 'en-US' ? 'EN' : 'ع'}</button>}
        </div>
      </div>
      {inline.length > 0 && (
        <div className="inline-suggest">
          <span className="kbd">Tab</span>
          {inline.map((p, i) => <button type="button" key={p} className={i === 0 ? 'first' : ''} onMouseDown={(e) => { e.preventDefault(); complete(p) }}><Highlighted item={p} typed={fragment} /></button>)}
        </div>
      )}
      {phrases.length > 0 && (
        <div className="phrases">
          {chips.map((p) => <button type="button" key={p} className="phrase" onClick={() => append(p)}>+ {p}</button>)}
          {phrases.length > CHIPS_SHOWN && (
            <button type="button" className="phrase more" onClick={() => setAllChips(!allChips)}>{allChips ? 'Fewer' : `+${Math.min(30, phrases.length) - CHIPS_SHOWN} more`}</button>
          )}
        </div>
      )}
    </div>
  )
}

// A labelled field wrapper
export function Field({ label, children, hint }) {
  return (
    <div className="form-field">
      {label && <label className="label">{label}</label>}
      {children}
      {hint && <div className="small" style={{ marginTop: 4 }}>{hint}</div>}
    </div>
  )
}
