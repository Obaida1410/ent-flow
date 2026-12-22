// =========================================================
// BeforeSurgery.jsx
// "Before your surgery" checklists (doctor and nurse). A checklist is
// built from the procedure (general items + procedure items, each
// with its guideline reference), can be edited for the patient, and
// is shown to the patient / parent in the patient app in English and
// Arabic, where they tick it off.
// =========================================================
import { useState } from 'react'
import { Plus, Trash2, ExternalLink, Save } from 'lucide-react'
import { Card, Tag, statusColor } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty, Modal, useToast } from '../../components/feedback.jsx'
import { Combo, Field, SmartText } from '../../components/fields.jsx'
import { formatDate } from '../../components/clinical.jsx'
import PatientPicker from '../../components/PatientPicker.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

const STATUSES = ['Scheduled', 'Ready', 'Done', 'Postponed']

export default function BeforeSurgery() {
  const { data, loading, error, reload } = useLoad(() => api.get('/surgery-preps'), [])
  const references = useLoad(() => api.get('/reference/clinical-references'), [])
  const [selectedId, setSelectedId] = useState(null)
  const [creating, setCreating] = useState(false)

  if (loading && !data) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const selected = data.find((p) => p.id === selectedId) || data[0]

  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="col" style={{ width: 340 }}>
        <div className="row between center">
          <h1>Before surgery</h1>
          <button className="btn small" onClick={() => setCreating(true)}><Plus size={13} /> New</button>
        </div>
        <p className="muted">Preparation checklists shared with the patient app.</p>
        {data.length === 0 && <Empty text="No surgery preparations yet" />}
        {data.map((p) => {
          const done = p.checklist.filter((i) => i.done).length
          return (
            <button key={p.id} className={'list-item' + (selected && selected.id === p.id ? ' selected' : '')} onClick={() => setSelectedId(p.id)}>
              <div className="grow">
                <b style={{ fontSize: 13 }}>{p.patientName}</b>
                <div className="small">{p.procedure}, {p.surgeryDate ? formatDate(p.surgeryDate) : 'date not set'}</div>
                <div className="bar" style={{ marginTop: 6 }}><div style={{ width: `${(done / Math.max(1, p.checklist.length)) * 100}%` }} /></div>
              </div>
              <Tag color={p.status === 'Ready' || p.status === 'Done' ? 'green' : p.status === 'Postponed' ? 'soft-amber' : statusColor(p.status)}>{p.status}</Tag>
            </button>
          )
        })}
      </div>

      <div className="col grow">
        {selected
          ? <PrepDetail key={selected.id + selected.updatedAt} prep={selected} references={references.data || []} onSaved={reload} />
          : <Card><Empty text="Create a checklist for a patient who is booked for surgery." /></Card>}
      </div>

      {creating && <NewPrep onClose={() => setCreating(false)} onSaved={(p) => { setCreating(false); setSelectedId(p.id); reload() }} />}
    </div>
  )
}

