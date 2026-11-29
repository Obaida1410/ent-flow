// =========================================================
// optionService.js
// Suggestions for every dropdown / autocomplete field.
// Result order: values used before in this clinic (most used first),
// then the starting list from options.js. Filtering is case-insensitive
// and matches anywhere in the text.
// =========================================================
const database = require('../db/database')
const { optionsFor } = require('../reference/options')
const { DRUGS, DIAGNOSES } = require('../reference/catalog')
const { FIELD_INDEX } = require('../reference/sheetSchema')
const { now } = require('../utils/dates')

// Lists that come from the drug / diagnosis catalogs instead of options.js
function baseList(field) {
  if (field === 'drugs') return DRUGS.map((d) => d.name)
  if (field === 'diagnosis') return DIAGNOSES.map((d) => d.label)
  return optionsFor(field)
}

function suggestions(field, query = '', limit = 30) {
  const term = String(query || '').trim().toLowerCase()
  const learned = database.all('SELECT value, uses FROM option_values WHERE field = ? ORDER BY uses DESC, last_used DESC LIMIT 200', field)
  const seen = new Set()
  const out = []
  const push = (value, uses) => {
    const key = value.toLowerCase()
    if (seen.has(key) || (term && !key.includes(term))) return
    seen.add(key)
    out.push({ value, uses })
  }
  for (const row of learned) push(row.value, row.uses)
  for (const value of baseList(field)) push(value, 0)
  // Values that start with the typed text come first
  if (term) out.sort((a, b) => Number(b.value.toLowerCase().startsWith(term)) - Number(a.value.toLowerCase().startsWith(term)))
  return out.slice(0, limit)
}

function remember(field, value) {
  if (!field || typeof value !== 'string') return
  const clean = value.trim().slice(0, 300)
  if (!clean || clean.length < 2) return
  database.run(
    `INSERT INTO option_values (field, value, uses, last_used) VALUES (?, ?, 1, ?)
     ON CONFLICT(field, value) DO UPDATE SET uses = uses + 1, last_used = excluded.last_used`,
    field, clean, now(),
  )
}

// Remembers every short value saved in a sheet (long texts are skipped)
function rememberSheet(sheet) {
  for (const [key, value] of Object.entries(sheet || {})) {
    const field = FIELD_INDEX[key]
    if (!field || !field.options || field.kind === 'long') continue
    const values = field.kind === 'sides' ? [value.right, value.left].flat() : [value].flat()
    for (const item of values) if (typeof item === 'string') remember(field.options, item)
  }
}

module.exports = { suggestions, remember, rememberSheet }
