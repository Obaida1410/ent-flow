// =========================================================
// DrugSearch.jsx
// Search box for medicines. Results come from GET /api/drugs/search:
// medicines THIS patient had before (only when there are any), the
// clinic catalog, and openFDA. A typed name
// that is not in any list can still be used ("Use …").
//   <DrugSearch patientId={id} onPick={(drug) => ...} allergies={[{ substance }]} />   drug = { name, generic, route, doses, source }
// Suggestions that match a patient allergy get a red "Allergy" tag and move to the end.
// =========================================================
import { useEffect, useState } from 'react'
import { Search, Plus, Pill } from 'lucide-react'
import { api } from '../../services/api.js'
import { loadList, closestMatches } from '../autocomplete.js'

// Drugs that belong to an allergy group (an allergy to the group name also matches these)
const ALLERGY_GROUPS = [
  { allergen: /penicillin/i, members: ['penicillin', 'amoxicillin', 'ampicillin', 'co-amoxiclav', 'augmentin'] },
]

// Returns the allergy substance this drug matches, or null
export function allergyMatch(drug, allergies = []) {
  const text = [drug.name, drug.generic].filter(Boolean).join(' ').toLowerCase()
  for (const allergy of allergies) {
    const substance = (allergy.substance || '').toLowerCase().trim()
    if (!substance) continue
    if (text.includes(substance)) return allergy.substance
    const group = ALLERGY_GROUPS.find((g) => g.allergen.test(substance))
    if (group && group.members.some((m) => text.includes(m))) return allergy.substance
  }
  return null
}

const SOURCE_COLORS = {
  'Egyptian brand': 'amber', 'Closest match': '', 'Clinic catalog': 'soft-blue', 'Patient used before': 'soft-green', openFDA: 'soft-amber', DrugBank: 'soft-amber' }

export function DrugSearch({ onPick, patientId = null, allergies = [], placeholder = '+ Add medicine: search catalog or openFDA, or type a name' }) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [results, setResults] = useState([])
  const [sources, setSources] = useState(null)
  const [loading, setLoading] = useState(false)

  // Two steps so the list is never empty or slow:
  // 1. this patient's past medicines + clinic catalog (instant, no internet); if nothing
  //    matches, the closest catalog names are offered instead
  // 2. openFDA / DrugBank results are added when they arrive
  useEffect(() => {
    if (!open) return undefined
    let alive = true
    const q = text.trim()
    const timer = setTimeout(async () => {
      const local = await api.get('/drugs/search', { q, external: 'false', ...(patientId ? { patientId } : {}) }).catch(() => ({ results: [] }))
      if (!alive) return
      let first = local.results
      if (!first.length && q) {
        const names = closestMatches(await loadList('drugs'), q.toLowerCase(), 8)
        first = names.map((name) => ({ name, source: 'Closest match' }))
      }
      setResults(first)
      if (q.length < 3) { setLoading(false); return }
      setLoading(true)
      api.get('/drugs/search', { q, ...(patientId ? { patientId } : {}) })
        .then((data) => {
          if (!alive) return
          const remote = data.results.filter((d) => d.source === 'openFDA' || d.source === 'DrugBank')
          const seen = new Set(first.map((d) => d.name.toLowerCase()))
          setResults([...first, ...remote.filter((d) => !seen.has(d.name.toLowerCase()))])
          setSources(data.sources)
        })
        .catch(() => {})
        .finally(() => alive && setLoading(false))
    }, 120)
    return () => { alive = false; clearTimeout(timer) }
  }, [text, open, patientId])

  function pick(drug) {
    onPick(drug)
    setText('')
    setOpen(false)
  }

  const typed = text.trim()
  // Safe suggestions first, allergy matches at the end (sort is stable, so order is kept otherwise)
  const shown = results
    .map((drug) => ({ drug, allergy: allergyMatch(drug, allergies) }))
    .sort((a, b) => Number(Boolean(a.allergy)) - Number(Boolean(b.allergy)))
  const exact = results.some((r) => r.name.toLowerCase() === typed.toLowerCase())

  return (
    <div className="combo">
      <div className="search" style={{ maxWidth: 'none' }}>
        <Search size={16} color="#64748b" />
        <input
          value={text}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && typed) { e.preventDefault(); pick(results[0] && results[0].name.toLowerCase().includes(typed.toLowerCase()) && !allergyMatch(results[0], allergies) ? results[0] : { name: typed, source: 'Typed' }) }
            if (e.key === 'Escape') setOpen(false)
          }}
        />
      </div>
      {open && (
        <div className="combo-list" style={{ maxHeight: 340 }}>
          {typed && !exact && (
            <button type="button" className="combo-option custom" onMouseDown={(e) => { e.preventDefault(); pick({ name: typed, source: 'Typed' }) }}>
              <Plus size={13} /> Use “{typed}”
            </button>
          )}
          {results.length > 0 && results[0].source === 'Closest match' && <div className="combo-group">Closest suggestions</div>}
          {shown.map(({ drug, allergy }) => (
            <button key={drug.source + drug.name} type="button" className="combo-option patient-option" title={allergy ? `Patient is allergic to ${allergy}` : undefined} onMouseDown={(e) => { e.preventDefault(); pick(drug) }}>
              <Pill size={14} color="#2f74d6" />
              <span className="grow">
                <b>{drug.name}</b>
                {(drug.generic || drug.route) && <span className="small" style={{ display: 'block' }}>{[drug.generic, drug.route].filter(Boolean).join(' · ')}</span>}
              </span>
              {allergy && <span className="tag" style={{ background: '#fee2e2', color: '#b91c1c', fontWeight: 600 }}>Allergy</span>}
              <span className={'tag ' + (SOURCE_COLORS[drug.source] || '')}>{drug.source}</span>
            </button>
          ))}
          {loading && <div className="combo-empty">Adding openFDA results…</div>}
          {sources && sources.openFDA !== 'ok' && sources.openFDA !== 'skipped' && <div className="combo-empty">openFDA {sources.openFDA}</div>}
        </div>
      )}
    </div>
  )
}
