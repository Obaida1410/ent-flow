// =========================================================
// TreatmentPlan.jsx  (SOAP: P = Plan)
// The three-line treatment plan shown as a stepper 1 → 2 → 3:
//   1 First line   start with this
//   2 Second line  if the first line fails
//   3 Third line   if the second line fails
// Only the selected line is edited at a time, so the page is not a wall
// of boxes. The other lines are summarised in the stepper.
//
// Lecture 4 (EMR functional components, Clinical decision support):
// "present a pre-constructed order that the provider can confirm or
// reject with a single click". The guideline template is shown as such
// an order: one click fills the lines, the doctor then edits and saves.
// =========================================================
import { useEffect, useState } from 'react'
import { BookOpen, Save, Check, ArrowRight, ArrowLeft, Sparkles } from 'lucide-react'
import { Card, Tag } from '../ui.jsx'
import { Combo, LongText, Field } from '../fields.jsx'
import { useToast } from '../feedback.jsx'
import { api } from '../../services/api.js'

const LINES = [
  { line: 1, title: 'First line', hint: 'Start with this' },
  { line: 2, title: 'Second line', hint: 'If the first line fails' },
  { line: 3, title: 'Third line', hint: 'If the second line fails' },
]
const EMPTY = { approach: '', plan: '', medications: '', procedure: '', switchIf: '', reviewIn: '', status: 'Planned' }
const STATUS_COLOR = { Active: 'blue', Failed: 'red', Completed: 'green' }

function toForm(plans) {
  return LINES.map(({ line }) => ({ ...EMPTY, ...(plans.find((p) => p.line === line) || {}), line }))
}

const isFilled = (l) => Boolean(l.plan || l.approach || l.medications || l.procedure)

export default function TreatmentPlan({ visitId, plans, onSaved, suggestedTemplate = '' }) {
  const toast = useToast()
  const [lines, setLines] = useState(() => toForm(plans))
  const [templates, setTemplates] = useState([])
  const [template, setTemplate] = useState('')
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)

  useEffect(() => { setLines(toForm(plans)) }, [plans])
  useEffect(() => { api.get('/reference/treatment-templates').then(setTemplates).catch(() => {}) }, [])
  // Live decision support can pre-select a guideline (the doctor still presses Apply)
  useEffect(() => { if (suggestedTemplate) setTemplate(suggestedTemplate) }, [suggestedTemplate])

  const set = (index, key) => (value) => setLines((all) => all.map((l, i) => (i === index ? { ...l, [key]: value } : l)))
  const chosen = templates.find((t) => t.title === template)

  function applyTemplate() {
    if (!chosen) return
    setLines((all) => all.map((l, i) => ({ ...l, ...(chosen.lines[i] || {}), status: i === 0 ? 'Active' : 'Planned' })))
    setStep(0)
    toast.success(`Guideline order applied: ${chosen.title}. Review and save.`)
  }

  async function save() {
    setSaving(true)
    try {
      // Only lines with some content are saved
      await api.put(`/visits/${visitId}/plans`, { lines: lines.filter(isFilled) })
      toast.success('Treatment plan saved')
      onSaved()
    } catch (err) { toast.error(err) } finally { setSaving(false) }
  }

  const current = lines[step]

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row between center wrap">
        <div>
          <h2>Treatment plan</h2>
          <p className="muted">Plan (P of SOAP). Work through the lines in order: 1 → 2 → 3.</p>
        </div>
        <button className="btn" disabled={saving} onClick={save}><Save size={14} /> {saving ? 'Saving…' : 'Save plan'}</button>
      </div>

      {/* Pre-constructed guideline order: confirm with one click */}
      <Card tone="sky">
        <div className="row center wrap" style={{ gap: 12 }}>
          <div className="soft-icon"><BookOpen size={17} /></div>
          <div className="grow" style={{ minWidth: 220 }}>
            <b>Guideline order</b>
            <div className="small">Pick the diagnosis; the system prepares all three lines from the published guideline.</div>
          </div>
          <div style={{ width: 300, maxWidth: '100%' }}>
            <Combo options={templates.map((t) => t.title)} value={template} onChange={setTemplate} placeholder="Choose a guideline template" allowCustom={false} />
          </div>
          <button className="btn outline" disabled={!chosen} onClick={applyTemplate}><Sparkles size={14} /> Apply</button>
        </div>
        {chosen && (
          <ol className="template-preview">
            {chosen.lines.map((l, i) => <li key={i}><span className="step-num small-num">{i + 1}</span><span>{l.plan}</span></li>)}
          </ol>
        )}
      </Card>

      {/* Stepper 1 → 2 → 3 */}
      <div className="stepper" role="tablist">
        {LINES.map((info, i) => {
          const l = lines[i]
          return (
            <button key={info.line} role="tab" aria-selected={i === step} className={'step' + (i === step ? ' on' : '') + (isFilled(l) ? ' done' : '')} onClick={() => setStep(i)}>
              <span className="step-num">{isFilled(l) && i !== step ? <Check size={14} /> : info.line}</span>
              <span className="step-text">
                <b>{info.title}</b>
                <span className="small">{isFilled(l) ? (l.approach || l.plan || l.medications).slice(0, 48) : info.hint}</span>
              </span>
              <Tag color={STATUS_COLOR[l.status] || ''}>{l.status}</Tag>
            </button>
          )
        })}
      </div>

      {/* The selected line */}
      <Card>
        <div className="row between center">
          <div className="row center" style={{ gap: 10 }}>
            <span className="step-num big">{LINES[step].line}</span>
            <div><h3>{LINES[step].title}</h3><div className="small">{LINES[step].hint}</div></div>
          </div>
          <div style={{ width: 180 }}><Combo field="treatmentStatus" value={current.status} onChange={set(step, 'status')} allowCustom={false} /></div>
        </div>

        <div className="plan-grid mt">
          <Field label="Approach"><Combo field="treatmentApproach" value={current.approach} onChange={set(step, 'approach')} /></Field>
          <Field label="Medicines"><Combo field="drugs" value={current.medications || ''} onChange={set(step, 'medications')} placeholder="e.g. Mometasone nasal spray" /></Field>
          <div className="wide"><Field label="Plan"><LongText field="treatment" value={current.plan} onChange={set(step, 'plan')} rows={3} /></Field></div>
          <Field label="Procedure"><Combo field="operationNeeded" value={current.procedure} onChange={set(step, 'procedure')} /></Field>
          <Field label="Review"><Combo field="followUp" value={current.reviewIn} onChange={set(step, 'reviewIn')} /></Field>
          {step < 2 && <div className="wide"><Field label={`Switch to line ${step + 2} if`}><Combo field="switchCriteria" value={current.switchIf} onChange={set(step, 'switchIf')} /></Field></div>}
        </div>

        <div className="row between center mt">
          <button className="btn outline small" disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft size={13} /> Line {step}</button>
          {step < 2
            ? <button className="btn small" onClick={() => setStep(step + 1)}>Line {step + 2} <ArrowRight size={13} /></button>
            : <button className="btn small" disabled={saving} onClick={save}><Save size={13} /> Save plan</button>}
        </div>
      </Card>
    </div>
  )
}
