// =========================================================
// drugService.js
// Medicine search for the prescription and medication fields.
// Sources, in this order:
//   1. This patient's own past medicines, then the local catalog (instant, offline)
//   2. openFDA Drugs@FDA endpoint (free, no key needed)
//      https://open.fda.gov/apis/drug/drugsfda/how-to-use-the-endpoint/
//   3. DrugBank Clinical API, only when DRUGBANK_API_KEY is set
//      https://go.drugbank.com/clinical/
// External results are cached in memory for 1 hour. If an external
// service fails the local results are still returned.
// =========================================================
const config = require('../config')
const database = require('../db/database')
const optionService = require('./optionService')
const { DRUGS, EGYPT_BRANDS } = require('../reference/catalog')

const cache = new Map()
const CACHE_MS = 3600000

async function fetchJson(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(config.drugs.timeoutMs) })
  if (response.status === 404) return null // openFDA answers 404 when nothing matches
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

async function cached(key, loader) {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value
  const value = await loader()
  cache.set(key, { at: Date.now(), value })
  return value
}

// Search term safe for the openFDA query language
const fdaTerm = (q) => q.toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().split(/\s+/)[0]

async function searchOpenFda(query) {
  const term = fdaTerm(query)
  if (!term || term.length < 3) return []
  const search = `openfda.brand_name:${term}*+openfda.generic_name:${term}*`
  const key = config.drugs.openFdaApiKey ? `&api_key=${encodeURIComponent(config.drugs.openFdaApiKey)}` : ''
  const data = await fetchJson(`${config.drugs.openFdaBaseUrl}?search=${search}&limit=20${key}`)
  if (!data) return []
  const out = []
  for (const result of data.results || []) {
    for (const product of result.products || []) {
      const ingredients = (product.active_ingredients || []).map((a) => `${titleCase(a.name)} ${a.strength || ''}`.trim()).join(' + ')
      const name = `${titleCase(product.brand_name || '')} (${ingredients}) ${(product.dosage_form || '').toLowerCase()}`.replace(/\s+/g, ' ').trim()
      out.push({ name, generic: ingredients, route: titleCase(product.route || ''), source: 'openFDA', applicationNumber: result.application_number, marketingStatus: product.marketing_status })
    }
  }
  // One row per name, prescription products first
  const unique = [...new Map(out.map((d) => [d.name.toLowerCase(), d])).values()]
  return unique.sort((a, b) => Number(b.marketingStatus === 'Prescription') - Number(a.marketingStatus === 'Prescription')).slice(0, 15)
}

async function searchDrugBank(query) {
  if (!config.drugs.drugBankApiKey) return []
  const data = await fetchJson(`${config.drugs.drugBankBaseUrl}/drug_names?q=${encodeURIComponent(query)}&fuzzy=true`, { Authorization: config.drugs.drugBankApiKey })
  const products = (data && data.products) || []
  return products.slice(0, 10).map((p) => ({ name: p.name, generic: (p.ingredients || []).map((i) => i.name).join(' + '), route: p.route || '', source: 'DrugBank' }))
}

function titleCase(text) {
  return String(text).toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase())
}

// Medicines THIS patient has had: earlier prescriptions and the
// medication list. Only these are labelled "Patient used before"; a new
// patient has none, so nothing in the search says "used before".
function patientDrugs(patientId) {
  if (!patientId) return []
  const rows = database.all(
    `SELECT pi.drug AS name, MAX(p.issued_at) AS at FROM prescription_items pi
       JOIN prescriptions p ON p.id = pi.prescription_id
      WHERE p.patient_id = ? GROUP BY pi.drug
     UNION ALL
     SELECT name, MAX(updated_at) AS at FROM medications WHERE patient_id = ? GROUP BY name`, patientId, patientId)
  const byKey = new Map()
  for (const r of rows) {
    const k = String(r.name || '').trim().toLowerCase()
    if (k && (!byKey.has(k) || r.at > byKey.get(k).at)) byKey.set(k, { name: String(r.name).trim(), at: r.at })
  }
  return [...byKey.values()].sort((a, b) => String(b.at).localeCompare(String(a.at)))
}

const PATIENT_SOURCE = 'Patient used before'

/** Returns { results: [...], sources: { local, openFDA, DrugBank } } */
async function search(query, { external = true, patientId = null } = {}) {
  const q = String(query || '').trim()
  const term0 = q.toLowerCase()
  const mine = patientDrugs(patientId)
  const mineKeys = new Set(mine.map((d) => d.name.toLowerCase()))
  const catalogInfo = (name) => {
    const drug = DRUGS.find((d) => d.name === name)
    return { generic: drug ? drug.generic : '', route: drug ? drug.route : '', doses: drug ? drug.doses : [] }
  }
  const history = mine.filter((d) => !term0 || d.name.toLowerCase().includes(term0)).slice(0, 8)
    .map((d) => ({ name: d.name, ...catalogInfo(d.name), source: PATIENT_SOURCE }))
  const local = optionService.suggestions('drugs', q, 15).map((s) => ({
    name: s.value, ...catalogInfo(s.value),
    source: mineKeys.has(s.value.toLowerCase()) ? PATIENT_SOURCE : 'Clinic catalog',
  }))
  const sources = { local: 'ok', openFDA: 'skipped', DrugBank: config.drugs.drugBankApiKey ? 'skipped' : 'not configured' }
  let remote = []
  if (external && q.length >= 3) {
    const [fda, bank] = await Promise.allSettled([
      cached(`fda:${q.toLowerCase()}`, () => searchOpenFda(q)),
      config.drugs.drugBankApiKey ? cached(`db:${q.toLowerCase()}`, () => searchDrugBank(q)) : Promise.resolve([]),
    ])
    sources.openFDA = fda.status === 'fulfilled' ? 'ok' : `unavailable (${fda.reason.message})`
    if (config.drugs.drugBankApiKey) sources.DrugBank = bank.status === 'fulfilled' ? 'ok' : `unavailable (${bank.reason.message})`
    remote = [...(fda.value || []), ...(bank.value || [])]
  }
  // Egyptian brand names: "Hibiotic" finds "Hibiotic 1 g (Amoxicillin / clavulanate 1 g tablets)"
  const term = q.toLowerCase()
  const brands = term.length >= 2 ? EGYPT_BRANDS.filter((b) => b.brand.toLowerCase().includes(term)).slice(0, 8).map((b) => {
    const drug = DRUGS.find((d) => d.name === b.catalog)
    return { name: `${b.brand} (${b.catalog})`, generic: drug ? drug.generic : '', route: drug ? drug.route : '', doses: drug ? drug.doses : [], source: 'Egyptian brand' }
  }) : []
  const seen = new Set()
  const results = [...history, ...brands, ...local, ...remote].filter((d) => { const k = d.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true })
  return { results, sources }
}

const status = () => ({
  openFDA: { enabled: true, endpoint: config.drugs.openFdaBaseUrl, apiKey: Boolean(config.drugs.openFdaApiKey) },
  drugBank: { enabled: Boolean(config.drugs.drugBankApiKey), endpoint: config.drugs.drugBankBaseUrl },
})

module.exports = { search, searchOpenFda, status }
