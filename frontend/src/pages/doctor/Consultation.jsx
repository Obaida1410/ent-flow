// =========================================================
// Consultation.jsx  (wireframe W2)
// Visit header on top, then the tabs, ordered by the SOAP documentation
// process (Lecture 4: Subjective -> Objective -> Assessment -> Plan):
//   Medical sheet       the clinic's paper ENT sheet as structured fields
//   Examination         mark ear / nose / throat pictures, add findings
//   Conversation & note record and transcribe, structured note by organ
//   Decision support    rules + AI suggestions, accepted or rejected
//   Treatment plan      first, second and third line
//   Summary             post-appointment summary, complete the visit
// The header buttons save the sheet, the note and the findings together.
// =========================================================
import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Calendar, ChevronDown, ChevronUp, Play } from 'lucide-react'
import { Card, Tag, Avatar } from '../../components/ui.jsx'
import ExamWorkspace from '../../components/ExamWorkspace.jsx'
import SheetForm, { loadSchema } from '../../components/SheetForm.jsx'
import SectionNav from '../../components/SectionNav.jsx'
import { LongText } from '../../components/fields.jsx'
import { Loading, ErrorBox, useToast } from '../../components/feedback.jsx'
import { NeedPatient, formatDateTime, formatDate } from '../../components/clinical.jsx'
import TranscriptPanel from '../../components/consultation/TranscriptPanel.jsx'
import DecisionSupport from '../../components/consultation/DecisionSupport.jsx'
import TreatmentPlan from '../../components/consultation/TreatmentPlan.jsx'
import VisitSummary from '../../components/consultation/VisitSummary.jsx'
import LiveSupport from '../../components/consultation/LiveSupport.jsx'
import { useAlerts } from '../../components/Alerts.jsx'
import { useClinic } from '../../context/ClinicContext.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

// Each tab belongs to one SOAP step (S, O, A, P); Summary closes the visit
const TABS = ['Medical sheet', 'Conversation & note', 'Examination', 'Decision support', 'Treatment plan', 'Summary']
const SOAP = {
  'Medical sheet': { letter: 'S', hint: 'Subjective: complaint & history' },
  'Conversation & note': { letter: 'S', hint: 'Subjective: what the patient says' },
  Examination: { letter: 'O', hint: 'Objective: examination findings' },
  'Decision support': { letter: 'A', hint: 'Assessment: diagnosis & checks' },
  'Treatment plan': { letter: 'P', hint: 'Plan: 1st, 2nd, 3rd line' },
  Summary: { letter: '✓', hint: 'Sign off the visit' },
}
// Structured note in sections by organ, in the same order as the medical sheet
// (doctor's request): complaint & history, diagnosis, examination per organ, plan.
const NOTE_SECTIONS = [
  { key: 'Complaint', label: 'Complaint', group: 'Complaint & history', phrases: 'complaint' },
  { key: 'History', label: 'History of present illness', group: 'Complaint & history', phrases: 'hpiPhrases' },
  { key: 'Diagnosis', label: 'Diagnosis', phrases: 'diagnosis' },
  { key: 'Ear exam', label: 'Ear', group: 'Examination', phrases: 'earOthers', exam: true },
  { key: 'Nose exam', label: 'Nose', group: 'Examination', phrases: 'septum', exam: true },
  { key: 'Throat exam', label: 'Throat (oropharynx)', group: 'Examination', phrases: 'tonsils', exam: true },
  { key: 'Larynx & neck exam', label: 'Larynx, head & neck', group: 'Examination', phrases: 'indirectLaryngoscopy', exam: true },
  { key: 'Plan', label: 'Treatment & follow-up', phrases: 'treatment' },
]
const NOTE_FIELDS = NOTE_SECTIONS.map((n) => n.key)
// Which note field each exam area writes into
const NOTE_FIELD_FOR_REGION = { ear: 'Ear exam', nose: 'Nose exam', throat: 'Throat exam' }
const noteId = (key) => 'note-' + key.toLowerCase().replace(/[^a-z]+/g, '-')
const NOTE_NAV = [{ id: 'conversation-recorder', label: 'Conversation recording' }]
  .concat(NOTE_SECTIONS.map((n) => ({ id: noteId(n.key), label: n.label, group: n.group ? 'Structured note: ' + n.group : 'Structured note' })))

