// =========================================================
// Referrals.jsx  (wireframe W17)
// Referrals coming in and going out, the editable letter, printing and
// a FHIR R4 export of the patient data that goes with the letter.
// The letter has no signature line.
// =========================================================
import { useEffect, useState } from 'react'
import { Check, Download, Printer, Plus, Save } from 'lucide-react'
import { Card, Tag } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty, Modal, useToast } from '../../components/feedback.jsx'
import { Combo, Field, SmartText } from '../../components/fields.jsx'
import { formatDate } from '../../components/clinical.jsx'
import PatientPicker from '../../components/PatientPicker.jsx'
import { buildReferralBundle, downloadJson } from '../../components/schedule/fhirBundle.js'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

// Loads what the letter needs. Reception cannot open the clinical
// record, so for them only the patient's identity is used.
async function loadRecord(patientId) {
  try {
    return await api.get(`/patients/${patientId}/record`)
  } catch (error) {
    if (error.status !== 403) throw error
    return { patient: await api.get(`/patients/${patientId}`), allergies: [], medications: [], visits: [], audiograms: [], limited: true }
  }
}

function draftLetter(record, referral, user) {
  const p = record.patient
  const visit = (record.visits || [])[0]
  const audiogram = (record.audiograms || [])[0]
  const lines = [
    `To: ${referral.counterpart}`,
    `Patient: ${p.fullName}, ${(p.sex || '').toLowerCase()}${p.dateOfBirth ? `, DOB ${formatDate(p.dateOfBirth)}` : ''}, file ${p.fileNo}`,
    p.isChild && p.guardianName ? `Guardian: ${p.guardianName}${p.guardianRelation ? ` (${p.guardianRelation})` : ''}, ${p.guardianPhone || ''}` : null,
    '',
    `Reason: ${referral.reason || ''}`,
    '',
    visit ? `Presentation: ${visit.complaint || 'not recorded'}.` : null,
    visit && visit.diagnosis ? `Working diagnosis: ${visit.diagnosis}.` : null,
    audiogram ? `Audiogram ${formatDate(audiogram.testDate)}: right ${audiogram.right.map((v) => v ?? '–').join('/')} dB, left ${audiogram.left.map((v) => v ?? '–').join('/')} dB (250 Hz to 8 kHz).` : null,
    '',
    `Allergies: ${record.allergies && record.allergies.length ? record.allergies.map((a) => `${a.substance}${a.reaction ? ` (${a.reaction})` : ''}`).join(', ') : record.limited ? 'see clinical record' : 'none known'}`,
    `Medicines: ${record.medications && record.medications.filter((m) => m.status === 'Continue').length ? record.medications.filter((m) => m.status === 'Continue').map((m) => `${m.name}${m.dose ? ` ${m.dose}` : ''}`).join(', ') : record.limited ? 'see clinical record' : 'none'}`,
    '',
    `Referring clinician: ${user.fullName}, ${user.title || ''}`,
  ]
  return lines.filter((l) => l !== null).join('\n')
}

export default function Referrals({ user }) {
  const { data, loading, error, reload } = useLoad(() => api.get('/referrals'), [])
  const [selectedId, setSelectedId] = useState(null)
  const [creating, setCreating] = useState(false)

  if (loading && !data) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const incoming = data.filter((r) => r.direction === 'Incoming')
  const outgoing = data.filter((r) => r.direction === 'Outgoing')
  const selected = data.find((r) => r.id === selectedId) || outgoing[0] || incoming[0]

  const item = (r) => (
    <button key={r.id} className={'list-item' + (selected && selected.id === r.id ? ' selected' : '')} onClick={() => setSelectedId(r.id)}>
      <div className="grow">
        <b style={{ fontSize: 13 }}>{r.patientName}</b>
        <div className="small">{r.direction === 'Incoming' ? 'From' : 'To'}: {r.counterpart}</div>
        <div style={{ fontSize: 12 }}>{r.reason}</div>
      </div>
      <Tag color={r.status === 'Draft' ? '' : r.direction === 'Incoming' ? 'soft-blue' : 'green'}>{r.status}</Tag>
    </button>
  )

  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="col no-print" style={{ width: 340 }}>
        <div className="row between center">
          <h1>Referrals</h1>
          <button className="btn small" onClick={() => setCreating(true)}><Plus size={13} /> New</button>
        </div>
        <h3>Incoming</h3>
        {incoming.length === 0 && <p className="small">No incoming referrals.</p>}
        {incoming.map(item)}
        <h3>Outgoing</h3>
        {outgoing.length === 0 && <p className="small">No outgoing referrals.</p>}
        {outgoing.map(item)}
      </div>

      {selected
        ? <ReferralDetail key={selected.id} referral={selected} user={user} onSaved={reload} />
        : <Card style={{ flex: 1 }}><Empty text="No referrals yet" action={<button className="btn small" onClick={() => setCreating(true)}>+ New referral</button>} /></Card>}

      {creating && <NewReferral onClose={() => setCreating(false)} onSaved={(r) => { setCreating(false); setSelectedId(r.id); reload() }} />}
    </div>
  )
}

