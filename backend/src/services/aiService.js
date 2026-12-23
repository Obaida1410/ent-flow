// =========================================================
// aiService.js
// The only file that talks to the AI model, through the Gemini API
// (POST {base}/models/{model}:generateContent).
// Other services call complete() / completeJson().
//
// Speed (measured Nov 2026):
// - Main model config.ai.model (gemini-3.5-flash-lite, ~1-2 s); when it
//   is busy (HTTP 429 / 500 / 503) it is retried once, then the request
//   goes to config.ai.fallbackModel (gemma-4-26b-a4b-it, ~5 s).
// - "Thinking" is set to the lowest level the model accepts. With
//   thinking on, Gemma 4 spent the whole token budget thinking and
//   returned an EMPTY answer (that was why summaries failed).
// - Only the answer parts are used, never "thought" parts.
// - When no key is configured, isEnabled() is false and callers use
//   their non-AI template path, clearly labelled as such in the UI.
// - Patient names, phone numbers and identity numbers are never sent.
// =========================================================
const config = require('../config')
const { unavailable } = require('../utils/errors')

const RETRY_STATUSES = [429, 500, 502, 503, 504]
// Waits between attempts when the model is busy (milliseconds)
const BACKOFF_MS = [700, 2000]
// Thinking levels tried in order; the first one a model accepts is remembered
const THINKING = [{ thinkingLevel: 'minimal' }, { thinkingLevel: 'low' }, null]
const thinkingChoice = new Map() // model -> index in THINKING
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function isEnabled() {
  return config.ai.enabled
}

// Converts our content (a string, or blocks: {type:'text'}, {type:'image'|'document', source:{media_type, data}})
// into Gemini "parts"
function toParts(content) {
  if (typeof content === 'string') return [{ text: content }]
  return content.map((block) => {
    if (block.type === 'text') return { text: block.text }
    return { inlineData: { mimeType: block.source.media_type, data: block.source.data } }
  })
}

// Gemini schemas use upper-case type names and do not know additionalProperties
function toGeminiSchema(schema) {
  if (!schema || typeof schema !== 'object') return schema
  const out = {}
  for (const [key, value] of Object.entries(schema)) {
    if (key === 'additionalProperties') continue
    if (key === 'type') out.type = String(value).toUpperCase()
    else if (key === 'properties') out.properties = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toGeminiSchema(v)]))
    else if (key === 'items') out.items = toGeminiSchema(value)
    else out[key] = value
  }
  return out
}

// One HTTP call to one model. Returns the answer text or throws (error.status is the HTTP status).
async function callModel(model, baseBody, timeoutMs = config.ai.timeoutMs) {
  let response
  let data
  // Lowest thinking level the model accepts (a 400 "thinking ... not supported" moves to the next one)
  for (let level = thinkingChoice.get(model) || 0; ; level++) {
    const thinkingConfig = THINKING[level]
    const body = { ...baseBody, generationConfig: { ...baseBody.generationConfig, ...(thinkingConfig ? { thinkingConfig } : {}) } }
    try {
      response = await fetch(`${config.ai.baseUrl}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.ai.apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      const failure = new Error(`AI service could not be reached (${error.name})`)
      failure.status = 0
      throw failure
    }
    data = await response.json().catch(() => ({}))
    const message = (data.error && data.error.message) || ''
    if (response.status === 400 && /thinking/i.test(message) && level < THINKING.length - 1) continue
    thinkingChoice.set(model, level)
    break
  }
  if (!response.ok) {
    const failure = new Error((data.error && data.error.message) || `AI request failed (${response.status})`)
    failure.status = response.status
    throw failure
  }
  const candidate = (data.candidates || [])[0]
  if (!candidate) {
    const reason = data.promptFeedback && data.promptFeedback.blockReason
    throw unavailable(reason ? `The AI declined this request (${reason}). Please continue manually.` : 'The AI returned no answer. Please try again.')
  }
  if (candidate.finishReason === 'SAFETY' || candidate.finishReason === 'PROHIBITED_CONTENT') {
    throw unavailable('The AI declined this request. Please continue manually.')
  }
  const text = ((candidate.content && candidate.content.parts) || []).filter((p) => !p.thought && p.text).map((p) => p.text).join('').trim()
  if (!text) {
    // Treated like "busy" so the next model is tried
    const failure = new Error('The AI returned an empty answer. Please try again.')
    failure.status = 503
    throw failure
  }
  return text
}

/**
 * Sends one request and returns { text, model }.
 * content: a string or a list of content blocks (text / image / document).
 * Optional speed settings (used by the help chatbot):
 *   models     the models to try, in order (default: main, then fallback)
 *   timeoutMs  per-request timeout (default config.ai.timeoutMs)
 *   retries    retries per model when busy (default config.ai.retries)
 */
async function complete({ system, content, maxTokens = config.ai.maxTokens, json = null, models: only = null, timeoutMs, retries = config.ai.retries }) {
  if (!isEnabled()) throw unavailable('AI is not configured (set GEMINI_API_KEY)')
  const generationConfig = { maxOutputTokens: maxTokens, temperature: 0.2 }
  // (thinkingConfig is added per model in callModel)
  if (json) {
    generationConfig.responseMimeType = 'application/json'
    generationConfig.responseSchema = toGeminiSchema(json)
  }
  const body = {
    systemInstruction: system ? { parts: [{ text: system }] } : undefined,
    contents: [{ role: 'user', parts: toParts(content) }],
    generationConfig,
  }

  const models = [...new Set((only || [config.ai.model, config.ai.fallbackModel]).filter(Boolean))]
  let lastError = null
  for (const model of models) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return { text: await callModel(model, body, timeoutMs), model }
      } catch (error) {
        lastError = error
        if (!RETRY_STATUSES.includes(error.status)) break // not a "busy" error: try the next model
        if (attempt < retries) await sleep(BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)])
      }
    }
  }
  if (lastError && lastError.status !== undefined && RETRY_STATUSES.includes(lastError.status)) {
    throw unavailable('The AI models are busy right now. Please try again in a minute.')
  }
  throw unavailable(lastError ? lastError.message : 'AI request failed')
}

// The first {...} block in a text, without ``` fences
function parseJson(text) {
  const clean = text.replace(/```(?:json)?/gi, '').trim()
  try { return JSON.parse(clean) } catch { /* try the outer braces below */ }
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch { /* fall through */ }
  }
  throw unavailable('The AI returned an unreadable answer. Please try again.')
}

// Same as complete(), but asks for JSON matching a schema and parses it
async function completeJson({ system, content, schema, maxTokens, timeoutMs, retries, models }) {
  const result = await complete({ system, content, maxTokens, json: schema, timeoutMs, retries, models })
  return { data: parseJson(result.text), model: result.model }
}

const status = () => ({ enabled: isEnabled(), provider: 'Google Gemini API', model: config.ai.model, fallbackModel: config.ai.fallbackModel })

module.exports = { isEnabled, complete, completeJson, status, parseJson, toGeminiSchema }
