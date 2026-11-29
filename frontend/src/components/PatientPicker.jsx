// =========================================================
// PatientPicker.jsx
// Search a patient by name, phone, national id or file number and pick
// one. Used wherever a page needs a patient.
// =========================================================
import { useEffect, useState } from 'react'
import { Search, UserRound } from 'lucide-react'
import { api } from '../services/api.js'

export default function PatientPicker({ onPick, placeholder = 'Search patient: name, phone, ID or file no.', autoFocus = false }) {
  const [text, setText] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    const timer = setTimeout(() => {
      api.get('/patients', { q: text, limit: 12 }).then(setResults).catch(() => setResults([]))
    }, 200)
    return () => clearTimeout(timer)
  }, [text, open])

  return (
    <div className="combo">
      <div className="search" style={{ maxWidth: 'none' }}>
        <Search size={16} color="#64748b" />
        <input
          autoFocus={autoFocus}
          value={text}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      {open && (
        <div className="combo-list">
          {results.length === 0 && <div className="combo-empty">No patient found</div>}
          {results.map((p) => (
            <button key={p.id} type="button" className="combo-option patient-option" onMouseDown={(e) => { e.preventDefault(); onPick(p); setText(''); setOpen(false) }}>
              <UserRound size={15} />
              <span className="grow"><b>{p.fullName}</b>{p.isChild && <span className="tag soft-amber" style={{ marginLeft: 6 }}>Child</span>}
                <span className="small" style={{ display: 'block' }}>{p.fileNo} · {p.age ?? '?'} y · {p.phone || p.guardianPhone || 'no phone'}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