function PrepDetail({ prep, references, onSaved }) {
  const toast = useToast()
  const [checklist, setChecklist] = useState(prep.checklist)
  const [details, setDetails] = useState({ surgeryDate: prep.surgeryDate || '', arrivalTime: prep.arrivalTime || '', notes: prep.notes || '', status: prep.status })
  const [dirty, setDirty] = useState(false)
  const [newItem, setNewItem] = useState({ group: 'Other', text: '' })

  const change = (next) => { setChecklist(next); setDirty(true) }
  const setDetail = (key) => (value) => { setDetails((d) => ({ ...d, [key]: value })); setDirty(true) }
  const refById = Object.fromEntries(references.map((r) => [r.id, r]))

  async function save() {
    try {
      await api.patch(`/surgery-preps/${prep.id}`, { ...details, checklist })
      toast.success('Checklist saved')
      setDirty(false)
      onSaved()
    } catch (err) {
      toast.error(err)
    }
  }

  function addItem() {
    if (!newItem.text.trim()) return
    change([...checklist, { id: 'custom-' + Date.now(), group: newItem.group || 'Other', text: newItem.text.trim(), textAr: '', ref: 'clinic', done: false }])
    setNewItem({ group: newItem.group, text: '' })
  }

  const groups = [...new Set(checklist.map((i) => i.group))]
  const usedRefs = [...new Set(checklist.map((i) => i.ref).filter((r) => r && r !== 'clinic'))]
  const done = checklist.filter((i) => i.done).length

  return (
    <>
      <Card tone="sky">
        <div className="row between center">
          <div>
            <div style={{ fontSize: 18, fontWeight: 600 }}>{prep.patientName}</div>
            <div className="small">{prep.procedure} · {done} of {checklist.length} items done</div>
          </div>
          <button className="btn" disabled={!dirty} onClick={save}><Save size={13} /> {dirty ? 'Save changes' : 'Saved'}</button>
        </div>
        <div className="form-grid mt">
          <Field label="Surgery date"><input className="field" type="date" value={details.surgeryDate} onChange={(e) => setDetail('surgeryDate')(e.target.value)} /></Field>
          <Field label="Arrival time"><Combo options={['06:30', '07:00', '07:30', '08:00', '09:00', '10:00', '11:00', '12:00']} value={details.arrivalTime} onChange={setDetail('arrivalTime')} /></Field>
          <Field label="Status"><Combo options={STATUSES} value={details.status} onChange={setDetail('status')} /></Field>
          <div className="form-field wide"><Field label="Notes for the patient"><Combo field="surgeryNotes" value={details.notes} onChange={setDetail('notes')} placeholder="Pick or type a note" /></Field></div>
        </div>
      </Card>

      {groups.map((group) => (
        <Card key={group}>
          <h3>{group}</h3>
          <div className="col mt" style={{ gap: 6 }}>
            {checklist.filter((i) => i.group === group).map((item) => (
              <div key={item.id} className="list-item" style={{ alignItems: 'flex-start' }}>
                <input type="checkbox" checked={item.done} style={{ marginTop: 4 }} onChange={(e) => change(checklist.map((i) => (i.id === item.id ? { ...i, done: e.target.checked } : i)))} />
                <div className="grow">
                  <SmartText field="surgeryInstruction" label="Before-surgery instruction for the patient" style={{ padding: '6px 10px' }} value={item.text} onChange={(t) => change(checklist.map((i) => (i.id === item.id ? { ...i, text: t } : i)))} />
                  {item.textAr && <div className="small" dir="rtl" style={{ marginTop: 4 }}>{item.textAr}</div>}
                </div>
                <Tag color={item.ref === 'clinic' ? '' : 'soft-blue'}>{item.ref === 'clinic' ? 'Clinic policy' : item.ref}</Tag>
                <button className="icon-plain" title="Remove item" onClick={() => change(checklist.filter((i) => i.id !== item.id))}><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
        </Card>
      ))}

      <Card>
        <h3>Add an item</h3>
        <div className="row mt" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ width: 200 }}><Field label="Group"><Combo options={[...new Set([...groups, 'Fasting', 'Medicines', 'Tests', 'On the day', 'After surgery', 'Warning signs', 'Other'])]} value={newItem.group} onChange={(group) => setNewItem({ ...newItem, group })} /></Field></div>
          <div className="grow"><Field label="Instruction"><Combo field="surgeryInstruction" value={newItem.text} onChange={(text) => setNewItem({ ...newItem, text })} placeholder="Pick or type an instruction" /></Field></div>
          <button className="btn outline" onClick={addItem}><Plus size={13} /> Add</button>
        </div>
      </Card>

      {usedRefs.length > 0 && (
        <Card>
          <h3>References</h3>
          <div className="col mt" style={{ gap: 8 }}>
            {usedRefs.map((id) => {
              const ref = refById[id]
              if (!ref) return <div key={id} className="small">{id}</div>
              return (
                <div key={id} style={{ fontSize: 12.5 }}>
                  <Tag color="soft-blue">{id}</Tag> {ref.authors} {ref.title}. <i>{ref.journal}</i>, {ref.year}.{' '}
                  {ref.link && <a href={ref.link} target="_blank" rel="noreferrer">{ref.doi ? `doi:${ref.doi}` : 'link'} <ExternalLink size={11} /></a>}
                  {ref.note && <div className="small">{ref.note}</div>}
                </div>
              )
            })}
          </div>
        </Card>
      )}
    </>
  )
}

function NewPrep({ onClose, onSaved }) {
  const toast = useToast()
  const procedures = useLoad(() => api.get('/reference/surgery-procedures'), [])
  const [patient, setPatient] = useState(null)
  const [procedure, setProcedure] = useState('')
  const [surgeryDate, setSurgeryDate] = useState('')
  const [arrivalTime, setArrivalTime] = useState('')
  const [error, setError] = useState('')

  async function save() {
    setError('')
    if (!patient || !procedure) return setError('Choose a patient and a procedure')
    try {
      const saved = await api.post('/surgery-preps', { patientId: patient.id, procedure, surgeryDate: surgeryDate || undefined, arrivalTime: arrivalTime || undefined })
      toast.success('Checklist created and shared with the patient')
      onSaved(saved)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <Modal title="New surgery preparation" onClose={onClose} width={560}
      footer={<><button className="btn outline" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Create checklist</button></>}>
      <div className="col">
        <Field label="Patient">
          {patient ? <div className="list-item row between"><b>{patient.fullName}</b><button className="btn small outline" onClick={() => setPatient(null)}>Change</button></div> : <PatientPicker onPick={setPatient} />}
        </Field>
        <Field label="Procedure" hint="Procedures with a ready checklist are listed; any other procedure gets the general items.">
          <Combo options={procedures.data ? procedures.data.procedures : []} value={procedure} onChange={setProcedure} />
        </Field>
        <div className="form-grid">
          <Field label="Surgery date"><input className="field" type="date" value={surgeryDate} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setSurgeryDate(e.target.value)} /></Field>
          <Field label="Arrival time"><Combo options={['06:30', '07:00', '07:30', '08:00', '09:00', '10:00']} value={arrivalTime} onChange={setArrivalTime} /></Field>
        </div>
        {error && <div className="state error">{error}</div>}
      </div>
    </Modal>
  )
}
