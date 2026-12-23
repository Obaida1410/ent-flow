// =========================================================
// Prescription.jsx  (wireframe W12)
// Build a prescription. Medicines come from the clinic catalog,
// medicines used before, openFDA, or are typed freely. Every detail is
// a dropdown with search that also accepts a typed value.
// The safety checks on the right are calculated by the backend
// (POST /api/prescriptions/check) whenever a line changes; red checks
// block saving. The printable view has no signature line.
// =========================================================
import { useEffect, useState } from 'react'
import { Pill, X, Check, AlertTriangle, ArrowUp, ArrowDown, Printer, FileText, Store } from 'lucide-react'
import { Card, Tag, Segmented } from '../../components/ui.jsx'
import { Combo, MultiCombo } from '../../components/fields.jsx'
import { Loading, ErrorBox, Modal, useToast } from '../../components/feedback.jsx'
import { NeedPatient, AllergyTags, formatDate } from '../../components/clinical.jsx'
import RxQr, { FhirButton } from '../../components/RxQr.jsx'
import DrugImage from '../../components/DrugImage.jsx'
import PharmacyOrderCard, { OrderStatusTag } from '../../components/PharmacyOrderCard.jsx'
import { DrugSearch } from '../../components/consultation/DrugSearch.jsx'
import { useClinic } from '../../context/ClinicContext.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

const CHECK_DELAY_MS = 400

export default function Prescription() {
  const clinic = useClinic()
  const { patientId, visitId } = clinic
  const record = useLoad(() => (patientId ? api.get(`/patients/${patientId}/record`) : null), [patientId])

  if (!patientId) return <NeedPatient title="Prescription" text="Choose the patient you are prescribing for." />
  if (record.loading && !record.data) return <Loading />
  if (record.error) return <ErrorBox error={record.error} onRetry={record.reload} />
  if (!record.data) return null
  return <PrescriptionEditor key={patientId} record={record.data} visitId={visitId} onSaved={record.reload} />
}

