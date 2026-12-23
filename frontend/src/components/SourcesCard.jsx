// =========================================================
// SourcesCard.jsx  (v2.7, doctor's request: "databases version check")
// The version / date of each reference source: ICD-11 release, drug
// catalog, guidelines, lab units, AI model, live APIs.
// =========================================================
import { useEffect, useState } from 'react'
import { Database, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react'
import { api } from '../services/api.js'

export default function SourcesCard({ startOpen = false }) {
  const [list, setList] = useState(null)
  const [open, setOpen] = useState(startOpen)
  useEffect(() => { api.get('/reference/sources').then(setList).catch(() => setList([])) }, [])
  return (
    <div className="card sources-card">
      <button className="row between center sources-toggle" onClick={() => setOpen(!open)}>
        <span className="row center" style={{ gap: 8 }}><Database size={16} color="var(--blue)" /><b>Sources &amp; versions</b></span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {!open && list && <div className="small" style={{ marginTop: 4 }}>ICD-11 2025-01 · {list.length} sources checked</div>}
      {open && (
        <div className="col mt" style={{ gap: 8 }}>
          {!list && <span className="small">…</span>}
          {(list || []).map((s) => (
            <div key={s.id} className="source-row">
              <div className="row between center" style={{ gap: 6 }}>
                <b style={{ fontSize: 12.5 }}>{s.name}</b>
                <span className={'source-kind' + (s.kind === 'Live API' ? ' live' : '')}>{s.kind}</span>
              </div>
              <div className="small">{s.source}</div>
              <div className="small"><b>Version:</b> {s.version} · <b>Checked:</b> {s.checked}</div>
              {s.detail && <div className="small">{s.detail}</div>}
              {s.url && <a className="small row center" style={{ gap: 4 }} href={s.url} target="_blank" rel="noreferrer noopener"><ExternalLink size={11} /> Source</a>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
