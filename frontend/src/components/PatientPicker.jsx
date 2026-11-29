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
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (!open) return undefined
    const timer = setTimeout(() => {
      api.get('/patients', { q: text, limit: 12 })
        .then((rows) => {
          const list = Array.isArray(rows) ? rows : []
          setResults(list)
          setActive(0)
        })
        .catch(() => {
          setResults([])
          setActive(0)
        })
    }, 200)
    return () => clearTimeout(timer)
  }, [text, open])

  const pickPatient = (patient) => {
    if (!patient) return
    onPick(patient)
    setText('')
    setOpen(false)
    setActive(0)
  }

  const handleKeyDown = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true)
      setActive(0)
      return
    }
    if (!open) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (results.length > 0) setActive((prev) => (prev + 1) % results.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (results.length > 0) setActive((prev) => (prev - 1 + results.length) % results.length)
    } else if (e.key === 'Enter') {
      if (results.length > 0 && results[active]) {
        e.preventDefault()
        pickPatient(results[active])
      }
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
    }
  }

  return (
    <div className="combo">
      <div className="search" style={{ maxWidth: 'none' }}>
        <Search size={16} color="#64748b" />
        <input
          autoFocus={autoFocus}
          value={text}
          placeholder={placeholder}
          onFocus={() => { setOpen(true); setActive(0) }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => { setText(e.target.value); setActive(0) }}
          onKeyDown={handleKeyDown}
        />
      </div>
      {open && (
        <div className="combo-list">
          {results.length === 0 && <div className="combo-empty">No patient found</div>}
          {results.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              className={'combo-option patient-option' + (idx === active ? ' active' : '')}
              onMouseEnter={() => setActive(idx)}
              onMouseDown={(e) => { e.preventDefault(); pickPatient(p) }}
            >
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
