// =========================================================
// NurseWorkspace.jsx  (wireframe W5, merged with W4)
// The nurse / assistant's day: today's patients with their tasks
// (vitals, audiogram, scans), endoscopy picture upload, and the
// scanned documents waiting for review.
// =========================================================
import { useState } from 'react'
import { Check, Upload, ArrowRight, Activity, Ear, ScanLine, Package } from 'lucide-react'
import { Card, Tag, Segmented, statusColor } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty, Modal, useToast } from '../../components/feedback.jsx'
import { Field } from '../../components/fields.jsx'
import PatientPicker from '../../components/PatientPicker.jsx'
import ProtectedImage from '../../components/scan/ProtectedImage.jsx'
import { formatTime, formatDate } from '../../components/clinical.jsx'
import { useClinic } from '../../context/ClinicContext.jsx'
import useLoad from '../../hooks/useLoad.js'
import { api } from '../../services/api.js'
import { useStockAlerts } from './Stock.jsx'

// True when an ISO time falls on today's local calendar day
const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString()

export default function NurseWorkspace({ user, onNavigate }) {
  const clinic = useClinic()
  const queue = useLoad(() => api.get('/queue'), [])
  const scans = useLoad(() => api.get('/documents', { reviewStatus: 'Needs review' }), [])
  const [vitalsFor, setVitalsFor] = useState(null)

  const items = queue.data ? queue.data.items.filter((a) => !['Cancelled', 'No-show'].includes(a.status)) : []
  const open = items.filter((a) => a.status !== 'Completed')
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="col grow">
        <h1>{greeting}, {user.fullName.split(' ')[0]}</h1>
        <p className="muted">{open.length} patients still to be seen today. {scans.data ? scans.data.length : 0} scanned documents need review.</p>

        <StockCard onOpen={() => onNavigate('stock')} />

        <EndoscopyCard />

        <Card>
          <h2>Today's patients</h2>
          <ErrorBox error={queue.error} onRetry={queue.reload} />
          {queue.loading && !queue.data && <Loading />}
          {queue.data && items.length === 0 && <Empty text="No appointments today" />}
          {items.length > 0 && (
            <div className="table-scroll mt"><table className="table">
              <thead><tr><th>Time</th><th>Patient</th><th>Reason</th><th>Status</th><th>Tasks</th></tr></thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.id}>
                    <td><b>{formatTime(a.startsAt)}</b></td>
                    <td><b>{a.patientName}</b>{a.room && <div className="small">{a.room}</div>}</td>
                    <td>{a.reason || a.visitType}</td>
                    <td><Tag color={statusColor(a.status)}>{a.status}</Tag></td>
                    <td>
                      <div className="row wrap" style={{ gap: 6 }}>
                        <button className="btn small outline" onClick={() => setVitalsFor(a)}><Activity size={13} /> Vitals</button>
                        <button className="btn small outline" onClick={() => { clinic.selectPatient(a.patientId); onNavigate('hearing') }}><Ear size={13} /> Audiogram</button>
                        <button className="btn small outline" onClick={() => { clinic.selectPatient(a.patientId); onNavigate('scan') }}><ScanLine size={13} /> Scan</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </Card>
      </div>

      <div className="col" style={{ width: 320 }}>
        <h2>Today's tasks</h2>
        {open.length === 0 && <div className="card inner muted">No open tasks.</div>}
        {open.slice(0, 8).map((a) => (
          <button key={a.id} className="list-item" onClick={() => setVitalsFor(a)}>
            <span className="grow" style={{ fontSize: 12.5 }}>Vitals, {a.patientName}</span>
            <ArrowRight size={14} />
          </button>
        ))}

        <Card>
          <h3>Scanned documents</h3>
          <p className="small" style={{ margin: '6px 0 10px' }}>Waiting for a person to check the read fields</p>
          <ErrorBox error={scans.error} />
          {scans.data && scans.data.length === 0 && <p className="small">Nothing waiting.</p>}
          <div className="col" style={{ gap: 6 }}>
            {(scans.data || []).slice(0, 8).map((d) => (
              <button key={d.id} className="list-item" onClick={() => { if (d.patientId) clinic.selectPatient(d.patientId); onNavigate('scan') }}>
                <ProtectedImage document={d} style={{ width: 36, height: 36 }} />
                <div className="grow"><b style={{ fontSize: 12.5 }}>{d.docType}</b><div className="small">{formatDate(d.createdAt)}, {formatTime(d.createdAt)}</div></div>
                <Tag color="soft-amber">Review</Tag>
              </button>
            ))}
          </div>
        </Card>
      </div>

      {vitalsFor && <VitalsModal appointment={vitalsFor} onClose={() => setVitalsFor(null)} />}
    </div>
  )
}

