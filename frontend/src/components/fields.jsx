// =========================================================
// fields.jsx
// The input controls used everywhere. Every choice in the system is a
// dropdown with search (autocomplete), and every dropdown also accepts
// a value that is not in the list:
//
//   <Combo field="residence" value={v} onChange={setV} />        one value
//   <MultiCombo field="complaint" value={list} onChange={...} />  several values (chips)
//   <LongText field="hpiPhrases" value={t} onChange={...} />      long text + phrase chips + dictation
//   <SmartText label="Note" value={t} onChange={...} multiline /> any free text box with AI completion
//   <Select options={['Male','Female']} value={v} onChange={...} /> a plain dropdown (no typing)
//
// "field" names a list on the backend (/api/options/:field). Values used
// before in this clinic come first. Pass "options" instead to use a
// fixed local list. Ranking, typo tolerance, abbreviations and caching
// live in autocomplete.js. Tab accepts the first suggestion.
//
// AI autocomplete: when the user pauses typing (2+ letters), the fast AI
// model is also asked how to finish the word or sentence. Its ideas
// appear under "AI suggestions" (sparkle icon) after the local ones.
// =========================================================
import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, X, Mic, MicOff, Plus, Sparkles, Eye, EyeOff } from 'lucide-react'
import { loadList, remember, rank, highlightParts, aiSuggest } from './autocomplete.js'

// AI suggestions for the text being typed, after a short pause.
// Returns [] until the answer arrives (or when "enabled" is false).
export function useAiSuggestions({ enabled, field, label, text, mode = 'value', context, delay = 450 }) {
  const [items, setItems] = useState([])
  useEffect(() => {
    setItems([])
    if (!enabled || !text || text.replace(/\s/g, '').length < 2) return undefined
    let alive = true
    const timer = setTimeout(() => {
      aiSuggest({ field, label, text, mode, context }).then((list) => { if (alive) setItems(list) })
    }, delay)
    return () => { alive = false; clearTimeout(timer) }
  }, [enabled, field, label, text, mode, context, delay])
  return items
}

// Readable label from a list name: "hpiPhrases" -> "hpi phrases"
const labelOf = (field) => String(field || 'text').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()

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
function SuggestionList({ items, active, onPick, typed, allowCustom, ai = [] }) {
  const showCustom = allowCustom && typed.trim() && !items.some((i) => i.toLowerCase() === typed.trim().toLowerCase())
  const known = new Set(items.map((i) => i.toLowerCase()))
  const aiItems = ai.filter((i) => !known.has(i.toLowerCase()))
  // The list is only empty while it is still loading (rank() always offers the closest values)
  if (!items.length && !showCustom && !aiItems.length) return <div className="combo-list"><div className="combo-empty">Loading suggestions…</div></div>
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
      {aiItems.length > 0 && <div className="combo-group ai"><Sparkles size={11} /> AI suggestions</div>}
      {aiItems.map((item) => (
        <button type="button" key={'ai-' + item} className="combo-option ai" onMouseDown={(e) => { e.preventDefault(); onPick(item) }}>
          <span><Highlighted item={item} typed={typed} /></span>
        </button>
      ))}
    </div>
  )
}

export function Combo({ field, options, value, onChange, placeholder = 'Select or type', allowCustom = true, disabled = false, id, dir, label }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(value || '')
  const [active, setActive] = useState(-1)
  const typing = open && text !== value ? text : ''
  const items = useSuggestions(field, options, typing, open)
  // AI only for open lists (free typing allowed) when the local list has no close match
  const ai = useAiSuggestions({ enabled: allowCustom && !options && !!typing && (items.closest || items.length < 3), field, label: label || labelOf(field), text: typing })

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
      {open && !disabled && <SuggestionList items={items} ai={ai} active={active} typed={text} allowCustom={allowCustom} onPick={pick} />}
    </div>
  )
}

