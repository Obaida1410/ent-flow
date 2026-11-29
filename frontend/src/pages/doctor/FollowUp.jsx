// =========================================================
// FollowUp.jsx  (wireframe W9)
// Patients in follow-up programs, most urgent first. Click a patient
// to see why the alert was raised, the latest answers and the history.
// The level is decided by the backend rules (followupService.js).
// =========================================================
import { useEffect, useState } from 'react'
import { Phone, Plus } from 'lucide-react'
import { Card, Tag, statusColor } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty, Modal, useToast } from '../../components/feedback.jsx'
import { Combo, Field } from '../../components/fields.jsx'
import { formatDateTime } from '../../components/clinical.jsx'
import PatientPicker from '../../components/PatientPicker.jsx'
import AppointmentForm from '../../components/AppointmentForm.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

export default function FollowUp({ user }) {
  const { data, loading, error, reload } = useLoad(() => api.get('/followups'), [])
  const [selectedId, setSelectedId] = useState(null)
  const [creating, setCreating] = useState(false)

  if (loading && !data) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const list = data || []
  const selected = list.find((f) => f.id === selectedId) || list[0]

  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="col" style={{ width: 400 }}>
        <div className="row between center">
          <h1>Follow-up</h1>
          {user.role === 'doctor' && <button className="btn small" onClick={() => setCreating(true)}><Plus size={13} /> New program</button>}
        </div>
        <p className="muted">{list.filter((f) => f.level !== 'Green').length} patients need attention. Sorted by risk.</p>
        {list.length === 0 && <Empty text="No active follow-up programs" />}
        {list.map((f) => (
          <button
            key={f.id}
            className={'list-item' + (selected && f.id === selected.id ? ' selected' : '') + (f.level === 'Red' ? ' alert' : '')}
            onClick={() => setSelectedId(f.id)}
          >
            <Tag color={statusColor(f.level)}>{f.level}</Tag>
            <div className="grow">
              <b style={{ fontSize: 13 }}>{f.patientName}{f.isChild && f.patientAge !== null ? `, ${f.patientAge} y` : ''}</b>
              <div className="small">{f.program}, day {f.day} of {f.daysTotal}</div>
              <div style={{ fontSize: 12 }}>{f.lastCheckin && f.lastCheckin.note ? `Note: “${f.lastCheckin.note}”` : f.reason || 'No check-in yet'}</div>
            </div>
          </button>
        ))}
      </div>

      <div className="col grow">
        {selected && <Detail key={selected.id} followup={selected} onChanged={reload} />}
      </div>

      {creating && <NewProgram onClose={() => setCreating(false)} onSaved={() => { setCreating(false); reload() }} />}
    </div>
  )
}

