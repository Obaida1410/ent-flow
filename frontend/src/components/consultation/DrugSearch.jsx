// =========================================================
// DrugSearch.jsx
// Search box for medicines. Results come from GET /api/drugs/search:
// the clinic catalog, medicines used before, and openFDA. A typed name
// that is not in any list can still be used ("Use …").
//   <DrugSearch onPick={(drug) => ...} />   drug = { name, generic, route, doses, source }
// =========================================================
import { useEffect, useState } from 'react'
import { Search, Plus, Pill } from 'lucide-react'
import { api } from '../../services/api.js'
import { loadList, closestMatches } from '../autocomplete.js'

const SOURCE_COLORS = { 'Closest match': '', 'Clinic catalog': 'soft-blue', 'Used before': 'soft-green', openFDA: 'soft-amber', DrugBank: 'soft-amber' }

export function DrugSearch({ onPick, placeholder = '+ Add medicine: search catalog, used before, openFDA' }) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [results, setResults] = useState([])
  const [sources, setSources] = useState(null)
  const [loading, setLoading] = useState(false)

  // Two steps so the list is never empty or slow:
  // 1. clinic catalog + used before (instant, no internet); if nothing
  //    matches, the closest catalog names are offered instead
  // 2. openFDA / DrugBank results are added when they arrive
  useEffect(() => {
    if (!open) return undefined
    let alive = true
    const q = text.trim()
    const timer = setTimeout(async () => {
      const local = await api.get('/drugs/search', { q, external: 'false' }).catch(() => ({ results: [] }))
      if (!alive) return
      let first = local.results
      if (!first.length && q) {
        const names = closestMatches(await loadList('drugs'), q.toLowerCase(), 8)
        first = names.map((name) => ({ name, source: 'Closest match' }))
      }
      setResults(first)
      if (q.length < 3) { setLoading(false); return }
      setLoading(true)
      api.get('/drugs/search', { q })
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
  }, [text, open])

  function pick(drug) {
    onPick(drug)
    setText('')
    setOpen(false)
  }

  const typed = text.trim()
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
            if (e.key === 'Enter' && typed) { e.preventDefault(); pick(results[0] && results[0].name.toLowerCase().includes(typed.toLowerCase()) ? results[0] : { name: typed, source: 'Typed' }) }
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
          {results.map((drug) => (
            <button key={drug.source + drug.name} type="button" className="combo-option patient-option" onMouseDown={(e) => { e.preventDefault(); pick(drug) }}>
              <Pill size={14} color="#2f74d6" />
              <span className="grow">
                <b>{drug.name}</b>
                {(drug.generic || drug.route) && <span className="small" style={{ display: 'block' }}>{[drug.generic, drug.route].filter(Boolean).join(' · ')}</span>}
              </span>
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