export default function Consultation({ onNavigate }) {
  const clinic = useClinic()
  const { patientId, visitId } = clinic
  const record = useLoad(() => (patientId ? api.get(`/patients/${patientId}/record`) : null), [patientId])

  if (!patientId) return <NeedPatient title="Consultation" text="Choose the patient to start or continue a consultation." />
  if (record.loading && !record.data) return <Loading />
  if (record.error) return <ErrorBox error={record.error} onRetry={record.reload} />
  if (!record.data) return null
  if (!visitId) return <StartVisit record={record.data} />
  return <VisitWorkspace key={visitId} visitId={visitId} record={record.data} reloadRecord={record.reload} onNavigate={onNavigate} />
}

// No visit chosen: continue an open one or start a new one
function StartVisit({ record }) {
  const clinic = useClinic()
  const toast = useToast()
  const open = record.visits.filter((v) => v.status === 'In progress')
  async function start() {
    try {
      const visit = await api.post('/visits', { patientId: record.patient.id })
      clinic.selectVisit(record.patient.id, visit.id)
    } catch (err) { toast.error(err) }
  }
  return (
    <Card style={{ maxWidth: 640 }}>
      <h2>Consultation for {record.patient.fullName}</h2>
      {open.length > 0 && <p className="muted mt">Continue an open visit, or start a new one.</p>}
      <div className="col mt" style={{ gap: 8 }}>
        {open.map((v) => (
          <button key={v.id} className="list-item" onClick={() => clinic.selectVisit(record.patient.id, v.id)}>
            <div className="grow"><b>{formatDateTime(v.visitDate)} · visit {v.visitNumber}</b><div className="small">{v.complaint || 'No complaint yet'}</div></div>
            <Tag color="blue">In progress</Tag>
          </button>
        ))}
      </div>
      <button className="btn mt" onClick={start}><Play size={14} /> Start new visit</button>
    </Card>
  )
}