export function MultiCombo({ field, options, value = [], onChange, placeholder = 'Select or type', allowCustom = true, disabled = false, label }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [active, setActive] = useState(-1)
  const all = useSuggestions(field, options, text, open)
  const items = all.filter((i) => !value.includes(i))
  items.closest = all.closest
  const ai = useAiSuggestions({ enabled: allowCustom && !options && open && !!text.trim() && (all.closest || items.length < 3), field, label: label || labelOf(field), text })
    .filter((i) => !value.includes(i))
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
      {open && !disabled && <SuggestionList items={items} ai={ai} active={active} typed={text} allowCustom={allowCustom} onPick={add} />}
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

export function LongText({ field, value = '', onChange, rows = 3, placeholder = 'Type, pick a phrase or dictate', label }) {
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
  // No phrase from the list fits: ask the AI to finish the sentence being typed
  const sentenceCut = Math.max(value.lastIndexOf('.'), value.lastIndexOf('\n'), value.lastIndexOf('؟'))
  const sentence = value.slice(sentenceCut + 1).replace(/^\s+/, '')
  const aiIdeas = useAiSuggestions({ enabled: focused && !inline.length && !/[\s,]$/.test(value), field, label: label || labelOf(field), text: sentence, mode: 'continue', delay: 550 })
  const fromAi = !inline.length && aiIdeas.length > 0
  if (fromAi) { fragment = sentence; inline = aiIdeas }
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
        <div className={'inline-suggest' + (fromAi ? ' ai' : '')}>
          <span className="kbd">Tab</span>
          {fromAi && <Sparkles size={12} className="ai-icon" />}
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

// Any free text box (one line or several) with completion while typing:
// phrases from a list ("field", optional) first, then AI ideas after a
// short pause. Tab accepts the first one, Escape hides them.
export function SmartText({ field, label, value = '', onChange, multiline = false, rows = 3, placeholder, context, dir = 'auto', className = '', style, disabled = false, ...rest }) {
  const [phrases, setPhrases] = useState([])
  const [focused, setFocused] = useState(false)
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    let alive = true
    if (field) loadList(field).then((list) => { if (alive) setPhrases(list) })
    return () => { alive = false }
  }, [field])

  // The part being completed: the whole value (one line) or the current sentence (several lines)
  const text = value || ''
  const cut = multiline ? Math.max(text.lastIndexOf('.'), text.lastIndexOf('\n'), text.lastIndexOf('؟')) : -1
  const fragment = text.slice(cut + 1).replace(/^\s+/, '')
  const lower = fragment.toLowerCase()
  const local = fragment.length >= 1 && !/\s$/.test(text)
    ? phrases.filter((p) => p.toLowerCase().startsWith(lower) && p.toLowerCase() !== lower).slice(0, 3)
    : []
  const ai = useAiSuggestions({ enabled: focused && !hidden && !disabled && local.length < 2 && !/[\s,]$/.test(text), field: field || 'text', label: label || labelOf(field), text: fragment, mode: multiline ? 'continue' : 'value', context, delay: multiline ? 550 : 400 })
  const ideas = [...new Set([...local, ...ai])].slice(0, 4)
  const show = focused && !hidden && !disabled && ideas.length > 0

  const complete = (idea) => { onChange(text.slice(0, text.length - fragment.length) + idea); setHidden(false) }
  function onKeyDown(e) {
    if (show && e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); complete(ideas[0]) }
    if (e.key === 'Escape') setHidden(true)
  }
  const props = {
    className: ('field ' + className).trim(), value: text, dir, placeholder, style, disabled, ...rest,
    onChange: (e) => { onChange(e.target.value); setHidden(false) },
    onKeyDown,
    onFocus: () => setFocused(true),
    onBlur: () => setTimeout(() => setFocused(false), 150),
  }
  return (
    <div className="smart-text">
      {multiline ? <textarea rows={rows} {...props} /> : <input autoComplete="off" {...props} />}
      {show && (
        <div className={'inline-suggest' + (local.length ? '' : ' ai')}>
          <span className="kbd">Tab</span>
          {!local.length && <Sparkles size={12} className="ai-icon" />}
          {ideas.map((p, i) => <button type="button" key={p} className={i === 0 ? 'first' : ''} onMouseDown={(e) => { e.preventDefault(); complete(p) }}><Highlighted item={p} typed={fragment} /></button>)}
        </div>
      )}
    </div>
  )
}

// A plain dropdown for short fixed choices (sex, yes / no ...)
export function Select({ options, value, onChange, placeholder = 'Select…', required = false, disabled = false, id }) {
  return (
    <div className="select-wrap">
      <select id={id} className={'field select' + (value ? '' : ' empty')} value={value || ''} required={required} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled={required}>{placeholder}</option>
        {options.map((o) => {
          const opt = typeof o === 'string' ? { value: o, label: o } : o
          return <option key={opt.value} value={opt.value}>{opt.label}</option>
        })}
      </select>
      <ChevronDown size={15} className="combo-arrow" />
    </div>
  )
}

// Payer: Self-pay, Insurance or Charity. With Insurance a second list asks
// the insurance type (Company contract is one of them); the value is
// saved as "Insurance: Company contract". Older values still show.
export const PAYERS = ['Self-pay', 'Insurance', 'Charity']
export const INSURANCE_TYPES = ['Private insurance', 'Company contract', 'Universal Health Insurance', 'Syndicate']
export function PayerSelect({ value, onChange, labels = {} }) {
  const text = value || ''
  const kind = text.startsWith('Insurance') || INSURANCE_TYPES.includes(text) ? 'Insurance' : text
  const type = text.startsWith('Insurance: ') ? text.slice(11) : INSURANCE_TYPES.includes(text) ? text : ''
  return (
    <div className="col" style={{ gap: 6 }}>
      <Select options={PAYERS.map((p) => ({ value: p, label: labels[p] || p }))} value={kind} placeholder={labels.placeholder || 'Select payer'}
        onChange={(next) => onChange(next === 'Insurance' ? 'Insurance' : next)} />
      {kind === 'Insurance' && (
        <Select options={INSURANCE_TYPES.map((p) => ({ value: p, label: labels[p] || p }))} value={type} placeholder={labels.typePlaceholder || 'Insurance type'}
          onChange={(next) => onChange(next ? `Insurance: ${next}` : 'Insurance')} />
      )}
    </div>
  )
}

// Password box with a show / hide (eye) button
export function PasswordInput({ value, onChange, className = '', ...rest }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="password-wrap">
      <input {...rest} className={('field ' + className).trim()} type={visible ? 'text' : 'password'} value={value} onChange={onChange} />
      <button type="button" className="password-eye" onClick={() => setVisible(!visible)}
        title={visible ? 'Hide password' : 'Show password'} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}>
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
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
