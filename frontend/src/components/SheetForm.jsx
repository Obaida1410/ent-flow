// =========================================================
// SheetForm.jsx
// Draws the clinic's paper ENT sheet as a form. The layout comes from
// the backend (/api/reference/sheet), so the paper, the screen and the
// database use the same fields. Every field is a dropdown with search
// that also accepts typed values.
//
//   <SheetForm part="patient" value={data} onChange={setData} />   personal, past, family history
//   <SheetForm part="visit" value={sheet} onChange={setSheet} />   complaint ... diagnosis
// =========================================================
import { useEffect, useState } from 'react'
import { api } from '../services/api.js'
import { Combo, MultiCombo, LongText, SmartText } from './fields.jsx'
import { Loading, ErrorBox } from './feedback.jsx'

let schemaPromise = null
export function loadSchema() {
  if (!schemaPromise) schemaPromise = api.get('/reference/sheet').catch((error) => { schemaPromise = null; throw error })
  return schemaPromise
}

function visible(field, value) {
  if (!field.showIf) return true
  const current = value[field.showIf.field] || []
  return field.showIf.includesAny.some((x) => current.includes(x))
}

function FieldInput({ field, value, onChange }) {
  switch (field.kind) {
    case 'multi':
      return <MultiCombo field={field.options} label={field.label} value={value || []} onChange={onChange} />
    case 'long':
      return <LongText field={field.options} label={field.label} value={value || ''} onChange={onChange} />
    case 'number':
      return <input className="field" type="number" min={field.min} max={field.max} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} />
    case 'text':
      return <SmartText field={field.options} label={field.label} value={value || ''} onChange={onChange} />
    default:
      return <Combo field={field.options} label={field.label} value={value || ''} onChange={onChange} />
  }
}

// Right / Left pair, as on the paper sheet
function SidesInput({ field, value = {}, onChange }) {
  const set = (side, v) => onChange({ ...value, [side]: v })
  return (
    <div className="sides">
      <div><span className="side-tag rt">Rt</span><Combo field={field.options} value={value.right || ''} onChange={(v) => set('right', v)} /></div>
      <div><span className="side-tag lt">Lt</span><Combo field={field.options} value={value.left || ''} onChange={(v) => set('left', v)} /></div>
    </div>
  )
}

const FIGURES = {
  ear: { img: '/icons/ear.png', caption: 'Rt · Weber · Lt' },
  nose: { img: '/anatomy/nose-anterior.png', caption: 'Rt | Lt' },
  mallampati: { img: '/anatomy/oropharynx.png', caption: 'Mallampati I – IV' },
  larynx: { img: '/anatomy/larynx.png', caption: 'Indirect laryngoscopy' },
}

export default function SheetForm({ part, value, onChange, sections: only }) {
  const [schema, setSchema] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => { loadSchema().then(setSchema).catch(setError) }, [])

  if (error) return <ErrorBox error={error} />
  if (!schema) return <Loading text="Loading the sheet…" />

  const sections = schema.sections.filter((s) => s.part === part && (!only || only.includes(s.id)))
  const setField = (id, v) => {
    const next = { ...value }
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) delete next[id]
    else next[id] = v
    onChange(next)
  }
  const smokingIndex = value.cigarettesPerDay !== undefined && value.smokingYears !== undefined ? value.cigarettesPerDay * value.smokingYears : null

  return (
    <div className="col" style={{ gap: 14 }}>
      {sections.map((section) => (
        <div key={section.id} id={'sheet-' + section.id} className={'card sheet-section' + (section.group ? ' in-group' : '')}>
          <div className="row between center">
            <div>
              {section.group && <div className="sheet-eyebrow">{section.group}</div>}
              <h3 className="sheet-title">{section.title}</h3>
            </div>
            {section.figure && FIGURES[section.figure] && (
              <div className="sheet-figure"><img src={FIGURES[section.figure].img} alt="" /><span className="small">{FIGURES[section.figure].caption}</span></div>
            )}
          </div>
          <div className="sheet-grid">
            {section.fields.filter((f) => visible(f, value)).map((field) => {
              if (field.kind === 'computed') {
                return (
                  <div key={field.id} className="form-field">
                    <label className="label">{field.label}</label>
                    <div className="field readonly">{smokingIndex !== null ? smokingIndex : value.smokingIndex ?? 'Calculated from cigarettes/day × years'}</div>
                  </div>
                )
              }
              const wide = field.kind === 'long' || field.kind === 'sides' || field.kind === 'multi'
              return (
                <div key={field.id} className={'form-field' + (wide ? ' wide' : '')}>
                  <label className="label">{field.label}</label>
                  {field.kind === 'sides'
                    ? <SidesInput field={field} value={value[field.id]} onChange={(v) => setField(field.id, v.right || v.left ? v : undefined)} />
                    : <FieldInput field={field} value={value[field.id]} onChange={(v) => setField(field.id, v)} />}
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