// Pictures from otoscopy / endoscopy, uploaded to the patient's documents
function EndoscopyCard() {
  const toast = useToast()
  const [patient, setPatient] = useState(null)
  const [exam, setExam] = useState('Otoscopy')
  const [side, setSide] = useState('Right')
  const [uploading, setUploading] = useState(false)
  const pictures = useLoad(() => (patient ? api.get('/documents', { patientId: patient.id, docType: 'Endoscopy picture' }) : Promise.resolve([])), [patient && patient.id])
  const today = (pictures.data || []).filter((d) => isToday(d.createdAt))

  async function upload(fileList) {
    const files = [...fileList]
    if (!files.length) return
    setUploading(true)
    let done = 0
    for (const file of files) {
      const form = new FormData()
      form.append('file', file)
      form.append('patientId', patient.id)
      form.append('docType', 'Endoscopy picture')
      form.append('label', `${exam}, ${side}`)
      try {
        await api.upload('/documents', form)
        done++
      } catch (err) {
        toast.error(`${file.name}: ${err.message}`)
      }
    }
    setUploading(false)
    if (done) toast.success(`${done} picture${done > 1 ? 's' : ''} saved to ${patient.fullName}'s record`)
    pictures.reload()
  }

  return (
    <Card>
      <div className="row between center">
        <h2>Endoscopy pictures</h2>
        {patient && (
          <label className={'btn small outline' + (uploading ? ' disabled' : '')} style={{ cursor: 'pointer' }}>
            <Upload size={13} /> {uploading ? 'Uploading…' : 'Add pictures'}
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden disabled={uploading} onChange={(e) => { upload(e.target.files); e.target.value = '' }} />
          </label>
        )}
      </div>

      <div className="endo-grid mt">
        <Card tone="amber">
          {patient ? (
            <div className="row center">
              <div className="grow"><b>{patient.fullName}</b><div className="small">{patient.fileNo}{patient.dateOfBirth ? `. DOB ${formatDate(patient.dateOfBirth)}` : ''}</div></div>
              <Tag color="blue"><Check size={11} /> Name and DOB confirmed?</Tag>
              <button className="btn small outline" onClick={() => setPatient(null)}>Change</button>
            </div>
          ) : (
            <PatientPicker placeholder="Choose the patient first" onPick={setPatient} />
          )}
        </Card>
        <div className="col" style={{ gap: 6 }}>
          <Segmented options={['Otoscopy', 'Nasal endoscopy', 'Laryngoscopy']} value={exam} onChange={setExam} />
          <Segmented options={['Right', 'Left', 'Both']} value={side} onChange={setSide} />
        </div>
      </div>

      <p className="small mt">Pictures only (JPG, PNG or WEBP). Originals are kept untouched. Each picture is labelled "{exam}, {side}".</p>
      {patient && pictures.loading && <Loading />}
      {patient && pictures.data && today.length === 0 && <p className="small mt">No pictures uploaded today for this patient.</p>}
      {today.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8, marginTop: 8 }}>
          {today.map((d) => (
            <div key={d.id} className="list-item" style={{ flexDirection: 'column', alignItems: 'stretch', padding: 7 }}>
              <ProtectedImage document={d} style={{ width: '100%', height: 66 }} />
              <div style={{ marginTop: 5 }}><Tag color="soft-blue">{d.label || 'Untagged'}</Tag></div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

// Vitals are saved on the visit the doctor opened today. Nurses cannot open visits.
function VitalsModal({ appointment, onClose }) {
  const toast = useToast()
  const visits = useLoad(() => api.get('/visits', { status: 'In progress' }), [])
  const visit = visits.data ? visits.data.find((v) => v.patientId === appointment.patientId && isToday(v.visitDate)) : null
  const [form, setForm] = useState({ weightKg: '', heightCm: '', bloodPressure: '', pulse: '', temperatureC: '', spo2: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  async function save(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    const vitals = {}
    for (const [key, value] of Object.entries(form)) if (value !== '') vitals[key] = key === 'bloodPressure' ? value.trim() : Number(value)
    try {
      await api.patch(`/visits/${visit.id}`, { vitals })
      toast.success(`Vitals saved for ${appointment.patientName}`)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`Vitals, ${appointment.patientName}`} onClose={onClose} width={520}>
      {visits.loading && <Loading />}
      <ErrorBox error={visits.error} />
      {visits.data && !visit && (
        <div className="state">The doctor has not opened today's visit for this patient yet. Vitals are saved on the visit, so please try again once the consultation has started.</div>
      )}
      {visit && (
        <form className="col" onSubmit={save}>
          <div className="form-grid">
            <Field label="Weight (kg)"><input className="field" type="number" step="0.1" min="0.5" max="400" value={form.weightKg} onChange={set('weightKg')} /></Field>
            <Field label="Height (cm)"><input className="field" type="number" min="30" max="250" value={form.heightCm} onChange={set('heightCm')} /></Field>
            <Field label="Blood pressure (mmHg)"><input className="field" placeholder="120/80" pattern="\d{2,3}/\d{2,3}" value={form.bloodPressure} onChange={set('bloodPressure')} /></Field>
            <Field label="Pulse (bpm)"><input className="field" type="number" min="20" max="250" value={form.pulse} onChange={set('pulse')} /></Field>
            <Field label="Temperature (°C)"><input className="field" type="number" step="0.1" min="30" max="45" value={form.temperatureC} onChange={set('temperatureC')} /></Field>
            <Field label="SpO₂ (%)"><input className="field" type="number" min="50" max="100" value={form.spo2} onChange={set('spo2')} /></Field>
          </div>
          {error && <div className="state error">{error}</div>}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn outline" onClick={onClose}>Cancel</button>
            <button className="btn" disabled={busy || Object.values(form).every((v) => v === '')}>{busy ? 'Saving…' : 'Save vitals'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}

// Stock items that need attention (finished, expired, low, expiring)
function StockCard({ onOpen }) {
  const stock = useLoad(() => api.get('/stock/alerts'), [])
  useStockAlerts(stock.data && stock.data.items)
  if (!stock.data || stock.error) return null
  const { counts, items, total } = stock.data
  if (!total) {
    return <div className="state row center" style={{ gap: 8 }}><Package size={16} /> Stock: everything is above its minimum and in date.</div>
  }
  const parts = [
    counts.out && `${counts.out} finished`, counts.expired && `${counts.expired} expired`,
    counts.low && `${counts.low} low`, counts.expiring && `${counts.expiring} expiring soon`,
  ].filter(Boolean)
  return (
    <Card tone={counts.out || counts.expired ? 'red' : 'amber'}>
      <div className="row between center wrap" style={{ gap: 10 }}>
        <div className="row center" style={{ gap: 10 }}>
          <Package size={20} />
          <div>
            <b>Stock needs attention</b>
            <div className="small">{parts.join(' · ')}: {items.slice(0, 3).map((i) => i.name).join(', ')}{items.length > 3 ? '…' : ''}</div>
          </div>
        </div>
        <button className="btn small" onClick={onOpen}>Open stock <ArrowRight size={13} /></button>
      </div>
    </Card>
  )
}
