// =========================================================
// autocomplete.js
// The suggestion engine behind every dropdown (fields.jsx).
//
// Faster and smarter than asking the server on every key press:
// - The whole list for a field is loaded ONCE (values used before in
//   this clinic first, then the starting list) and kept in memory, so
//   filtering is instant while typing.
// - Ranking: exact > starts with > a word starts with > contains >
//   all letters in order (fuzzy) > one typo away. Values used more
//   often in the clinic win ties.
// - Medical abbreviations are understood (e.g. "om" -> otitis media,
//   "bppv", "ssnhl", "crs", "aoe").
// - A value saved by the user is added to the list straight away.
// =========================================================
import { api } from '../services/api.js'

const lists = new Map()      // field -> Promise<string[]>
const LIST_LIMIT = 600

// Common ENT abbreviations -> words they stand for
const ABBREVIATIONS = {
  om: 'otitis media', ome: 'otitis media with effusion', aom: 'acute otitis media', csom: 'chronic suppurative otitis media',
  aoe: 'acute otitis externa', oe: 'otitis externa', tm: 'tympanic membrane', etd: 'eustachian tube dysfunction',
  snhl: 'sensorineural hearing loss', ssnhl: 'sudden sensorineural hearing loss', chl: 'conductive hearing loss',
  bppv: 'benign paroxysmal positional vertigo', crs: 'chronic rhinosinusitis', ar: 'allergic rhinitis', dns: 'deviated nasal septum',
  osa: 'obstructive sleep apnoea', gerd: 'gastro-oesophageal reflux', lpr: 'laryngopharyngeal reflux', uri: 'upper respiratory',
  urti: 'upper respiratory tract infection', fess: 'functional endoscopic sinus surgery', bd: 'twice daily', tds: 'three times daily',
  od: 'once daily', prn: 'as needed', fb: 'foreign body', pta: 'peritonsillar abscess',
}

export function loadList(field, fixed) {
  if (fixed) return Promise.resolve(fixed)
  if (!field) return Promise.resolve([])
  if (!lists.has(field)) {
    const promise = api.get(`/options/${field}`, { limit: LIST_LIMIT })
      .then((rows) => rows.map((r) => r.value))
      .catch(() => { lists.delete(field); return [] })
    lists.set(field, promise)
  }
  return lists.get(field)
}

// Adds a new value to the cached list and tells the server to remember it
export function remember(field, value) {
  if (!field || !value || value.trim().length < 2) return
  const clean = value.trim()
  const cached = lists.get(field)
  if (cached) {
    lists.set(field, cached.then((items) => (items.some((i) => i.toLowerCase() === clean.toLowerCase()) ? items : [clean, ...items])))
  }
  api.post(`/options/${field}`, { value: clean }).catch(() => {})
}

// True when every letter of "needle" appears in "hay" in order
function subsequence(needle, hay) {
  let i = 0
  for (let j = 0; j < hay.length && i < needle.length; j++) if (hay[j] === needle[i]) i++
  return i === needle.length
}

// Edit distance with an early stop (only small typos matter)
function withinOneTypo(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  let j = 0
  let edits = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue }
    if (++edits > 1) return false
    if (a.length > b.length) i++
    else if (b.length > a.length) j++
    else { i++; j++ }
  }
  return edits + (a.length - i) + (b.length - j) <= 1
}

// Score of one item for the typed text (higher is better, 0 = no match)
function score(item, term) {
  const text = item.toLowerCase()
  if (text === term) return 100
  if (text.startsWith(term)) return 80
  const words = text.split(/[\s,/()-]+/)
  if (words.some((w) => w.startsWith(term))) return 65
  if (text.includes(term)) return 50
  const expanded = ABBREVIATIONS[term]
  if (expanded && text.includes(expanded)) return 60
  // initials: "bppv" matches "benign paroxysmal positional vertigo"
  if (term.length >= 2 && words.map((w) => w[0]).join('').includes(term)) return 45
  if (term.length >= 3 && subsequence(term, text)) return 25
  if (term.length >= 4 && words.some((w) => withinOneTypo(term, w.slice(0, term.length)))) return 20
  return 0
}

/**
 * Filters and ranks a list. Items earlier in the list (used more often)
 * win ties. Returns at most "limit" strings.
 */
export function rank(items, typed, limit = 40) {
  const term = typed.trim().toLowerCase()
  if (!term) return items.slice(0, limit)
  const found = items
    .map((item, index) => ({ item, s: score(item, term), index }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.index - b.index)
    .slice(0, limit)
    .map((x) => x.item)
  if (found.length) return found
  // Nothing matched: never leave the list empty, offer the closest values instead
  const closest = closestMatches(items, term, Math.min(limit, 8))
  closest.closest = true
  return closest
}

// Letter pairs of a text, for similarity ("otitis" -> ot, ti, it, ti, is)
function pairs(text) {
  const out = []
  for (let i = 0; i < text.length - 1; i++) out.push(text.slice(i, i + 2))
  return out
}

// The values most similar to the typed text (Dice coefficient on letter
// pairs, compared with each word and the whole value). Always returns
// up to "limit" values when the list is not empty.
export function closestMatches(items, term, limit = 8) {
  const a = pairs(term)
  const dice = (b) => {
    if (!a.length || !b.length) return 0
    const pool = [...b]
    let hits = 0
    for (const p of a) { const k = pool.indexOf(p); if (k >= 0) { hits++; pool.splice(k, 1) } }
    return (2 * hits) / (a.length + b.length)
  }
  return items
    .map((item, index) => {
      const text = item.toLowerCase()
      const best = Math.max(dice(pairs(text)), ...text.split(/[\s,/()-]+/).map((w) => dice(pairs(w))))
      return { item, s: best, index }
    })
    .sort((x, y) => y.s - x.s || x.index - y.index)
    .slice(0, limit)
    .map((x) => x.item)
}

// Splits text into parts so the matched letters can be highlighted
export function highlightParts(item, typed) {
  const term = typed.trim().toLowerCase()
  if (!term) return [{ text: item, hit: false }]
  const at = item.toLowerCase().indexOf(term)
  if (at < 0) return [{ text: item, hit: false }]
  return [
    { text: item.slice(0, at), hit: false },
    { text: item.slice(at, at + term.length), hit: true },
    { text: item.slice(at + term.length), hit: false },
  ].filter((p) => p.text)
}

// ---------- AI suggestions (fast model on the server) ----------
// Asked only after the user pauses typing; answers are cached here and
// on the server. Fails quietly: the local suggestions keep working.
const aiCache = new Map()
let aiOff = false // set when the server says AI is not configured

export function aiSuggest({ field, label, text, mode = 'value', context }) {
  const typed = (text || '').replace(/^\s+/, '')
  if (aiOff || typed.replace(/\s/g, '').length < 2) return Promise.resolve([])
  const key = `${mode}|${field}|${context || ''}|${typed.toLowerCase()}`
  if (!aiCache.has(key)) {
    const promise = api.post('/ai/suggest', { field, label, text: typed, mode, context })
      .then((r) => {
        if (r.source === 'none') aiOff = true
        return r.suggestions || []
      })
      .catch(() => { aiCache.delete(key); return [] })
    if (aiCache.size > 400) aiCache.delete(aiCache.keys().next().value)
    aiCache.set(key, promise)
  }
  return aiCache.get(key)
}