function PrescriptionEditor({ record, visitId, onSaved }) {
  const toast = useToast()
  const { patient, allergies, medications, history, prescriptions } = record
  const [lines, setLines] = useState([])
  const [advice, setAdvice] = useState([])
  // Weight is recorded by the assistant (vitals); it is used for child doses
  const weight = patient.weightKg ? String(patient.weightKg) : ''
  const [check, setCheck] = useState(null)
  const [saving, setSaving] = useState(false)
  const [printing, setPrinting] = useState(null)   // the prescription shown in the printable view
  const [pharmacyFor, setPharmacyFor] = useState(null) // v2.7: send to / follow the pharmacy
  const [meds, setMeds] = useState(medications)

  useEffect(() => { setMeds(medications) }, [medications])

  // Ask the backend to check the lines after every change (short delay)
  useEffect(() => {
    if (!lines.length) { setCheck(null); return undefined }
    const timer = setTimeout(() => {
      api.post('/prescriptions/check', { patientId: patient.id, items: lines.map(toItem), weightKg: weight || null })
        .then(setCheck)
        .catch((err) => setCheck({ blocking: [err.message], warnings: [], checks: [] }))
    }, CHECK_DELAY_MS)
    return () => clearTimeout(timer)
  }, [lines, weight, patient.id])

  function addLine(drug) {
    setLines((all) => [...all, { drug: drug.name, doses: drug.doses || [], source: drug.source, dose: '', route: drug.route || '', frequency: '', duration: '', instructions: '' }])
  }
  const updateLine = (index, key) => (value) => setLines((all) => all.map((l, i) => (i === index ? { ...l, [key]: value } : l)))
  const removeLine = (index) => setLines((all) => all.filter((_, i) => i !== index))
  function moveLine(index, step) {
    setLines((all) => {
      const copy = [...all]
      const target = index + step
      if (target < 0 || target >= copy.length) return all
      ;[copy[index], copy[target]] = [copy[target], copy[index]]
      return copy
    })
  }

  async function setMedicationStatus(id, status) {
    try {
      setMeds(await api.patch(`/patients/${patient.id}/medications/${id}`, { status }))
    } catch (err) { toast.error(err) }
  }

  async function save() {
    setSaving(true)
    try {
      const saved = await api.post('/prescriptions', { patientId: patient.id, visitId: visitId || undefined, items: lines.map(toItem), advice, weightKg: weight || null })
      toast.success('Prescription saved')
      setLines([])
      setAdvice([])
      setPrinting(saved)
      onSaved()
    } catch (err) {
      if (err.details) setCheck(err.details)
      toast.error(err)
    } finally { setSaving(false) }
  }

  const blocking = check ? check.blocking.length > 0 : false
  const historyItems = [['Medical problems', history.data.medicalProblems], ['ENT operations', history.data.operationsRelated], ['Family history', history.data.familyHistory]]

  if (printing) return <PrintView prescription={printing} patient={patient} onClose={() => setPrinting(null)} />

  return (
    <div className="col">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        {/* Left: patient, history, current medicines */}
        <div className="col" style={{ width: 290, flex: 'none' }}>
          <Card tone="sky">
            <div style={{ fontSize: 18, fontWeight: 600 }}>{patient.fullName}</div>
            <div className="small">{patient.sex || '—'}, {patient.age ?? '?'} y{patient.isChild ? ' · child' : ''}</div>
            <div className="row wrap mt" style={{ gap: 6 }}><AllergyTags allergies={allergies} /></div>
            {patient.isChild && !weight && <VitalsRequest patientId={patient.id} />}
          </Card>

          <Card>
            <h3>Medical history</h3>
            {historyItems.map(([item, value]) => {
              const text = Array.isArray(value) ? value.join(', ') : value
              const answer = !text ? 'Unknown' : /^none$/i.test(text) ? 'No' : 'Yes'
              return (
                <div key={item} className="row between" style={{ padding: '5px 0', fontSize: 12.5, gap: 8 }}>
                  <span>{item}</span>
                  <Tag color={answer === 'Yes' ? 'soft-blue' : answer === 'Unknown' ? 'soft-amber' : ''}>{answer === 'Yes' ? text : answer}</Tag>
                </div>
              )
            })}
          </Card>

          <Card>
            <h3 style={{ marginBottom: 8 }}>Current medications</h3>
            {meds.length === 0 && <p className="small">None recorded.</p>}
            {meds.map((med) => (
              <div key={med.id} className="col" style={{ gap: 4, marginBottom: 10 }}>
                <b style={{ fontSize: 12.5 }}>{med.name}</b>
                <Segmented options={['Continue', 'Changed', 'Stopped']} value={med.status} onChange={(value) => setMedicationStatus(med.id, value)} />
              </div>
            ))}
          </Card>
        </div>

        {/* Middle: the prescription lines */}
        <div className="col grow">
          <h1>Prescription</h1>
          <p className="muted">Search the catalog and openFDA, or type any medicine. Medicines this patient had before are marked.</p>

          <DrugSearch patientId={patient.id} onPick={addLine} allergies={allergies} />

          {lines.length === 0 && <div className="card inner muted">No medicines added yet.</div>}
          {lines.map((line, index) => (
            <Card key={index} style={{ borderColor: line.dose === '' ? '#e5484d' : undefined }}>
              <div className="row center">
                <Pill size={16} color="#2f74d6" />
                <b className="grow">{line.drug}</b>
                {line.source && <Tag>{line.source}</Tag>}
                {line.dose === '' && <Tag color="red">Select a dose</Tag>}
                <button className="icon-plain" title="Move up" onClick={() => moveLine(index, -1)}><ArrowUp size={15} /></button>
                <button className="icon-plain" title="Move down" onClick={() => moveLine(index, 1)}><ArrowDown size={15} /></button>
                <button className="icon-plain" title="Remove" onClick={() => removeLine(index)}><X size={15} /></button>
              </div>
              <div className="grid-3 mt">
                <Combo options={line.doses.length ? line.doses : undefined} field={line.doses.length ? undefined : 'dose'} value={line.dose} onChange={updateLine(index, 'dose')} placeholder="Dose" />
                <Combo field="frequency" value={line.frequency} onChange={updateLine(index, 'frequency')} placeholder="Frequency" />
                <Combo field="duration" value={line.duration} onChange={updateLine(index, 'duration')} placeholder="Duration" />
                <Combo field="route" value={line.route} onChange={updateLine(index, 'route')} placeholder="Route" />
                <div style={{ gridColumn: 'span 2' }}><Combo field="instructions" value={line.instructions} onChange={updateLine(index, 'instructions')} placeholder="Instructions" /></div>
              </div>
            </Card>
          ))}

          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn outline" disabled={!lines.length} onClick={() => setPrinting({ items: lines.map(toItem), advice, weightKg: weight, issuedAt: new Date().toISOString(), draft: true })}>Preview</button>
            {/* The button is disabled while a blocking check fails */}
            <button className="btn" disabled={!lines.length || blocking || saving} onClick={save}>{saving ? 'Saving…' : 'Save prescription'}</button>
          </div>
        </div>

        {/* Right: safety checks */}
        <div className="col" style={{ width: 290, flex: 'none' }}>
          {/* One panel: each check once; problems not covered by a check row are listed below it */}
          <SafetyPanel check={check} blocking={blocking} />
          <Card>
            <h3>Patient instructions</h3>
            <div className="mt"><MultiCombo field="advice" value={advice} onChange={setAdvice} placeholder="Pick or type advice" /></div>
          </Card>
        </div>
      </div>

      <Card>
        <h3>Previous prescriptions</h3>
        {prescriptions.length === 0 && <p className="small mt">None yet.</p>}
        <div className="col mt" style={{ gap: 6 }}>
          {prescriptions.map((rx) => (
            <div key={rx.id} className="rx-row">
              <div className="pharm-thumbs">{rx.items.slice(0, 4).map((i) => <DrugImage key={i.id} info={i.info} size={34} />)}</div>
              <div className="grow" style={{ minWidth: 0 }}>
                <b style={{ fontSize: 13 }}>{rx.items.map((i) => i.drug).join(', ')}</b>
                <div className="small">{formatDate(rx.issuedAt)} · {rx.doctorName || ''} · {rx.id}{rx.pharmacyOrder ? ` · ${rx.pharmacyOrder.pharmacy}` : rx.dispensedPharmacy ? ` · dispensed by ${rx.dispensedPharmacy}` : ''}</div>
              </div>
              {rx.pharmacyOrder ? <OrderStatusTag order={rx.pharmacyOrder} /> : rx.dispensedAt ? <span className="tag">Dispensed</span> : null}
              <button className="btn small outline" onClick={() => setPharmacyFor(rx)}><Store size={13} /> Pharmacy</button>
              <button className="btn small outline" title="Print" onClick={() => setPrinting(rx)}><Printer size={14} /></button>
            </div>
          ))}
        </div>
      </Card>
      {pharmacyFor && (
        <Modal title={`Pharmacy · ${pharmacyFor.id}`} onClose={() => setPharmacyFor(null)} width={560}>
          <PharmacyOrderCard prescription={pharmacyFor} onChanged={onSaved} />
        </Modal>
      )}
    </div>
  )
}