function ReferralDetail({ referral, user, onSaved }) {
  const toast = useToast()
  const [record, setRecord] = useState(null)
  const [letter, setLetter] = useState(referral.letter || '')
  const [status, setStatus] = useState(referral.status)
  // v2.6: only the doctor writes or edits the letter; reception prints, exports and sends
  const canEdit = user.role === 'doctor'
  const [editing, setEditing] = useState(canEdit && !referral.letter)
  const [error, setError] = useState(null)

  useEffect(() => {
    loadRecord(referral.patientId)
      .then((r) => {
        setRecord(r)
        if (!referral.letter && canEdit) setLetter(draftLetter(r, referral, user))
      })
      .catch(setError)
  }, [referral, user])

  async function save(nextStatus = status) {
    try {
      await api.patch(`/referrals/${referral.id}`, { letter, status: nextStatus })
      setStatus(nextStatus)
      setEditing(false)
      toast.success('Referral saved')
      onSaved()
    } catch (err) {
      toast.error(err)
    }
  }

  function exportBundle(full = false) {
    const bundle = buildReferralBundle({ record, referral, letter, full })
    downloadJson(bundle, `referral-${referral.id}-${full ? 'full-record' : 'letter'}-fhir.json`)
    api.post(`/patients/${referral.patientId}/record-export`, { referralId: referral.id, scope: full ? 'full' : 'referral' }).catch(() => {})
  }

  if (error) return <div className="grow"><ErrorBox error={error} /></div>
  if (!record) return <div className="grow"><Loading /></div>

  const exported = ['Patient', 'Encounter', 'Condition', 'AllergyIntolerance', 'MedicationStatement', 'Observation (audiogram, labs)', 'DocumentReference (letter, history + intake)']
  return (
    <>
      <Card style={{ flex: 1, padding: 32, lineHeight: 1.6 }}>
        <div className="print-sheet">
          <div className="row between">
            <div className="logo" style={{ margin: 0, fontSize: 20 }}>ENT<span>Flow</span></div>
            <div className="small" style={{ textAlign: 'right' }}>{formatDate(referral.updatedAt)}<br />Ref {referral.id}<br />{referral.direction}</div>
          </div>
          <hr style={{ border: 0, borderTop: '1px solid #e5ebf3', margin: '14px 0' }} />
          {editing
            ? <SmartText multiline rows={18} label="Referral letter" value={letter} onChange={setLetter} />
            : <div style={{ whiteSpace: 'pre-wrap', fontSize: 13.5 }}>{letter || 'No letter text yet.'}</div>}
          {record.limited && <p className="small mt no-print">Clinical details are added by the doctor.</p>}
        </div>
      </Card>

      <div className="col no-print" style={{ width: 280 }}>
        <Card>
          <Field label="Status"><Combo field="referralStatus" value={status} onChange={(v) => save(v)} /></Field>
        </Card>
        <Card tone="blue">
          <h3>Export for other systems (FHIR R4)</h3>
          <div className="col mt" style={{ gap: 6, fontSize: 12.5 }}>
            {exported.map((name) => <div key={name} className="row center"><Check size={13} /> {name}</div>)}
          </div>
          <p className="small mt">Only the parts present in the record are included.</p>
          <button className="btn white full mt" onClick={() => exportBundle(false)}><Download size={13} /> Letter + latest visit</button>
          <button className="btn white full mt" onClick={() => exportBundle(true)} title="All visits, lab results with units and dates, patient history and the latest intake">
            <Download size={13} /> Full record
          </button>
          <p className="small mt">Full record adds every visit, lab results ({(record.labs || []).length}), patient history and the latest intake, so the other clinic does not repeat the intake.</p>
        </Card>
        {canEdit && (editing
          ? <button className="btn" onClick={() => save()}><Save size={13} /> Save letter</button>
          : <button className="btn outline" onClick={() => setEditing(true)}>Edit letter</button>)}
        <button className="btn outline" onClick={() => window.print()}><Printer size={13} /> Print letter</button>
        {referral.direction === 'Outgoing' && status === 'Draft' && <button className="btn" onClick={() => save('Sent')}>Mark as sent</button>}
      </div>
    </>
  )
}

function NewReferral({ onClose, onSaved }) {
  const toast = useToast()
  const [patient, setPatient] = useState(null)
  const [direction, setDirection] = useState('Outgoing')
  const [counterpart, setCounterpart] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  async function save() {
    setError('')
    if (!patient || !counterpart) return setError('Choose a patient and who the referral is to / from')
    try {
      const saved = await api.post('/referrals', { patientId: patient.id, direction, counterpart, reason })
      toast.success('Referral created')
      onSaved(saved)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <Modal title="New referral" onClose={onClose} width={560}
      footer={<><button className="btn outline" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Create</button></>}>
      <div className="col">
        <Field label="Patient">
          {patient ? <div className="list-item row between"><b>{patient.fullName}</b><button className="btn small outline" onClick={() => setPatient(null)}>Change</button></div> : <PatientPicker onPick={setPatient} />}
        </Field>
        <Field label="Direction"><Combo options={['Outgoing', 'Incoming']} value={direction} onChange={setDirection} allowCustom={false} /></Field>
        <Field label={direction === 'Outgoing' ? 'Refer to' : 'Referred from'}><Combo field="referralCounterpart" value={counterpart} onChange={setCounterpart} /></Field>
        <Field label="Reason"><Combo field="referralReason" value={reason} onChange={setReason} /></Field>
        {error && <div className="state error">{error}</div>}
      </div>
    </Modal>
  )
}
