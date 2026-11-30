// =========================================================
// PatientRecord.jsx  (wireframe D3)
// Identity, previous diagnoses, medical history with allergies in red,
// medications, hearing chart, recent files and the history summary.
// Everything comes from GET /api/patients/:id/record.
// =========================================================
import { useEffect, useState } from 'react'
import { Pill, Plus, X, Pencil, CalendarPlus, Sparkles, Check, FileText } from 'lucide-react'
import { Card, Tag, Segmented, statusColor } from '../../components/ui.jsx'
import { Audiogram } from '../../components/Charts.jsx'
import { Combo, Field } from '../../components/fields.jsx'
import { Loading, ErrorBox, Empty, Modal, useToast } from '../../components/feedback.jsx'
import { NeedPatient, PatientCard, SummaryText, formatDate } from '../../components/clinical.jsx'
import SheetForm from '../../components/SheetForm.jsx'
import PatientForm from '../../components/PatientForm.jsx'
import AppointmentForm from '../../components/AppointmentForm.jsx'
import { DrugSearch } from '../../components/consultation/DrugSearch.jsx'
import { api, fileObjectUrl, openProtectedFile } from '../../services/api.js'
import { useClinic } from '../../context/ClinicContext.jsx'
import useLoad from '../../hooks/useLoad.js'

// Short history-sheet values shown in the history table (item, field id)
const HISTORY_ROWS = [
  ['Medical problems', 'medicalProblems'], ['Drugs', 'drugs'], ['Operations (ENT)', 'operationsRelated'],
  ['Operations (other)', 'operationsNotRelated'], ['Family history', 'familyHistory'], ['Habits', 'habits'], ['Smoking index', 'smokingIndex'], ['Work', 'work'],
]
const FREQ_LABELS = ['250', '500', '1k', '2k', '4k', '8k']

