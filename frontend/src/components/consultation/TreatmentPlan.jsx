// =========================================================
// TreatmentPlan.jsx  (SOAP: P = Plan)
// One treatment plan for the visit (v2.6: the second and third lines
// were removed to keep the consultation short). It is saved as line 1.
//
// Lecture 4 (EMR functional components, Clinical decision support):
// "present a pre-constructed order that the provider can confirm or
// reject with a single click". The guideline template is shown as such
// an order: one click fills the plan, the doctor then edits and saves.
// =========================================================
import { useEffect, useState } from 'react'
import { BookOpen, Save, Sparkles } from 'lucide-react'
import { Card } from '../ui.jsx'
import { Combo, LongText, Field } from '../fields.jsx'
import { useToast } from '../feedback.jsx'
import { api } from '../../services/api.js'

const EMPTY = { approach: '', plan: '', medications: '', procedure: '', switchIf: '', reviewIn: '', status: 'Active' }

function toForm(plans) {
  return { ...EMPTY, ...(plans.find((p) => p.line === 1) || plans[0] || {}), line: 1 }
}

const isFilled = (l) => Boolean(l.plan || l.approach || l.medications || l.procedure)

export default function TreatmentPlan({ visitId, plans, onSaved, suggestedTemplate = '' }) {
  const toast = useToast()
  const [current, setCurrent] = useState(() => toForm(plans))
  const [templates, setTemplates] = useState([])
  const [template, setTemplate] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => { setCurrent(toForm(plans)) }, [plans])
  useEffect(() => { api.get('/reference/treatment-templates').then(setTemplates).catch(() => {}) }, [])
  // Live decision support can pre-select a guideline (the doctor still presses Apply)
  useEffect(() => { if (suggestedTemplate) setTemplate(suggestedTemplate) }, [suggestedTemplate])

  const set = (key) => (value) => setCurrent((c) => ({ ...c, [key]: value }))
  const chosen = templates.find((t) => t.title === template)

  function applyTemplate() {
    if (!chosen || !chosen.lines[0]) return
    setCurrent((c) => ({ ...c, ...chosen.lines[0], switchIf: '', status: 'Active' }))
    toast.success(`Guideline order applied: ${chosen.title}. Review and save.`)
  }

  async function save() {
    setSaving(true)
    try {
      await api.put(`/visits/${visitId}/plans`, { lines: isFilled(current) ? [{ ...current, line: 1, switchIf: '' }] : [] })
      toast.success('Treatment plan saved')
      onSaved()
    } catch (err) { toast.error(err) } finally { setSaving(false) }
  }

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row between center wrap">
        <div>
          <h2>Treatment plan</h2>
          <p className="muted">Plan (P of SOAP).</p>
        </div>
        <button className="btn" disabled={saving} onClick={save}><Save size={14} /> {saving ? 'Saving…' : 'Save plan'}</button>
      </div>

      {/* Pre-constructed guideline order: confirm with one click */}
      <Card tone="sky">
        <div className="row center wrap" style={{ gap: 12 }}>
          <div className="soft-icon"><BookOpen size={17} /></div>
          <div className="grow" style={{ minWidth: 220 }}>
            <b>Guideline order</b>
            <div className="small">Pick the diagnosis; the system fills the plan from the published guideline.</div>
          </div>
          <div style={{ width: 300, maxWidth: '100%' }}>
            <Combo options={templates.map((t) => t.title)} value={template} onChange={setTemplate} placeholder="Choose a guideline template" allowCustom={false} />
          </div>
          <button className="btn outline" disabled={!chosen} onClick={applyTemplate}><Sparkles size={14} /> Apply</button>
        </div>
        {chosen && chosen.lines[0] && <p className="small mt">{chosen.lines[0].plan}</p>}
      </Card>

      <Card>
        <div className="row between center">
          <h3>Plan</h3>
          <div style={{ width: 180 }}><Combo field="treatmentStatus" value={current.status} onChange={set('status')} allowCustom={false} /></div>
        </div>
        <div className="plan-grid mt">
          <Field label="Approach"><Combo field="treatmentApproach" value={current.approach} onChange={set('approach')} /></Field>
          <Field label="Medicines"><Combo field="drugs" value={current.medications || ''} onChange={set('medications')} placeholder="e.g. Mometasone nasal spray" /></Field>
          <div className="wide"><Field label="Plan"><LongText field="treatment" value={current.plan} onChange={set('plan')} rows={3} /></Field></div>
          <Field label="Procedure"><Combo field="operationNeeded" value={current.procedure} onChange={set('procedure')} /></Field>
          <Field label="Review"><Combo field="followUp" value={current.reviewIn} onChange={set('reviewIn')} /></Field>
        </div>
        <div className="row mt" style={{ justifyContent: 'flex-end' }}>
          <button className="btn small" disabled={saving} onClick={save}><Save size={13} /> Save plan</button>
        </div>
      </Card>
    </div>
  )
}
