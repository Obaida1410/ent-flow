// =========================================================
// VisitDetails.jsx  (wireframe D4)
// Visit summary, clinical test results, treatment plan, weight and vitals.
// =========================================================
import { useEffect, useState } from 'react'
import { Card, Tag, statusColor } from '../../components/ui.jsx'
import { BarChart } from '../../components/Charts.jsx'
import { Combo, Field } from '../../components/fields.jsx'
import { Loading, ErrorBox, Empty, useToast } from '../../components/feedback.jsx'
import { NeedPatient, PatientCard, SummaryText, formatDate, formatDateTime, formatTime } from '../../components/clinical.jsx'
import { pureToneAverage, whoGrade } from '../../components/consultation/hearing.js'
import { api } from '../../services/api.js'
import { useClinic } from '../../context/ClinicContext.jsx'
import useLoad from '../../hooks/useLoad.js'

const LINE_NAMES = { 1: 'First line', 2: 'Second line', 3: 'Third line' }
const VITAL_FIELDS = [
  ['weightKg', 'Weight', 'kg'], ['heightCm', 'Height', 'cm'], ['bloodPressure', 'Blood pressure', 'mmHg'],
  ['pulse', 'Pulse', 'bpm'], ['temperatureC', 'Temperature', '°C'], ['spo2', 'SpO₂', '%'],
]

export default function VisitDetails({ onNavigate, user }) {
  const clinic = useClinic()
  const { patientId, visitId } = clinic
  const record = useLoad(() => (patientId ? api.get(`/patients/${patientId}/record`) : null), [patientId])
  const visitLoad = useLoad(() => (visitId ? api.get(`/visits/${visitId}`) : null), [visitId])

  if (!patientId) return <NeedPatient title="Visit details" text="Choose the patient whose visit you want to see." />
  if (record.loading && !record.data) return <Loading />
  if (record.error) return <ErrorBox error={record.error} onRetry={record.reload} />
  if (!record.data) return null

  const { patient, visits, audiograms } = record.data

  // No visit chosen yet: list this patient's visits
  if (!visitId) {
    return (
      <div className="col">
        <h1>Visit details</h1>
        <p className="muted">{patient.fullName}. Choose a visit.</p>
        {visits.length === 0 && <Empty text="This patient has no visits yet." />}
        {visits.map((v) => (
          <button key={v.id} className="list-item" onClick={() => clinic.selectVisit(patientId, v.id)}>
            <div className="grow"><b>{formatDateTime(v.visitDate)} · visit {v.visitNumber}</b><div className="small">{v.complaint || 'No complaint recorded'} · {v.diagnosis || 'no diagnosis'}</div></div>
            <Tag color={v.status === 'Completed' ? 'green' : 'blue'}>{v.status}</Tag>
          </button>
        ))}
      </div>
    )
  }

  if (visitLoad.loading && !visitLoad.data) return <Loading />
  if (visitLoad.error) return <ErrorBox error={visitLoad.error} onRetry={visitLoad.reload} />
  if (!visitLoad.data) return null
  const { visit, plans, summaries } = visitLoad.data
  const diagnoses = visits.filter((v) => v.diagnosis && v.id !== visit.id)
  const summary = summaries.find((s) => s.kind === 'visit')

  return (
    <div className="col">
      <div className="row between center">
        <h1>Visit details</h1>
        <div className="row center" style={{ gap: 8 }}>
          <Tag color={visit.status === 'Completed' ? 'green' : 'blue'}>{visit.status}, {formatTime(visit.visitDate)}</Tag>
          {user.role === 'doctor' && visit.status !== 'Completed' && <button className="btn small" onClick={() => onNavigate('consultation')}>Open consultation</button>}
          <button className="btn small outline" onClick={() => clinic.selectPatient(patientId)}>Other visits</button>
        </div>
      </div>

      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="col" style={{ width: 280, flex: 'none' }}>
          <PatientCard patient={patient} />
          <Card>
            <h3 style={{ marginBottom: 8 }}>Previous diagnoses</h3>
            {diagnoses.length === 0 && <p className="small">None recorded.</p>}
            {diagnoses.map((v) => (
              <div key={v.id} className="row between center" style={{ padding: '6px 0' }}>
                <span style={{ fontSize: 13 }}>{v.diagnosis}</span>
                <span className="small">{formatDate(v.visitDate)}</span>
              </div>
            ))}
          </Card>
        </div>

        <div className="col grow">
          <VisitSummaryCard visit={visit} />
          <TestResults audiogram={audiograms[0]} />
          <Card>
            <h2>Treatment plan</h2>
            {plans.length === 0 && <p className="small mt">No treatment plan recorded.</p>}
            <div className="grid-3 mt">
              {plans.map((p) => (
                <div key={p.line} className="card inner">
                  <div className="row between center"><b style={{ fontSize: 12.5 }}>{LINE_NAMES[p.line]}</b><Tag color={statusColor(p.status === 'Active' ? 'In visit' : p.status === 'Completed' ? 'Done' : p.status === 'Failed' ? 'Red' : '')}>{p.status}</Tag></div>
                  {p.approach && <div className="small mt">{p.approach}</div>}
                  <p style={{ fontSize: 12.5, marginTop: 4 }}>{p.plan}</p>
                  {p.medications && <div className="small mt">Medicines: {p.medications}</div>}
                  {p.switchIf && <div className="small">Switch if: {p.switchIf}</div>}
                </div>
              ))}
            </div>
          </Card>
          {summary && (
            <Card>
              <div className="row between center"><h2>Visit summary</h2><Tag color={summary.status === 'Approved' ? 'green' : 'soft-amber'}>{summary.status}</Tag></div>
              <div className="mt"><SummaryText text={summary.content} /></div>
            </Card>
          )}
        </div>

        <VitalsCard visit={visit} visits={visits} onSaved={visitLoad.reload} />
      </div>
    </div>
  )
}