export default function PatientRecord({ user, onNavigate }) {
  const clinic = useClinic()
  const toast = useToast()
  const patientId = clinic.patientId
  const { data, loading, error, reload } = useLoad(() => (patientId ? api.get(`/patients/${patientId}/record`) : null), [patientId])
  const [modal, setModal] = useState(null)   // 'patient' | 'appointment' | 'history' | 'allergy' | 'medication'
  const isDoctor = user.role === 'doctor'

  if (!patientId) return <NeedPatient />
  if (loading && !data) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return null

  const { patient, allergies, medications, history, visits, audiograms, documents, summaries, intake } = data
  const diagnoses = visits.filter((v) => v.diagnosis)

  async function startConsultation() {
    try {
      const visit = await api.post('/visits', { patientId })
      clinic.selectVisit(patientId, visit.id)
      onNavigate('consultation')
    } catch (err) { toast.error(err) }
  }

  async function removeAllergy(id) {
    try { await api.del(`/patients/${patientId}/allergies/${id}`); toast.success('Allergy removed'); reload() } catch (err) { toast.error(err) }
  }

  async function setMedicationStatus(id, status) {
    try { await api.patch(`/patients/${patientId}/medications/${id}`, { status }); reload() } catch (err) { toast.error(err) }
  }

  async function confirmIntake() {
    try { await api.post(`/intakes/${intake.id}/confirm`); toast.success('Intake confirmed and added to the record'); reload() } catch (err) { toast.error(err) }
  }

  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      {/* Left column: who the patient is */}
      <div className="col" style={{ width: 280, flex: 'none' }}>
        <PatientCard patient={patient} />
        <div className="row" style={{ gap: 6 }}>
          <button className="btn small outline grow" onClick={() => setModal('patient')}><Pencil size={13} /> Edit</button>
          <button className="btn small outline grow" onClick={() => setModal('appointment')}><CalendarPlus size={13} /> Book</button>
        </div>
        <Card>
          <h3 style={{ marginBottom: 8 }}>Previous diagnoses</h3>
          {diagnoses.length === 0 && <p className="small">None recorded yet.</p>}
          <div className="col" style={{ gap: 6 }}>
            {diagnoses.map((v) => (
              <div key={v.id} className="list-item">
                <div className="grow">
                  <b style={{ fontSize: 13 }}>{v.diagnosis}</b>
                  <div className="small">{formatDate(v.visitDate)}</div>
                </div>
                <Tag color={v.status === 'Completed' ? 'green' : 'soft-amber'}>{v.status === 'Completed' ? 'Done' : 'Active'}</Tag>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h3 style={{ marginBottom: 8 }}>Visits</h3>
          {visits.length === 0 && <p className="small">No visits yet.</p>}
          <div className="col" style={{ gap: 6 }}>
            {visits.map((v) => (
              <button key={v.id} className="list-item" onClick={() => { clinic.selectVisit(patientId, v.id); onNavigate('visit') }}>
                <div className="grow">
                  <b style={{ fontSize: 13 }}>{formatDate(v.visitDate)} · visit {v.visitNumber}</b>
                  <div className="small">{v.complaint || 'No complaint recorded'}</div>
                </div>
                <Tag color={statusColor(v.status === 'Completed' ? 'Done' : 'In visit')}>{v.status}</Tag>
              </button>
            ))}
          </div>
        </Card>
      </div>

      {/* Middle column: history and medicines */}
      <div className="col grow">
        <div className="row between center">
          <h2>Medical history and allergies</h2>
          <div className="row" style={{ gap: 6 }}>
            {isDoctor && <button className="btn small outline" onClick={() => setModal('history')}><Pencil size={13} /> Edit medical history</button>}
            {isDoctor && <button className="btn small" onClick={startConsultation}>Start consultation</button>}
          </div>
        </div>

        {intake && intake.status === 'Submitted' && (
          <Card tone="amber">
            <div className="row between center">
              <div><b>Intake from the patient</b><div className="small">Sent {formatDate(intake.createdAt)}. Waiting for your confirmation.</div></div>
              {isDoctor && <button className="btn small" onClick={confirmIntake}><Check size={13} /> Confirm into record</button>}
            </div>
            <IntakeAnswers answers={intake.answers} />
          </Card>
        )}

        <Card>
          <div className="table-scroll"><table className="table">
            <thead>
              <tr><th>Item</th><th>Answer</th><th>Detail</th><th /></tr>
            </thead>
            <tbody>
              {/* Allergies first, with the red "allergy" row style */}
              {allergies.map((a) => (
                <tr key={a.id} className="allergy">
                  <td><b>Allergy, {a.type.toLowerCase()}</b></td>
                  <td><Tag color="red">{a.substance}</Tag></td>
                  <td>{[a.reaction, a.severity].filter(Boolean).join(', ')}</td>
                  <td style={{ width: 30 }}>{isDoctor && <button className="icon-plain" style={{ color: '#fff' }} title="Remove" onClick={() => removeAllergy(a.id)}><X size={14} /></button>}</td>
                </tr>
              ))}
              {HISTORY_ROWS.map(([label, key]) => {
                const value = history.data[key]
                const text = Array.isArray(value) ? value.join(', ') : value
                const answer = text === undefined || text === null || text === '' ? 'Unknown' : (/^none$/i.test(text) ? 'No' : 'Yes')
                return (
                  <tr key={key}>
                    <td>{label}</td>
                    <td><Tag color={answer === 'Yes' ? 'soft-blue' : answer === 'Unknown' ? 'soft-amber' : ''}>{answer}</Tag></td>
                    <td className="small" colSpan={2}>{answer === 'Yes' ? String(text) : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
          {isDoctor && <button className="btn small outline mt" onClick={() => setModal('allergy')}><Plus size={13} /> Add allergy</button>}
        </Card>

        <Card>
          <div className="row between center" style={{ marginBottom: 8 }}>
            <h3>Medications</h3>
            {isDoctor && <button className="btn small outline" onClick={() => setModal('medication')}><Plus size={13} /> Add medication</button>}
          </div>
          {medications.length === 0 && <p className="small">No medications recorded.</p>}
          <div className="col" style={{ gap: 6 }}>
            {medications.map((m) => (
              <div key={m.id} className="list-item med-row">
                <div className="row center" style={{ gap: 10, minWidth: 0 }}>
                  <div className="soft-icon" style={{ width: 32, height: 32 }}><Pill size={16} /></div>
                  <div className="grow">
                    <b style={{ fontSize: 13 }}>{m.name}</b>
                    <div className="small">{[m.dose, m.source].filter(Boolean).join(' · ')}</div>
                  </div>
                  {!isDoctor && <Tag color={statusColor(m.status)}>{m.status}</Tag>}
                </div>
                {isDoctor && <Segmented options={['Continue', 'Changed', 'Stopped']} value={m.status} onChange={(s) => setMedicationStatus(m.id, s)} />}
              </div>
            ))}
          </div>
        </Card>

        <HistorySummary patientId={patientId} summaries={summaries.filter((s) => s.kind === 'history')} canApprove={isDoctor} onChanged={reload} />
      </div>

      {/* Right column: hearing and files */}
      <div className="col" style={{ width: 340, flex: 'none' }}>
        <Card tone="amber">
          <h3>Hearing, right vs left</h3>
          {audiograms.length ? (
            <>
              <Audiogram data={{ frequencies: FREQ_LABELS, right: audiograms[0].right, left: audiograms[0].left }} width={320} height={210} compact />
              <div className="small"><span style={{ color: '#d2334a' }}>O right</span> and <span style={{ color: '#2f57c7' }}>X left</span> · {formatDate(audiograms[0].testDate)}</div>
            </>
          ) : <p className="small mt">No audiogram recorded.</p>}
        </Card>
        <Card>
          <h3 style={{ marginBottom: 8 }}>Recent files</h3>
          {documents.length === 0 && <p className="small">No files uploaded.</p>}
          <div className="grid-2">
            {documents.slice(0, 6).map((d) => <FileThumb key={d.id} doc={d} />)}
          </div>
        </Card>
      </div>

      {modal === 'patient' && <PatientForm patient={patient} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload() }} />}
      {modal === 'appointment' && <AppointmentForm initial={{ patientId, patientName: patient.fullName }} onClose={() => setModal(null)} onSaved={() => setModal(null)} />}
      {modal === 'history' && <HistoryModal patientId={patientId} initial={history.data} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload() }} />}
      {modal === 'allergy' && <AllergyModal patientId={patientId} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload() }} />}
      {modal === 'medication' && <MedicationModal patientId={patientId} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload() }} />}
    </div>
  )
}