function toItem(line) {
  return { drug: line.drug, dose: line.dose, route: line.route, frequency: line.frequency, duration: line.duration, instructions: line.instructions }
}

// One line in the safety panel: a check mark or a warning sign
function CheckRow({ ok, label, detail, level }) {
  return (
    <div className={'check-row ' + (ok ? 'ok' : level || 'bad')}>
      <span className="check-icon">{ok ? <Check size={13} /> : <AlertTriangle size={13} />}</span>
      <div className="grow">
        <b>{label}</b>
        <div className="small">{detail}</div>
      </div>
    </div>
  )
}

// Safety checks in a single card. Messages already shown by a check row
// (for example "1 line(s) without a dose" under Completeness) are not repeated.
function SafetyPanel({ check, blocking }) {
  const shown = new Set(check ? check.checks.map((c) => c.detail) : [])
  const extraBlocking = check ? check.blocking.filter((b) => !shown.has(b)) : []
  const extraWarnings = check ? check.warnings.filter((w) => !shown.has(w)) : []
  return (
    <Card>
      <div className="row between center">
        <h3>Safety checks</h3>
        {!check ? <Tag>Waiting</Tag> : blocking ? <Tag color="red">Must fix</Tag> : extraWarnings.length ? <Tag color="amber">Check warnings</Tag> : <Tag color="green">All clear</Tag>}
      </div>
      {!check && <p className="small mt">Add a medicine to run the checks.</p>}
      {check && (
        <div className="col mt" style={{ gap: 6 }}>
          {check.checks.map((c) => <CheckRow key={c.label} ok={c.ok} label={c.label} detail={c.detail} />)}
          {extraBlocking.map((b) => <CheckRow key={b} ok={false} label="Must fix" detail={b} />)}
          {extraWarnings.map((w) => <CheckRow key={w} ok={false} level="warn" label="Warning" detail={w} />)}
          {extraWarnings.length > 0 && <div className="small">Warnings do not block saving. You decide.</div>}
        </div>
      )}
    </Card>
  )
}

