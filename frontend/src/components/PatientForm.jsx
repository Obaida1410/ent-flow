// =========================================================
// PatientForm.jsx
// Add or edit a patient. For a child, the parent / guardian attributes
// appear (name, relation, phone, national id, work, education) plus
// school grade, birth history, vaccinations and weight.
//   <PatientForm patient={existingOrNull} onClose onSaved />
// =========================================================
import { useState } from 'react'
import { api } from '../services/api.js'
import { Modal, useToast } from './feedback.jsx'
import { Combo, Field, Select, PayerSelect } from './fields.jsx'

const EMPTY = {
  fullName: '', sex: '', dateOfBirth: '', phone: '', nationalId: '', residence: '', maritalStatus: '', occupation: '', payer: '', language: 'Arabic',
  bloodGroup: '', weightKg: '', isChild: false, guardianName: '', guardianRelation: '', guardianPhone: '', guardianNationalId: '',
  guardianOccupation: '', guardianEducation: '', schoolGrade: '', birthHistory: '', vaccinationStatus: '', notes: '',
}

export default function PatientForm({ patient = null, onClose, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState(() => {
    const start = { ...EMPTY }
    if (patient) for (const key of Object.keys(EMPTY)) start[key] = patient[key] ?? EMPTY[key]
    return start
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const input = (key, props = {}) => <input className="field" value={form[key] ?? ''} onChange={(e) => set(key)(e.target.value)} {...props} />

  // Consistency check (issue #13): warn when the weight does not fit the age.
  // It is only a warning: the form can still be saved.
  function ageInYears(dateOfBirth) {
    if (!dateOfBirth) return null
    const birth = new Date(dateOfBirth)
    if (Number.isNaN(birth.getTime())) return null
    const today = new Date()
    let age = today.getFullYear() - birth.getFullYear()
    const birthdayNotYet = today.getMonth() < birth.getMonth() ||
      (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())
    if (birthdayNotYet) age -= 1
    return age
  }

  function weightWarning() {
    const age = ageInYears(form.dateOfBirth)
    const weight = form.weightKg === '' ? NaN : Number(form.weightKg)
    if (age === null || age < 0 || Number.isNaN(weight)) return ''
    if (age >= 16) {
      if (weight < 30 || weight > 250) return `Please check: ${weight} kg is unusual for an adult of ${age} years.`
    } else {
      const maxChild = 20 + 8 * age
      if (weight > maxChild) return `Please check: ${weight} kg is unusual for a child of ${age} years (usually at most ${maxChild} kg).`
    }
    return ''
  }

  const warning = weightWarning()

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    const body = { ...form, weightKg: form.weightKg === '' ? null : Number(form.weightKg) }
    // Empty strings are sent as "no value"
    for (const key of Object.keys(body)) if (body[key] === '') body[key] = null
    body.fullName = form.fullName
    try {
      const saved = patient ? await api.patch(`/patients/${patient.id}`, body) : await api.post('/patients', body)
      toast.success(patient ? 'Patient updated' : 'Patient added')
      onSaved(saved)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={patient ? `Edit ${patient.fullName}` : 'Add patient'} onClose={onClose} width={760}>
      <form className="col" onSubmit={save}>
        <div className="form-grid">
          <div className="form-field wide"><Field label="Full name (first and last name)">{input('fullName', { required: true, autoFocus: true })}</Field></div>
          <Field label="Sex"><Select options={['Male', 'Female']} placeholder="Select sex" value={form.sex} onChange={set('sex')} /></Field>
          <Field label="Date of birth">{input('dateOfBirth', { type: 'date', max: new Date().toISOString().slice(0, 10) })}</Field>
          <Field label="Mobile (Egypt)">{input('phone', { placeholder: '010 1234 5678', inputMode: 'tel' })}</Field>
          <Field label="National ID / passport">{input('nationalId')}</Field>
          <Field label="Residence"><Combo field="residence" value={form.residence} onChange={set('residence')} /></Field>
          <Field label="Marital status"><Combo field="maritalStatus" value={form.maritalStatus} onChange={set('maritalStatus')} /></Field>
          <Field label="Work"><Combo field="occupation" value={form.occupation} onChange={set('occupation')} /></Field>
          <Field label="Payer"><PayerSelect value={form.payer} onChange={set('payer')} /></Field>
          <Field label="Language"><Combo field="language" value={form.language} onChange={set('language')} /></Field>
          <Field label="Blood group"><Combo field="bloodGroup" value={form.bloodGroup} onChange={set('bloodGroup')} allowCustom={false} /></Field>
          <Field label="Weight (kg)">{input('weightKg', { type: 'number', min: 0.5, max: 400, step: 0.1 })}</Field>
        </div>
        {warning && (
          <div role="status" style={{ background: '#fff8db', border: '1px solid #f0c36d', color: '#7a5b00', borderRadius: 8, padding: '8px 12px' }}>
            ⚠ {warning}
          </div>
        )}

        <label className="row center" style={{ marginTop: 4 }}>
          <input type="checkbox" checked={form.isChild} onChange={(e) => set('isChild')(e.target.checked)} />
          <b>This patient is a child</b> <span className="small">(adds parent / guardian details)</span>
        </label>

        {form.isChild && (
          <div className="card amber">
            <h3>Parent / guardian</h3>
            <div className="form-grid mt">
              <Field label="Guardian full name">{input('guardianName', { required: true })}</Field>
              <Field label="Relation"><Combo field="guardianRelation" value={form.guardianRelation} onChange={set('guardianRelation')} /></Field>
              <Field label="Guardian mobile">{input('guardianPhone', { required: true, placeholder: '010 1234 5678', inputMode: 'tel' })}</Field>
              <Field label="Guardian national ID">{input('guardianNationalId')}</Field>
              <Field label="Guardian work"><Combo field="occupation" value={form.guardianOccupation} onChange={set('guardianOccupation')} /></Field>
              <Field label="Guardian education"><Combo field="guardianEducation" value={form.guardianEducation} onChange={set('guardianEducation')} /></Field>
              <Field label="School grade"><Combo field="schoolGrade" value={form.schoolGrade} onChange={set('schoolGrade')} /></Field>
              <Field label="Birth history"><Combo field="birthHistory" value={form.birthHistory} onChange={set('birthHistory')} /></Field>
              <Field label="Vaccinations"><Combo field="vaccinationStatus" value={form.vaccinationStatus} onChange={set('vaccinationStatus')} /></Field>
            </div>
          </div>
        )}

        <Field label="Notes"><Combo field="patientNotes" value={form.notes || ''} onChange={set('notes')} placeholder="Pick or type a note" /></Field>
        {error && <div className="state error">{error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn outline" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={saving}>{saving ? 'Saving…' : patient ? 'Save changes' : 'Add patient'}</button>
        </div>
      </form>
    </Modal>
  )
}