function VisitWorkspace({ visitId, record, reloadRecord, onNavigate }) {
  const toast = useToast()
  const { raise } = useAlerts()
  const visitLoad = useLoad(() => api.get(`/visits/${visitId}`), [visitId], { live: false })
  const [tab, setTab] = useState(TABS[0])
  const [sheet, setSheet] = useState(null)
  const [note, setNote] = useState(null)
  const [findings, setFindings] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [suggestedTemplate, setSuggestedTemplate] = useState('')
  const loadedFor = useRef(null)

  const { patient, allergies } = record

  // Fill the editable copies once, when the visit first arrives
  useEffect(() => {
    const data = visitLoad.data
    if (!data || loadedFor.current === data.visit.id) return
    loadedFor.current = data.visit.id
    setSheet(data.visit.sheet || {})
    setNote(Object.fromEntries(NOTE_FIELDS.map((f) => [f, (data.visit.note || {})[f] || ''])))
    setFindings(data.visit.examFindings || [])
  }, [visitLoad.data])

  // The allergy pops up in red as soon as the consultation opens
  useEffect(() => {
    for (const a of allergies) {
      raise({ id: `allergy-${patient.id}-${a.id}`, title: `Allergy: ${a.substance.toLowerCase()}`, text: `${patient.fullName} reacts to ${a.substance}${a.reaction ? ` (${a.reaction.toLowerCase()}${a.severity ? ', ' + a.severity.toLowerCase() : ''})` : ''}.${/penicillin|amoxicillin/i.test(a.substance) ? ' Avoid amoxicillin and co-amoxiclav.' : ''}` })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient.id])

  if (visitLoad.error) return <ErrorBox error={visitLoad.error} onRetry={visitLoad.reload} />
  if (!visitLoad.data || sheet === null) return <Loading />
  const { visit, plans, suggestions, transcripts, summaries, prescriptions } = visitLoad.data

  const change = (setter) => (value) => { setter(value); setDirty(true) }
  const updateNoteField = (field, text) => { setNote((n) => ({ ...n, [field]: text })); setDirty(true) }

  // A finding added in the Examination tab is also written into the note
  function addExamFinding(regionId, text) {
    const field = NOTE_FIELD_FOR_REGION[regionId]
    setNote((old) => ({ ...old, [field]: old[field] ? old[field] + '\n' + text : text }))
    setDirty(true)
  }

  function copyToNote(field, text) {
    setNote((old) => ({ ...old, [field]: old[field] ? old[field] + '\n' + text : text }))
    setDirty(true)
    setTab('Conversation & note')
    toast.success(`Copied into "${field}". Save to keep it.`)
  }

  async function save(label = 'Saved') {
    setSaving(true)
    try {
      const updated = await api.patch(`/visits/${visit.id}`, { sheet, note, examFindings: findings })
      setSheet(updated.sheet)
      setDirty(false)
      toast.success(label)
      visitLoad.reload()
      reloadRecord()
    } catch (err) { toast.error(err) } finally { setSaving(false) }
  }

  // After a suggestion changes the visit on the server, take its diagnosis list
  async function afterSuggestion(refreshSheet) {
    visitLoad.reload()
    if (!refreshSheet) return
    const data = await api.get(`/visits/${visitId}`).catch(() => null)
    if (data) setSheet((s) => ({ ...s, diagnosis: data.visit.sheet.diagnosis }))
  }

  const previousFindings = record.visits
    .filter((v) => v.id !== visit.id)
    .flatMap((v) => (v.examFindings || []).map((f) => ({ ...f, date: v.visitDate })))
  const complaint = visit.complaint || (sheet.complaint || []).join(', ')

  return (
    <div className="col" style={{ gap: 0 }}>
      {/* Visit header */}
      <div className="visit-header">
        <Avatar name={patient.fullName} />
        <div>
          <div className="row center wrap" style={{ gap: 10 }}>
            <span style={{ fontSize: 19, fontWeight: 600 }}>{patient.fullName}</span>
            <Tag color="soft-blue">Visit {visit.visitNumber}</Tag>
            {allergies.map((a) => <Tag key={a.id} color="red"><AlertTriangle size={12} /> Allergy: {a.substance.toLowerCase()}</Tag>)}
            {visit.status === 'Completed' && <Tag color="green">Completed</Tag>}
          </div>
          <div className="small" style={{ marginTop: 3 }}>
            ID {patient.id} &nbsp;|&nbsp; {patient.age ?? '?'} years &nbsp;|&nbsp; {patient.sex || '—'} &nbsp;|&nbsp; {complaint || 'Complaint not recorded'}
          </div>
        </div>
        <div className="grow" />
        <div className="visit-date">
          <Calendar size={18} color="#64748b" />
          <div>
            <div className="small">Visit date</div>
            <b>{formatDateTime(visit.visitDate)}</b>
          </div>
        </div>
        <button className="btn outline" disabled={saving} onClick={() => save('Draft saved')}>Save draft</button>
        <button className="btn" disabled={saving} onClick={() => save('Visit saved')}>{saving ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button>
      </div>

      <div className="soap-tabs" role="tablist">
        {TABS.map((t, i) => (
          <button key={t} role="tab" aria-selected={t === tab} title={SOAP[t].hint} className={'soap-tab soap-' + SOAP[t].letter.replace('✓', 'done') + (t === tab ? ' on' : '')} onClick={() => setTab(t)}>
            <span className="soap-letter">{SOAP[t].letter}</span>
            <span className="soap-text"><b>{i + 1}. {t}</b><span>{SOAP[t].hint}</span></span>
          </button>
        ))}
      </div>

      <div className={'consult-body' + (tab === 'Decision support' ? ' no-live' : '')}>
      <div className="consult-main">
      {/* Tabs are hidden, not removed, so marks and typing are kept when switching */}
      <div style={{ display: tab === 'Medical sheet' ? 'block' : 'none' }}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div style={{ width: 200, flex: 'none' }}><SheetNav /></div>
          <div className="col grow">
            <PatientHistoryBlock patientId={patient.id} />
            <SheetForm part="visit" value={sheet} onChange={change(setSheet)} />
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" disabled={saving} onClick={() => save('Sheet saved')}>Save sheet</button>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: tab === 'Examination' ? 'block' : 'none' }}>
        <ExamWorkspace
          complaint={complaint}
          patientId={patient.id}
          visitId={visit.id}
          initialFindings={findings}
          previousFindings={previousFindings}
          onChange={change(setFindings)}
          onRecord={addExamFinding}
        />
      </div>

      <div className="row" style={{ alignItems: 'flex-start', display: tab === 'Conversation & note' ? 'flex' : 'none' }}>
        <div style={{ width: 200, flex: 'none' }}><SectionNav title="Conversation sections" items={NOTE_NAV} /></div>
        <div className="col grow" style={{ gap: 14 }}>
          <div id="conversation-recorder" className="row wrap" style={{ alignItems: 'flex-start' }}>
            <TranscriptPanel visitId={visit.id} patientId={patient.id} transcripts={transcripts} onReload={visitLoad.reload} noteFields={NOTE_FIELDS} onCopyToNote={copyToNote} />
          </div>
          <Card>
            <h3>Structured note</h3>
            <p className="small">In sections, like the medical sheet. Findings marked in the Examination tab are added to the right organ.</p>
            <div className="col mt" style={{ gap: 14 }}>
              {NOTE_SECTIONS.map((n, i) => (
                <div key={n.key}>
                  {n.group && (i === 0 || NOTE_SECTIONS[i - 1].group !== n.group) && <div className="sheet-eyebrow" style={{ marginBottom: 6 }}>{n.group}</div>}
                  <div id={noteId(n.key)} className={n.group ? 'note-sub' : ''}>
                    <label className="label">{n.label}</label>
                    <LongText field={n.phrases} rows={n.exam ? 3 : 2} value={note[n.key]} placeholder={n.exam ? 'Not examined yet' : 'Not recorded yet'} onChange={(text) => updateNoteField(n.key, text)} />
                  </div>
                </div>
              ))}
            </div>
            <button className="btn full mt" disabled={saving} onClick={() => save('Note saved')}>{dirty ? 'Save note' : 'Note saved'}</button>
          </Card>
        </div>
      </div>

      <div style={{ display: tab === 'Decision support' ? 'block' : 'none' }}>
        <DecisionSupport visitId={visit.id} suggestions={suggestions} onChanged={afterSuggestion} beforeRun={dirty ? () => save('Saved before running the checks') : null} />
      </div>

      <div style={{ display: tab === 'Treatment plan' ? 'block' : 'none' }}>
        <TreatmentPlan visitId={visit.id} plans={plans} onSaved={visitLoad.reload} suggestedTemplate={suggestedTemplate} />
      </div>

      <div style={{ display: tab === 'Summary' ? 'block' : 'none' }}>
        <VisitSummary beforeGenerate={dirty ? () => save('Visit saved') : null} visit={visit} summaries={summaries} prescriptions={prescriptions} onNavigate={onNavigate} onChanged={() => { visitLoad.reload(); reloadRecord() }} />
      </div>
      </div>

      {/* Live decision support beside every step (hidden on the full Decision support tab) */}
      {tab !== 'Decision support' && tab !== 'Summary' && (
        <LiveSupport
          visitId={visit.id}
          sheet={sheet}
          note={note}
          findings={findings}
          onAddDiagnosis={(label) => { setSheet((s) => ({ ...s, diagnosis: [...(s.diagnosis || []).filter((d) => d !== label), label] })); setDirty(true); toast.success(`Added "${label}" to the diagnosis. Save to keep it.`) }}
          onUseTemplate={(title) => { setSuggestedTemplate(title); setTab('Treatment plan') }}
          onOpenFull={() => setTab('Decision support')}
        />
      )}
      </div>
    </div>
  )
}

// Left list of the medical sheet: patient history, then the visit sections
// from the sheet layout, the examinations grouped under "Examination"
function SheetNav() {
  const [sections, setSections] = useState(null)
  useEffect(() => { loadSchema().then((schema) => setSections(schema.sections.filter((s) => s.part === 'visit'))).catch(() => setSections([])) }, [])
  if (!sections) return null
  const items = [{ id: 'sheet-patient-history', label: 'Patient history' }]
    .concat(sections.map((s) => ({ id: 'sheet-' + s.id, label: s.title, group: s.group })))
  return <SectionNav title="Sheet sections" items={items} />
}

// Personal data, past and family history: saved once per patient
function PatientHistoryBlock({ patientId }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [data, setData] = useState(null)
  const [updatedAt, setUpdatedAt] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let current = true
    setData(null); setUpdatedAt(null) // never show the previous patient's history (drugs) while loading
    api.get(`/patients/${patientId}/history`).then((h) => { if (current) { setData(h.data); setUpdatedAt(h.updatedAt) } }).catch((err) => toast.error(err))
    return () => { current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId])

  async function save() {
    setSaving(true)
    try {
      const h = await api.put(`/patients/${patientId}/history`, { data })
      setData(h.data)
      setUpdatedAt(h.updatedAt)
      toast.success('Patient history saved')
    } catch (err) { toast.error(err) } finally { setSaving(false) }
  }

  return (
    <Card tone="sky" id="sheet-patient-history">
      <button className="row between center" style={{ width: '100%', border: 0, background: 'none', padding: 0 }} onClick={() => setOpen(!open)}>
        <div style={{ textAlign: 'start' }}>
          <h3>Patient history (personal, past, family)</h3>
          <div className="small">Saved once per patient{updatedAt ? `, last updated ${formatDate(updatedAt)}` : ', not filled yet'}</div>
        </div>
        {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>
      {open && data && (
        <div className="mt">
          <SheetForm part="patient" value={data} onChange={setData} />
          <div className="row mt" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save patient history'}</button>
          </div>
        </div>
      )}
    </Card>
  )
}
