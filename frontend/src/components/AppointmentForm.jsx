// =========================================================
// AppointmentForm.jsx
// Book or move an appointment. Used by the reception queue, the
// schedule and the patient record.
//   <AppointmentForm initial={{ patientId, patientName, startsAt, id, ... }} onClose onSaved />
// With initial.id the appointment is updated (reschedule / status / cancel).
// =========================================================
import { useEffect, useState } from 'react'
import { api } from '../services/api.js'
import { Modal, useToast } from './feedback.jsx'
import { Combo, Field } from './fields.jsx'
import PatientPicker from './PatientPicker.jsx'

const pad = (n) => String(n).padStart(2, '0')
function localParts(iso) {
  const d = iso ? new Date(iso) : new Date(Date.now() + 3600000)
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(Math.floor(d.getMinutes() / 10) * 10)}` }
}
const TIMES = []
for (let h = 8; h <= 20; h++) for (const m of ['00', '10', '20', '30', '40', '50']) TIMES.push(`${pad(h)}:${m}`)

export default function AppointmentForm({ initial = {}, onClose, onSaved }) {
  const toast = useToast()
  const editing = Boolean(initial.id)
  const start = localParts(initial.startsAt)
  const [patient, setPatient] = useState(initial.patientId ? { id: initial.patientId, fullName: initial.patientName } : null)
  const [doctors, setDoctors] = useState([])
  const [form, setForm] = useState({
    date: start.date, time: start.time, durationMin: String(initial.durationMin || 20), doctorId: initial.doctorId || '',
    reason: initial.reason || '', visitType: initial.visitType || (initial.flag === 'Urgent' ? 'Urgent' : 'New consultation'),
    room: initial.room || '', flag: initial.flag || '', notes: initial.notes || '', status: initial.status || 'Booked', cancelReason: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))

  useEffect(() => {
    api.get('/doctors').then((list) => {
      setDoctors(list)
      setForm((f) => (f.doctorId || !list.length ? f : { ...f, doctorId: list[0].id }))
    }).catch(() => {})
  }, [])

  async function save(e) {
    e.preventDefault()
    if (!patient) return setError('Choose a patient')
    setSaving(true)
    setError('')
    const startsAt = new Date(`${form.date}T${form.time}:00`).toISOString()
    const body = {
      startsAt, durationMin: Number(form.durationMin), reason: form.reason, visitType: form.visitType, room: form.room, flag: form.flag, notes: form.notes,
    }
    try {
      const saved = editing
        ? await api.patch(`/appointments/${initial.id}`, { ...body, status: form.status, cancelReason: form.status === 'Cancelled' ? form.cancelReason : undefined })
        : await api.post('/appointments', { ...body, patientId: patient.id, doctorId: form.doctorId || undefined })
      toast.success(editing ? 'Appointment updated' : 'Appointment booked')
      onSaved(saved)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={editing ? 'Change appointment' : 'New appointment'} onClose={onClose} width={620}>
      <form className="col" onSubmit={save}>
        <Field label="Patient">
          {patient
            ? <div className="row between center list-item"><b>{patient.fullName}</b>{!editing && <button type="button" className="btn small outline" onClick={() => setPatient(null)}>Change</button>}</div>
            : <PatientPicker autoFocus onPick={setPatient} />}
        </Field>
        <div className="form-grid">
          <Field label="Date"><input className="field" type="date" value={form.date} onChange={(e) => set('date')(e.target.value)} required /></Field>
          <Field label="Time"><Combo options={TIMES} value={form.time} onChange={set('time')} allowCustom={false} /></Field>
          <Field label="Duration (minutes)"><Combo options={['10', '15', '20', '30', '45', '60']} value={form.durationMin} onChange={set('durationMin')} /></Field>
          {!editing && (
            <Field label="Doctor">
              <Combo options={doctors.map((d) => d.fullName)} value={(doctors.find((d) => d.id === form.doctorId) || {}).fullName || ''} onChange={(name) => set('doctorId')((doctors.find((d) => d.fullName === name) || {}).id || '')} allowCustom={false} />
            </Field>
          )}
          <Field label="Visit type"><Combo field="visitType" value={form.visitType} onChange={set('visitType')} /></Field>
          <Field label="Reason"><Combo field="appointmentReason" value={form.reason} onChange={set('reason')} /></Field>
          <Field label="Room"><Combo field="room" value={form.room} onChange={set('room')} /></Field>
          <Field label="Flag"><Combo field="appointmentFlag" value={form.flag} onChange={set('flag')} /></Field>
          {editing && <Field label="Status"><Combo field="appointmentStatus" value={form.status} onChange={set('status')} allowCustom={false} /></Field>}
          {editing && form.status === 'Cancelled' && <Field label="Cancel reason"><Combo field="cancelReason" value={form.cancelReason} onChange={set('cancelReason')} /></Field>}
          <div className="form-field wide"><Field label="Notes"><Combo field="appointmentNotes" value={form.notes} onChange={set('notes')} placeholder="Pick or type a note" /></Field></div>
        </div>
        {error && <div className="state error">{error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn outline" onClick={onClose}>Close</button>
          <button className="btn" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Book appointment'}</button>
        </div>
      </form>
    </Modal>
  )
}