function VisitSummaryCard({ visit }) {
  const sheet = visit.sheet || {}
  const note = visit.note || {}
  // Findings from the sheet that are not normal, shown as tags
  const tags = []
  const sideText = (v) => [v.right && `Rt ${v.right}`, v.left && `Lt ${v.left}`].filter(Boolean).join(', ')
  for (const [key, label] of [['earDischarge', 'Discharge'], ['earTenderness', 'Tenderness'], ['septum', 'Septum'], ['inferiorTurbinate', 'Turbinate']]) {
    if (sheet[key]) tags.push(`${label}: ${sideText(sheet[key])}`)
  }
  for (const key of ['tonsils', 'weber', 'mallampati']) if (sheet[key]) tags.push(sheet[key])
  for (const f of visit.examFindings || []) tags.push(f.finding + (f.location ? `, ${f.location}` : ''))
  const observation = [note['Ear exam'], note['Nose, throat']].filter(Boolean).join(' ')
  return (
    <Card>
      <h2>Summary</h2>
      <div className="small mt">Complaint</div>
      <p>{visit.complaint || note.Complaint || 'Not recorded'}</p>
      {sheet.hpi && <><div className="small mt">History of present illness</div><p>{sheet.hpi}</p></>}
      {tags.length > 0 && <div className="row wrap mt" style={{ gap: 6 }}>{tags.map((t) => <Tag key={t} color="soft-blue">{t}</Tag>)}</div>}
      <div className="small mt">Visit observation</div>
      <p>{observation || 'Not recorded'}</p>
      <div className="small mt">Diagnosis</div>
      <p><b>{visit.diagnosis || 'Not recorded'}</b></p>
    </Card>
  )
}

