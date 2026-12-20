// =========================================================
// suggestService.js
// AI autocomplete: while the user types in any text box, the fast
// model proposes how to finish the word or phrase.
//
//   mode "value"     short fields: up to 5 complete values that start
//                    with (or best match) what was typed
//   mode "continue"  long text: up to 3 ways to finish the sentence
//                    being typed (the suggestion REPLACES the fragment)
//
// Speed: fast model only, minimal thinking, 5 s timeout, no retries,
// tiny answers, and every answer is cached (field + mode + text).
// Only the text of the field is sent: never names, phone numbers or ids.
// If the AI is off, slow or busy an empty list is returned and the
// local suggestions (autocomplete.js) keep working on their own.
// =========================================================
const ai = require('./aiService')
const config = require('../config')
const v = require('../utils/validate')

const SCHEMA = {
  type: 'object',
  properties: { suggestions: { type: 'array', items: { type: 'string' } } },
  required: ['suggestions'],
}

const SYSTEM = `You are the autocomplete of ENT Flow, the record system of an ear, nose and throat (ENT) clinic.
Complete what a clinic user is typing into one form field. Use standard medical English (or Arabic if the text is Arabic).
Rules:
- Return JSON {"suggestions": [...]} only.
- Each suggestion must START with the exact text typed so far (same letters, same case at the start) and complete it naturally.
- Keep each suggestion short (at most 12 words). No full stops at the end unless the field is a letter or note.
- Prefer common ENT terms, findings, phrases and abbreviations used in clinic notes.
- Never invent patient names, numbers, doses or results.`

const cache = new Map()
const CACHE_MAX = 500

function clean(list, typed, max) {
  const lower = typed.toLowerCase()
  const seen = new Set()
  const out = []
  for (const raw of Array.isArray(list) ? list : []) {
    if (typeof raw !== 'string') continue
    let s = raw.replace(/\s+/g, ' ').trim().slice(0, 140)
    // The model sometimes drops the typed part: put it back
    if (!s.toLowerCase().startsWith(lower)) {
      const lastWord = typed.split(/\s+/).pop().toLowerCase()
      if (lastWord && s.toLowerCase().startsWith(lastWord)) s = typed.slice(0, typed.length - lastWord.length) + s
      else continue
    }
    s = typed + s.slice(typed.length) // keep exactly what the user typed
    if (s.toLowerCase() === lower || seen.has(s.toLowerCase())) continue
    seen.add(s.toLowerCase())
    out.push(s)
    if (out.length >= max) break
  }
  return out
}

async function suggest(body) {
  const mode = body.mode === 'continue' ? 'continue' : 'value'
  const field = v.text(body, 'field', { max: 80 }) || 'text'
  const label = v.text(body, 'label', { max: 80 }) || field
  const typed = String(body.text || '').replace(/^\s+/, '').slice(-300)
  const context = v.text(body, 'context', { max: 200 }) || ''
  if (!ai.isEnabled() || typed.replace(/\s/g, '').length < 2) return { suggestions: [], source: 'none' }

  const max = mode === 'continue' ? 3 : 5
  const key = `${mode}|${field}|${context}|${typed.toLowerCase()}`
  if (cache.has(key)) return { suggestions: cache.get(key), source: 'AI · cached' }

  const task = mode === 'continue'
    ? `Field: "${label}"${context ? ` (section: ${context})` : ''}. The user is writing a sentence. Text typed so far:\n"""${typed}"""\nGive up to ${max} ways to finish this sentence fragment.`
    : `Field: "${label}"${context ? ` (section: ${context})` : ''}. Typed so far: "${typed}". Give up to ${max} likely complete values.`
  try {
    const { data } = await ai.completeJson({
      system: SYSTEM,
      content: task,
      schema: SCHEMA,
      maxTokens: 200,
      timeoutMs: Number(process.env.SUGGEST_AI_TIMEOUT_MS) || 5000,
      retries: 0,
      models: [config.ai.model],
    })
    const suggestions = clean(data.suggestions, typed, max)
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value)
    cache.set(key, suggestions)
    return { suggestions, source: 'AI' }
  } catch {
    return { suggestions: [], source: 'AI busy' }
  }
}

module.exports = { suggest, clean }