function Detail({ followup, onChanged }) {
  const toast = useToast()
  const [patient, setPatient] = useState(null)
  const [booking, setBooking] = useState(false)
  const history = useLoad(() => api.get(`/followups/${followup.id}/checkins`), [followup.id])

  useEffect(() => {
    api.get(`/patients/${followup.patientId}`).then(setPatient).catch(() => setPatient(null))
  }, [followup.patientId])

  async function acknowledge() {
    try {
      await api.post(`/followups/${followup.id}/acknowledge`)
      toast.success('Alert acknowledged')
      onChanged()
    } catch (err) {
      toast.error(err)
    }
  }

  const phone = patient ? patient.phone || patient.guardianPhone : null
  const red = followup.level === 'Red'
  const last = followup.lastCheckin

  return (
    <>
      {/* A red alert fills the whole card in red */}
      <Card tone={red ? 'red' : 'blue'}>
        <div className="row center">
          <Tag color={statusColor(followup.level)}>{followup.level} alert</Tag>
          <div className="grow">
            <b style={{ fontSize: 16 }}>{followup.patientName}</b>
            <div className="small">{followup.program}, day {followup.day} of {followup.daysTotal}</div>
          </div>
          {followup.acknowledgedAt && <div className="small">Acknowledged by {followup.acknowledgedBy}, {formatDateTime(followup.acknowledgedAt)}</div>}
        </div>
        <div className="row mt" style={{ flexWrap: 'wrap' }}>
          <button className="btn white" onClick={acknowledge} disabled={Boolean(followup.acknowledgedAt)}>
            {followup.acknowledgedAt ? 'Acknowledged' : 'Acknowledge'}
          </button>
          {phone ? <a className="btn white" href={`tel:${phone.replace(/\s/g, '')}`}><Phone size={13} /> Call {phone}</a> : <button className="btn white" disabled><Phone size={13} /> No phone</button>}
          <button className="btn white" onClick={() => setBooking(true)}>Book urgent visit</button>
        </div>
      </Card>

      <Card tone={red ? 'red' : 'amber'}>
        <h3>Why this level</h3>
        <p style={{ marginTop: 6 }}>{followup.reason || 'Within normal recovery'}</p>
        {followup.missed > 0 && <p style={{ marginTop: 4 }}>Missed check-ins: {followup.missed}</p>}
        <p className="small mt">Typed notes are checked for warning words. This check can only raise the alert level, never lower it.</p>
      </Card>

      <Card>
        <div className="row between center">
          <h3>Latest answers</h3>
          {last && <span className="small">{formatDateTime(last.createdAt)}</span>}
        </div>
        {last ? (
          <div className="grid-4 mt">
            {[['Pain', last.pain !== null ? `${last.pain} of 10` : '—'], ['Bleeding', last.bleeding], ['Fluids', last.fluids], ['Temperature', last.temperature !== null ? `${last.temperature} °C` : '—']].map(([q, a]) => (
              <div key={q} className="card inner">
                <div className="small">{q}</div>
                <b>{a}</b>
              </div>
            ))}
          </div>
        ) : <p className="muted mt">The patient has not answered a check-in yet.</p>}
      </Card>

      <Card>
        <h3>Check-in history</h3>
        {history.loading && !history.data && <Loading />}
        {history.data && history.data.length === 0 && <p className="muted mt">No check-ins.</p>}
        {history.data && history.data.length > 0 && (
          <div className="table-scroll mt"><table className="table">
            <thead><tr><th>Date</th><th>Level</th><th>Pain</th><th>Bleeding</th><th>Fluids</th><th>Temp.</th><th>Note</th></tr></thead>
            <tbody>
              {history.data.map((c) => (
                <tr key={c.id}>
                  <td>{formatDateTime(c.created_at)}</td>
                  <td><Tag color={statusColor(c.level)}>{c.level}</Tag></td>
                  <td>{c.pain ?? '—'}</td>
                  <td>{c.bleeding}</td>
                  <td>{c.fluids}</td>
                  <td>{c.temperature ?? '—'}</td>
                  <td className="small">{c.note || ''}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Card>

      {booking && (
        <AppointmentForm
          initial={{ patientId: followup.patientId, patientName: followup.patientName, flag: 'Urgent', visitType: 'Urgent', reason: followup.program }}
          onClose={() => setBooking(false)}
          onSaved={() => setBooking(false)}
        />
      )}
    </>
  )
}

function NewProgram({ onClose, onSaved }) {
  const toast = useToast()
  const [patient, setPatient] = useState(null)
  const [program, setProgram] = useState('')
  const [days, setDays] = useState('14')
  const [error, setError] = useState('')

  async function save() {
    setError('')
    if (!patient || !program) return setError('Choose a patient and a program')
    try {
      await api.post('/followups', { patientId: patient.id, program, daysTotal: Number(days) })
      toast.success('Follow-up program started')
      onSaved()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <Modal title="New follow-up program" onClose={onClose} width={520}
      footer={<><button className="btn outline" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Start program</button></>}>
      <div className="col">
        <Field label="Patient">
          {patient ? <div className="list-item row between"><b>{patient.fullName}</b><button className="btn small outline" onClick={() => setPatient(null)}>Change</button></div> : <PatientPicker onPick={setPatient} />}
        </Field>
        <Field label="Program"><Combo field="followupProgram" value={program} onChange={setProgram} /></Field>
        <Field label="Days"><Combo options={['3', '5', '7', '10', '14', '21', '30']} value={days} onChange={setDays} /></Field>
        <p className="small">The patient (or parent) answers a daily check-in in the patient app.</p>
        {error && <div className="state error">{error}</div>}
      </div>
    </Modal>
  )
}