function TestResults({ audiogram }) {
  if (!audiogram) return <Card><h2>Clinical test results</h2><p className="small mt">No hearing test recorded for this patient.</p></Card>
  const right = pureToneAverage(audiogram.right)
  const left = pureToneAverage(audiogram.left)
  const tests = [
    { name: 'Pure-tone average, right', value: `${right} dB`, meaning: whoGrade(right), ok: right < 20, reference: 'normal < 20 dB (WHO 2021)' },
    { name: 'Pure-tone average, left', value: `${left} dB`, meaning: whoGrade(left), ok: left < 20, reference: 'normal < 20 dB (WHO 2021)' },
  ]
  if (audiogram.tympanometryRight) tests.push({ name: 'Tympanometry, right', value: audiogram.tympanometryRight, meaning: audiogram.tympanometryRight === 'Type A' ? 'Normal' : 'Abnormal trace', ok: audiogram.tympanometryRight === 'Type A', reference: 'ref. type A' })
  if (audiogram.tympanometryLeft) tests.push({ name: 'Tympanometry, left', value: audiogram.tympanometryLeft, meaning: audiogram.tympanometryLeft === 'Type A' ? 'Normal' : 'Abnormal trace', ok: audiogram.tympanometryLeft === 'Type A', reference: 'ref. type A' })
  return (
    <Card>
      <div className="row between center"><h2>Clinical test results</h2><span className="small">Audiogram {formatDate(audiogram.testDate)}</span></div>
      <div className="grid-3 mt">
        {tests.map((test) => (
          <div key={test.name} className="card inner">
            <b style={{ fontSize: 12.5 }}>{test.name}</b>
            <div className="card" style={{ textAlign: 'center', margin: '8px 0', padding: 10 }}>
              <div className="big-number">{test.value}</div>
              <div className="small">{test.meaning}</div>
            </div>
            <div className="row between center">
              <Tag color={test.ok ? 'green' : 'red'}>{test.ok ? 'Normal' : 'Needs attention'}</Tag>
              <span className="small">{test.reference}</span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

function VitalsCard({ visit, visits, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    const v = visit.vitals || {}
    setForm(Object.fromEntries(VITAL_FIELDS.map(([key]) => [key, v[key] !== undefined ? String(v[key]) : ''])))
  }, [visit])

  // Weight over time, oldest first
  const weights = [...visits].reverse().filter((v) => v.vitals && v.vitals.weightKg)
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))

  async function save() {
    setSaving(true)
    const vitals = {}
    for (const [key] of VITAL_FIELDS) if (form[key] !== '') vitals[key] = key === 'bloodPressure' ? form[key] : Number(form[key])
    try {
      await api.patch(`/visits/${visit.id}`, { vitals })
      toast.success('Vitals saved')
      onSaved()
    } catch (err) { toast.error(err) } finally { setSaving(false) }
  }

  return (
    <Card tone="sky" style={{ width: 300, flex: 'none' }}>
      <h3>Weight and vitals</h3>
      <div className="mt">
        {weights.length > 0
          ? <BarChart values={weights.map((v) => v.vitals.weightKg)} labels={weights.map((v) => formatDate(v.visitDate).slice(3))} height={110} highlightLast />
          : <p className="small">No weight recorded yet.</p>}
      </div>
      <div className="grid-2 mt">
        {VITAL_FIELDS.map(([key, label, unit]) => (
          <div key={key} className="card" style={{ padding: 10 }}>
            <div className="small">{label}</div>
            <b style={{ fontSize: 17 }}>{(visit.vitals || {})[key] ?? '—'}</b> <span className="small">{unit}</span>
          </div>
        ))}
      </div>
      <h3 className="mt">Record vitals</h3>
      <div className="grid-2 mt">
        {VITAL_FIELDS.map(([key, label, unit]) => (
          <Field key={key} label={`${label} (${unit})`}>
            {key === 'bloodPressure'
              ? <Combo options={['110/70', '120/80', '130/85', '140/90', '150/95']} value={form[key] || ''} onChange={set(key)} />
              : <input className="field" type="number" step="0.1" value={form[key] || ''} onChange={(e) => set(key)(e.target.value)} />}
          </Field>
        ))}
      </div>
      <button className="btn full mt" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save vitals'}</button>
    </Card>
  )
}