function IntakeAnswers({ answers = {} }) {
  const parts = []
  if (answers.history) parts.push(...Object.entries(answers.history).map(([item, answer]) => `${item}: ${answer}`))
  if (answers.medicines && answers.medicines.length) parts.push(`Medicines: ${answers.medicines.join(', ')}`)
  if (answers.allergies && answers.allergies.length) parts.push(`Allergies: ${answers.allergies.map((a) => a.substance).join(', ')}`)
  if (!parts.length) return null
  return <div className="row wrap mt" style={{ gap: 6 }}>{parts.map((p) => <Tag key={p}>{p}</Tag>)}</div>
}

// A picture thumbnail loaded with the access token; other files show an icon
function FileThumb({ doc }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let active = true
    let objectUrl = null
    if (doc.mimeType.startsWith('image/')) {
      fileObjectUrl(doc.url).then((u) => { objectUrl = u; if (active) setUrl(u) }).catch(() => {})
    }
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [doc.url, doc.mimeType])
  return (
    <button className="list-item" style={{ flexDirection: 'column', alignItems: 'stretch', padding: 6 }} onClick={() => openProtectedFile(doc.url).catch(() => {})}>
      {url ? <img src={url} alt={doc.label || doc.docType} style={{ height: 80, objectFit: 'cover', borderRadius: 8 }} />
        : <div className="placeholder" style={{ height: 80, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><FileText size={22} color="#2f74d6" /></div>}
      <div className="small" style={{ marginTop: 4 }}>{doc.label || doc.docType}</div>
    </button>
  )
}

function HistorySummary({ patientId, summaries, canApprove, onChanged }) {
  const toast = useToast()
  const latest = summaries[0]
  const [text, setText] = useState(latest ? latest.content : '')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setText(latest ? latest.content : '') }, [latest])

  async function run(action) {
    setBusy(true)
    try {
      await action()
      onChanged()
    } catch (err) { toast.error(err) } finally { setBusy(false) }
  }

  return (
    <Card>
      <div className="row between center">
        <h3>History summary</h3>
        <div className="row center" style={{ gap: 6 }}>
          {latest && <span className="ai-badge"><Sparkles size={11} /> {latest.source}</span>}
          {latest && <Tag color={latest.status === 'Approved' ? 'green' : 'soft-amber'}>{latest.status}</Tag>}
        </div>
      </div>
      {!latest && <p className="small mt">No summary yet. It is written from the record and stays a draft until you approve it.</p>}
      {latest && latest.status === 'Draft' && canApprove
        ? <textarea className="field mt" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        : latest && <div className="mt"><SummaryText text={latest.content} /></div>}
      {canApprove && (
        <div className="row mt" style={{ justifyContent: 'flex-end' }}>
          <button className="btn small outline" disabled={busy} onClick={() => run(() => api.post('/summaries', { kind: 'history', patientId }))}>
            <Sparkles size={13} /> {latest ? 'Generate again' : 'Generate summary'}
          </button>
          {latest && latest.status === 'Draft' && (
            <button className="btn small" disabled={busy} onClick={() => run(async () => {
              if (text !== latest.content) await api.patch(`/summaries/${latest.id}`, { content: text })
              await api.post(`/summaries/${latest.id}/approve`)
              toast.success('Summary approved')
            })}><Check size={13} /> Approve</button>
          )}
        </div>
      )}
    </Card>
  )
}