// A child needs a weight before the prescription can be saved; the assistant records it
function VitalsRequest({ patientId }) {
  const toast = useToast()
  const [sent, setSent] = useState(false)
  async function ask() {
    try {
      await api.post(`/patients/${patientId}/vitals-request`, { reason: 'Weight is needed for the child\'s prescription' })
      setSent(true)
      toast.success('The assistant has been asked to record the weight')
    } catch (err) { toast.error(err) }
  }
  return (
    <div className="state warn mt col" style={{ gap: 6, alignItems: 'flex-start' }}>
      <span>No weight recorded. A child's prescription needs it.</span>
      <button className="btn small" disabled={sent} onClick={ask}>{sent ? 'Assistant asked' : 'Ask assistant to record vitals'}</button>
    </div>
  )
}

// Printable prescription. Clean page, no signature line. Saved ones carry
// the pharmacy QR code (any pharmacy can check and dispense it).
function PrintView({ prescription, patient, onClose }) {
  return (
    <div className="col">
      <div className="row no-print" style={{ justifyContent: 'flex-end' }}>
        <button className="btn outline" onClick={onClose}>Back</button>
        {!prescription.draft && prescription.id && <FhirButton prescriptionId={prescription.id} />}
        <button className="btn" onClick={() => window.print()}><Printer size={14} /> Print</button>
      </div>
      <Card style={{ maxWidth: 760, width: '100%', alignSelf: 'center', padding: 36, lineHeight: 1.6 }}>
        <div className="print-sheet">
          <div className="row between">
            <div className="logo" style={{ margin: 0, fontSize: 20 }}>ENT<span>Flow</span></div>
            <div className="small" style={{ textAlign: 'right' }}>
              ENT Flow Clinic<br />{formatDate(prescription.issuedAt)}<br />{prescription.draft ? 'Preview, not saved' : `Ref ${prescription.id}`}
            </div>
          </div>
          <hr style={{ border: 0, borderTop: '1px solid #e5ebf3', margin: '14px 0' }} />
          <p><b>Patient:</b> {patient.fullName}, {patient.sex ? patient.sex.toLowerCase() : ''}{patient.age !== null ? `, ${patient.age} y` : ''}{prescription.weightKg ? `, ${prescription.weightKg} kg` : ''}</p>
          <p className="small">File {patient.fileNo}</p>
          <ol style={{ paddingInlineStart: 20, marginTop: 16 }}>
            {prescription.items.map((item, i) => (
              <li key={i} style={{ marginBottom: 12 }}>
                <b>{item.drug}</b>
                <div>{[item.dose, item.route, item.frequency, item.duration && `for ${item.duration}`].filter(Boolean).join(' · ')}</div>
                {item.instructions && <div className="small">{item.instructions}</div>}
              </li>
            ))}
          </ol>
          {prescription.advice && prescription.advice.length > 0 && (
            <div className="card inner mt">
              <b>Advice</b>
              <ul style={{ paddingInlineStart: 18 }}>{prescription.advice.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
          )}
          {prescription.doctorName && <p className="small" style={{ marginTop: 20 }}>Prescribed by {prescription.doctorName}</p>}
          {!prescription.draft && <RxQr prescription={prescription} />}
        </div>
      </Card>
    </div>
  )
}
