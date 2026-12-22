// =========================================================
// newsService.js  (v2.7, doctor's request: live ENT news by topic)
// Live source: PubMed through NCBI E-utilities (esearch + esummary,
// public, no key). New ENT papers of the last 60 days per topic, cached
// 1 hour. Each doctor keeps their chosen topics in user_preferences.
// =========================================================
const database = require('../db/database')
const { now } = require('../utils/dates')
const { badRequest } = require('../utils/errors')

const SOURCE = { name: 'PubMed (NCBI E-utilities)', url: 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/', docs: 'https://www.ncbi.nlm.nih.gov/books/NBK25501/' }
const BASE = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils'
const ENT_JOURNALS = '(Laryngoscope[ta] OR "Otolaryngol Head Neck Surg"[ta] OR "JAMA Otolaryngol Head Neck Surg"[ta] OR Rhinology[ta] OR "Int Forum Allergy Rhinol"[ta] OR "Otol Neurotol"[ta] OR "Eur Arch Otorhinolaryngol"[ta] OR "Clin Otolaryngol"[ta] OR "Head Neck"[ta] OR "Int J Pediatr Otorhinolaryngol"[ta] OR "J Voice"[ta] OR "Ear Hear"[ta])'

const TOPICS = {
  otology: { label: 'Otology & hearing', q: '(otitis OR hearing loss OR tinnitus OR cochlear implant OR cholesteatoma OR vertigo)' },
  rhinology: { label: 'Rhinology & sinus', q: '(rhinosinusitis OR nasal polyps OR allergic rhinitis OR epistaxis OR septoplasty)' },
  laryngology: { label: 'Laryngology & voice', q: '(larynx OR vocal fold OR dysphonia OR laryngopharyngeal reflux OR dysphagia)' },
  headneck: { label: 'Head & neck oncology', q: '(head and neck cancer OR thyroid nodule OR oropharyngeal carcinoma OR salivary gland)' },
  paediatric: { label: 'Paediatric ENT', q: '(tonsillectomy OR adenoid OR child* otitis media OR pediatric)' },
  sleep: { label: 'Sleep & airway', q: '(obstructive sleep apnea OR snoring OR airway)' },
}
const DEFAULT_TOPICS = ['otology', 'rhinology', 'laryngology']
const PREF_KEY = 'newsTopics'
const TTL = 60 * 60000
const cache = new Map()

// NCBI allows 3 requests a second without a key: calls go one at a time,
// at least 400 ms apart, with one retry after a "too many requests".
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let chain = Promise.resolve()
let lastCall = 0
function getJson(url) {
  const run = async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const wait = lastCall + 400 - Date.now()
      if (wait > 0) await sleep(wait)
      lastCall = Date.now()
      const res = await fetch(url, { headers: { 'User-Agent': 'ENT-Flow-Clinic/2.7' }, signal: AbortSignal.timeout(8000) })
      if (res.status === 429 && attempt === 0) { await sleep(1200); continue }
      if (!res.ok) throw new Error(`PubMed ${res.status}`)
      return res.json()
    }
    throw new Error('PubMed busy')
  }
  const next = chain.then(run, run)
  chain = next.catch(() => {})
  return next
}

// Online (e-pub) date when PubMed has one, else the issue date
function onlineDate(r) {
  const e = r.epubdate && new Date(r.epubdate + ' 12:00 UTC')
  if (e && !Number.isNaN(e.getTime())) return e.toISOString().slice(0, 10)
  return r.sortpubdate ? r.sortpubdate.slice(0, 10).replace(/\//g, '-') : null
}

async function fetchTopic(key) {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit
  const term = `${TOPICS[key].q} AND ${ENT_JOURNALS}`
  const search = await getJson(`${BASE}/esearch.fcgi?db=pubmed&retmode=json&sort=pub_date&retmax=6&datetype=pdat&reldate=60&term=${encodeURIComponent(term)}`)
  const ids = (search.esearchresult && search.esearchresult.idlist) || []
  let items = []
  if (ids.length) {
    const sum = await getJson(`${BASE}/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(',')}`)
    items = ids.map((id) => sum.result && sum.result[id]).filter(Boolean).map((r) => ({
      pmid: r.uid, title: r.title, journal: r.fulljournalname || r.source, date: onlineDate(r),
      authors: (r.authors || []).slice(0, 3).map((a) => a.name).join(', ') + ((r.authors || []).length > 3 ? ' et al.' : ''),
      url: `https://pubmed.ncbi.nlm.nih.gov/${r.uid}/`, topic: key,
    }))
  }
  const entry = { at: Date.now(), fetchedAt: new Date().toISOString(), items }
  cache.set(key, entry)
  return entry
}

function getTopics(userId) {
  const row = database.one('SELECT value FROM user_preferences WHERE user_id = ? AND key = ?', userId, PREF_KEY)
  const list = row ? database.parseJson(row.value, []) : DEFAULT_TOPICS
  return list.filter((k) => TOPICS[k])
}

function setTopics(req, body) {
  const list = Array.isArray(body && body.topics) ? [...new Set(body.topics)] : null
  if (!list || !list.every((k) => TOPICS[k])) throw badRequest('Choose topics from the list')
  database.run(`INSERT INTO user_preferences (user_id, key, value, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`, req.user.id, PREF_KEY, JSON.stringify(list), now())
  return { topics: list }
}

async function live(userId, requested) {
  const topics = requested ? String(requested).split(',').filter((k) => TOPICS[k]) : getTopics(userId)
  const results = await Promise.allSettled(topics.map(fetchTopic))
  const items = []
  const errors = []
  let fetchedAt = null
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') { items.push(...r.value.items); if (!fetchedAt || r.value.fetchedAt < fetchedAt) fetchedAt = r.value.fetchedAt } else errors.push(topics[i])
  })
  const seen = new Set()
  const unique = items.filter((x) => (seen.has(x.pmid) ? false : seen.add(x.pmid))).sort((a, b) => String(b.date).localeCompare(String(a.date)))
  return { source: SOURCE, topics, fetchedAt, items: unique, failedTopics: errors, available: errors.length < topics.length || !topics.length }
}

const topicList = () => Object.entries(TOPICS).map(([key, t]) => ({ key, label: t.label }))

module.exports = { live, getTopics, setTopics, topicList, TOPICS, SOURCE }
