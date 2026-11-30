// =========================================================
// LiveSupport.jsx
// Dynamic decision support DURING the consultation. As the doctor types
// in the sheet, the note or marks findings, the unsaved draft is sent to
// POST /api/visits/:id/suggestions/live (rules only, fast, nothing saved)
// and the panel updates within a moment.
//
// It works with whatever is available: nothing has to be filled in first.
// Lecture 6: the CDSS acts at the point of decision ("right point in the
// workflow") as a consulting model, and avoids excessive alerts: the
// panel is quiet (no pop-ups) and can be collapsed.
// =========================================================
import { useEffect, useRef, useState } from 'react'
import { Activity, AlertTriangle, BookOpen, Check, ChevronRight, ChevronLeft, Sparkles, Stethoscope } from 'lucide-react'
import { api } from '../../services/api.js'

const DELAY_MS = 600

export default function LiveSupport({ visitId, sheet, note, findings, onAddDiagnosis, onUseTemplate, onOpenFull }) {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(() => { try { return localStorage.getItem('ent-flow-live-cds') !== 'closed' } catch { return true } })
  const seq = useRef(0)

  // Re-check a moment after the doctor stops typing
  useEffect(() => {
    const mine = ++seq.current
    setBusy(true)
    const timer = setTimeout(() => {
      api.post(`/visits/${visitId}/suggestions/live`, { sheet, note, examFindings: findings })
        .then((result) => { if (mine === seq.current) setData(result) })
        .catch(() => {})
        .finally(() => { if (mine === seq.current) setBusy(false) })
    }, DELAY_MS)
    return () => clearTimeout(timer)
  }, [visitId, sheet, note, findings])

  function toggle() {
    setOpen(!open)
    try { localStorage.setItem('ent-flow-live-cds', open ? 'closed' : 'open') } catch { /* remembered until reload */ }
  }

  const list = (data && data.suggestions) || []
  const of = (kind) => list.filter((s) => s.kind === kind)
  const flags = [...of('alert'), ...of('red-flag')]
  const diagnoses = of('diagnosis')
  const checks = of('check')
  const template = of('treatment')[0]
  const chosen = (sheet && sheet.diagnosis) || []
  let templateDetail = null
  if (template) { try { templateDetail = JSON.parse(template.detail) } catch { templateDetail = null } }

  if (!open) {
    return (
      <button className="live-tab" onClick={toggle} title="Show live decision support">
        <ChevronLeft size={14} />
        <Activity size={15} />
        <span>Live support</span>
        {list.length > 0 && <span className="live-count">{list.length}</span>}
      </button>
    )
  }

  return (
    <aside className="live-panel" aria-label="Live decision support">
      <div className="live-head">
        <div className="row center" style={{ gap: 8 }}>
          <span className={'live-dot' + (busy ? ' busy' : '')} />
          <b>Live decision support</b>
        </div>
        <button className="icon-plain" title="Hide" onClick={toggle}><ChevronRight size={16} /></button>
      </div>
      <div className="small live-basis">
        {data && data.basedOn.length ? <>Based on: {data.basedOn.join(', ')}</> : 'Start typing the complaint, note or findings. Nothing has to be complete.'}
      </div>

      {flags.map((s, i) => (
        <div key={'f' + i} className="live-item flag">
          <AlertTriangle size={14} />
          <div className="grow"><b>{s.kind === 'red-flag' ? 'Red flag: ' : ''}{s.title}</b><div className="small">{s.detail}</div></div>
        </div>
      ))}

      {diagnoses.length > 0 && (
        <div className="live-group">
          <div className="live-label"><Stethoscope size={12} /> Consider</div>
          {diagnoses.map((d, i) => {
            const added = chosen.includes(d.title)
            return (
              <div key={'d' + i} className="live-item">
                <div className="grow"><b>{d.title}</b><div className="small">{d.detail.replace(/^Consider: /, '')}</div></div>
                <button className={'btn small ' + (added ? 'outline' : '')} disabled={added} onClick={() => onAddDiagnosis(d.title)}>
                  {added ? <><Check size={12} /> Added</> : 'Add'}
                </button>
              </div>
            )
          })}
        </div>
      )}

      {template && templateDetail && (
        <div className="live-group">
          <div className="live-label"><BookOpen size={12} /> Guideline plan</div>
          <div className="live-item">
            <div className="grow">
              <b>{template.title.replace('Treatment plan template: ', '')}</b>
              <div className="small">1st line: {templateDetail.lines[0] && templateDetail.lines[0].plan}</div>
              <div className="small">Source: {templateDetail.refLabel || templateDetail.ref}</div>
            </div>
          </div>
          <button className="btn small outline full" onClick={() => onUseTemplate(template.title.replace('Treatment plan template: ', ''))}>Use in treatment plan</button>
        </div>
      )}

      {checks.length > 0 && (
        <div className="live-group">
          <div className="live-label"><Activity size={12} /> Checks</div>
          {checks.map((c, i) => <div key={'c' + i} className="live-item check"><div className="grow"><b>{c.title}</b>{c.detail && <div className="small">{c.detail}</div>}</div></div>)}
        </div>
      )}

      {data && list.length === 0 && <div className="small live-empty">No flags or suggestions for what is recorded so far.</div>}

      <button className="link-btn" onClick={onOpenFull}><Sparkles size={12} /> Full decision support (with AI)</button>
    </aside>
  )
}
