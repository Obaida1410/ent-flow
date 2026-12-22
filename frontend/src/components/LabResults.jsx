// =========================================================
// LabResults.jsx  (v2.7, doctor's request)
// Lab results of one patient from the database: newest first, grouped
// by test so the same test can be compared over time. The unit is fixed
// per test (the server sets it), the date is required, and each result
// shows who entered it.
// =========================================================
import { useEffect, useState } from 'react'
import { FlaskConical, Plus, Trash2 } from 'lucide-react'
import { Card } from './ui.jsx'
import { Field } from './fields.jsx'
import { Modal, useToast } from './feedback.jsx'
import { formatDate } from './clinical.jsx'
import { api } from '../services/api.js'

let testsPromise = null
const loadTests = () => (testsPromise ||= api.get('/reference/lab-tests').catch((e) => { testsPromise = null; throw e }))

export default function LabResults({ patientId, labs = [], canWrite, onChanged, visitId = null }) {
  const toast = useToast()
  const [adding, setAdding] = useState(false)

  // Same test together, newest first, so trends are easy to read
  const byTest = {}
  for (const l of labs) (byTest[l.testName] ||= []).push(l)
  const tests = Object.keys(byTest).sort((a, b) => byTest[b][0].takenAt.localeCompare(byTest[a][0].takenAt))

  async function remove(l) {
    if (!window.confirm(`Delete ${l.testName} of ${formatDate(l.takenAt)}?`)) return
    try { await api.del(`/labs/${l.id}`); toast.success('Lab result deleted'); onChanged() } catch (err) { toast.error(err) }
  }

  return (
    <Card>
      <div className="row between center" style={{ marginBottom: 8 }}>
        <h3 className="row center" style={{ gap: 6 }}><FlaskConical size={16} color="var(--blue)" /> Lab results</h3>
        {canWrite && <button className="btn small outline" onClick={() => setAdding(true)}><Plus size={13} /> Add result</button>}
      </div>
      {tests.length === 0 && <p className="small">No lab results recorded.</p>}
      <div className="col" style={{ gap: 8 }}>
        {tests.map((name) => (
          <div key={name} className="lab-test">
            <div className="row between center"><b style={{ fontSize: 13 }}>{name}</b><span className="small">{byTest[name][0].unit !== 'result' ? byTest[name][0].unit : ''}</span></div>
            {byTest[name].map((l, i) => (
              <div key={l.id} className={'lab-row' + (i === 0 ? ' latest' : '')}>
                <span className="lab-value">{l.value !== null && l.value !== undefined ? l.value : l.valueText}</span>
                <span className="small grow">{formatDate(l.takenAt)} · {l.enteredByName || 'staff'}{l.note ? ` · ${l.note}` : ''}</span>
                {canWrite && <button className="icon-plain" title="Delete" onClick={() => remove(l)}><Trash2 size={13} /></button>}
              </div>
            ))}
          </div>
        ))}
      </div>
      {adding && <LabModal patientId={patientId} visitId={visitId} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); onChanged() }} />}
    </Card>
  )
}

function LabModal({ patientId, visitId, onClose, onSaved }) {
  const toast = useToast()
  const [tests, setTests] = useState([])
  const [form, setForm] = useState({ testCode: '', value: '', valueText: '', takenAt: new Date().toISOString().slice(0, 10), note: '' })
  useEffect(() => { loadTests().then(setTests).catch((e) => toast.error(e)) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const test = tests.find((t) => t.code === form.testCode)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const groups = [...new Set(tests.map((t) => t.group))]

  async function save() {
    try {
      await api.post('/labs', { patientId, visitId, testCode: form.testCode, takenAt: form.takenAt, note: form.note || null, ...(test.kind === 'number' ? { value: Number(form.value) } : { valueText: form.valueText }) })
      toast.success('Lab result saved')
      onSaved()
    } catch (err) { toast.error(err) }
  }
  const ready = test && form.takenAt && (test.kind === 'number' ? form.value !== '' : form.valueText.trim())

  return (
    <Modal title="Add lab result" onClose={onClose} width={520}
      footer={<><button className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={!ready} onClick={save}>Save result</button></>}>
      <div className="form-grid">
        <Field label="Test">
          <select className="field" value={form.testCode} onChange={set('testCode')}>
            <option value="">Choose a test…</option>
            {groups.map((g) => <optgroup key={g} label={g}>{tests.filter((t) => t.group === g).map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</optgroup>)}
          </select>
        </Field>
        <Field label="Date of the test"><input className="field" type="date" max={new Date().toISOString().slice(0, 10)} value={form.takenAt} onChange={set('takenAt')} /></Field>
        {test && test.kind === 'number' && (
          <Field label={`Result (${test.unit})`} hint="The unit is fixed for this test so all results match.">
            <div className="row center" style={{ gap: 8 }}><input className="field" type="number" step="any" min="0" value={form.value} onChange={set('value')} /><b className="small" style={{ whiteSpace: 'nowrap' }}>{test.unit}</b></div>
          </Field>
        )}
        {test && test.kind === 'text' && <Field label="Result"><input className="field" value={form.valueText} onChange={set('valueText')} placeholder="e.g. Group A streptococcus" /></Field>}
        <Field label="Note (optional)"><input className="field" value={form.note} onChange={set('note')} placeholder="Lab name, fasting…" /></Field>
      </div>
    </Modal>
  )
}
