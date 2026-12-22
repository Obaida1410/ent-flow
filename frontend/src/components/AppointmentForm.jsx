// =========================================================
// AppointmentForm.jsx
// Book or move an appointment. Used by the reception queue, the
// schedule and the patient record.
//   <AppointmentForm initial={{ patientId, patientName, startsAt, id, ... }} onClose onSaved />
// With initial.id the appointment is updated (reschedule / status / cancel).
// The time is picked from a grid of free slots (SlotPicker), so a
// booked time cannot be chosen by mistake.
// =========================================================
import { useEffect, useState } from 'react'
import { api } from '../services/api.js'
import { Modal, useToast } from './feedback.jsx'
import { Combo, Field, Select } from './fields.jsx'
import { Segmented } from './ui.jsx'
import PatientPicker from './PatientPicker.jsx'
import SlotPicker from './schedule/SlotPicker.jsx'

const pad = (n) => String(n).padStart(2, '0')
// Date and time of an ISO string; a new booking without a time starts with no time chosen
function localParts(iso) {
  const d = iso ? new Date(iso) : new Date()
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: iso ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '' }
}
const DURATIONS = ['10', '15', '20', '30', '45', '60']
const STATUSES = ['Booked', 'Checked in', 'Waiting', 'In visit', 'Completed', 'No-show', 'Cancelled']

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
    if (!form.time) return setError('Choose a time')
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
    <Modal title={editing ? 'Change appointment' : 'New appointment'} onClose={onClose} width={680}>
      <form className="col" onSubmit={save}>
        <Field label="Patient">
          {patient
            ? <div className="row between center list-item"><b>{patient.fullName}</b>{!editing && <button type="button" className="btn small outline" onClick={() => setPatient(null)}>Change</button>}</div>
            : <PatientPicker autoFocus onPick={setPatient} />}
        </Field>
        <div className="appt-when">
          <div className="form-grid">
            <Field label="Date"><input className="field" type="date" value={form.date} onChange={(e) => set('date')(e.target.value)} required /></Field>
            {!editing && doctors.length > 0 && (
              <Field label="Doctor">
                <Select options={doctors.map((d) => ({ value: d.id, label: d.fullName }))} value={form.doctorId} onChange={set('doctorId')} required />
              </Field>
            )}
            <div className="form-field wide">
              <label className="label">Duration (minutes)</label>
              <Segmented options={DURATIONS} value={form.durationMin} onChange={set('durationMin')} />
            </div>
          </div>
          <div className="form-field mt">
            <label className="label">Time {form.time && <span className="time-picked">{form.time}</span>}</label>
            <SlotPicker date={form.date} doctorId={editing ? initial.doctorId : form.doctorId} durationMin={form.durationMin} value={form.time} onChange={set('time')} exceptId={initial.id} />
          </div>
        </div>
        <div className="form-grid">
          <Field label="Visit type"><Combo field="visitType" value={form.visitType} onChange={set('visitType')} /></Field>
          <Field label="Reason"><Combo field="appointmentReason" value={form.reason} onChange={set('reason')} /></Field>
          <Field label="Room"><Combo field="room" value={form.room} onChange={set('room')} /></Field>
          <Field label="Flag"><Combo field="appointmentFlag" value={form.flag} onChange={set('flag')} /></Field>
          {editing && <Field label="Status"><Select options={STATUSES} value={form.status} onChange={set('status')} required /></Field>}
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