function HistoryModal({ patientId, initial, onClose, onSaved }) {
  const toast = useToast()
  const [data, setData] = useState(initial || {})
  const [saving, setSaving] = useState(false)
  async function save() {
    setSaving(true)
    try {
      await api.put(`/patients/${patientId}/history`, { data })
      toast.success('Medical history saved')
      onSaved()
    } catch (err) { toast.error(err) } finally { setSaving(false) }
  }
  return (
    <Modal title="Medical history (personal, past and family)" onClose={onClose} width={900}
      footer={<><button className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save history'}</button></>}>
      <SheetForm part="patient" value={data} onChange={setData} />
    </Modal>
  )
}

function AllergyModal({ patientId, onClose, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState({ type: 'Drug', substance: '', reaction: '', severity: '' })
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  async function save() {
    try {
      await api.post(`/patients/${patientId}/allergies`, form)
      toast.success('Allergy added')
      onSaved()
    } catch (err) { toast.error(err) }
  }
  return (
    <Modal title="Add allergy" onClose={onClose} width={520}
      footer={<><button className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={!form.substance} onClick={save}>Add allergy</button></>}>
      <div className="form-grid">
        <Field label="Type"><Combo field="allergyType" value={form.type} onChange={set('type')} /></Field>
        <Field label="Substance"><Combo field="allergen" value={form.substance} onChange={set('substance')} /></Field>
        <Field label="Reaction"><Combo field="allergyReaction" value={form.reaction} onChange={set('reaction')} /></Field>
        <Field label="Severity"><Combo field="allergySeverity" value={form.severity} onChange={set('severity')} /></Field>
      </div>
    </Modal>
  )
}

function MedicationModal({ patientId, onClose, onSaved }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [dose, setDose] = useState('')
  const [doses, setDoses] = useState([])
  async function save() {
    try {
      await api.post(`/patients/${patientId}/medications`, { name, dose, status: 'Continue' })
      toast.success('Medication added')
      onSaved()
    } catch (err) { toast.error(err) }
  }
  return (
    <Modal title="Add current medication" onClose={onClose} width={560}
      footer={<><button className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={!name} onClick={save}>Add medication</button></>}>
      <div className="col">
        <Field label="Medicine">
          {name
            ? <div className="list-item"><Pill size={15} color="#2f74d6" /><b className="grow">{name}</b><button className="icon-plain" onClick={() => setName('')}><X size={14} /></button></div>
            : <DrugSearch onPick={(drug) => { setName(drug.name); setDoses(drug.doses || []) }} />}
        </Field>
        <Field label="Dose and timing"><Combo options={doses.length ? doses : undefined} field={doses.length ? undefined : 'dose'} value={dose} onChange={setDose} /></Field>
      </div>
    </Modal>
  )
}
