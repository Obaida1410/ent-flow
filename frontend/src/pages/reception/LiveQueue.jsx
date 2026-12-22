// =========================================================
// LiveQueue.jsx  (wireframe W1)
// Today's patients for the receptionist, from GET /api/queue.
// The list refreshes every 10 seconds, when the window gets focus and
// after every action, so a finished patient intake shows at once.
// Tabs filter the table ("derived data": the filtered list is computed,
// never stored).
// =========================================================
import { useEffect, useState } from 'react'
import { Plus, UserPlus, MoreHorizontal, RefreshCw, QrCode } from 'lucide-react'
import { QueueQr, queueLink } from '../patient/QueueStatus.jsx'
import { Card, Tag, Segmented, statusColor } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty, Modal, useToast } from '../../components/feedback.jsx'
import { Combo, Field } from '../../components/fields.jsx'
import AppointmentForm from '../../components/AppointmentForm.jsx'
import PatientForm from '../../components/PatientForm.jsx'
import PatientPicker from '../../components/PatientPicker.jsx'
import { formatTime } from '../../components/clinical.jsx'
import useLoad from '../../hooks/useLoad.js'
import { AppUrgentCard, RequestsCard, RemindersCard, InsuranceBox } from './FrontDeskCards.jsx'
import { api } from '../../services/api.js'

const REFRESH_MS = 10000

const FILTERS = {
  All: () => true,
  Waiting: (row) => row.status === 'Waiting' || row.status === 'Checked in',
  Urgent: (row) => row.flag === 'Urgent',
  'Intake missing': (row) => row.intakeStatus !== 'Complete',
}

export default function LiveQueue() {
  const [qrFor, setQrFor] = useState(null) // v2.7: queue QR code for one appointment
  const toast = useToast()
  const [tab, setTab] = useState('All')
  const [editing, setEditing] = useState(null)       // appointment being changed, or {} for a new booking
  const [addingPatient, setAddingPatient] = useState(false)
  const queue = useLoad(() => api.get('/queue'), [])
  const billing = useLoad(() => api.get('/billing/ready'), [])

  // Keep the screen up to date while it is open
  useEffect(() => {
    const reloadAll = () => { queue.reload(); billing.reload(); setTick((t) => t + 1) }
    const timer = setInterval(reloadAll, REFRESH_MS)
    const onFocus = () => { if (document.visibilityState === 'visible') reloadAll() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onFocus) }
  }, [queue.reload, billing.reload])

  const [tick, setTick] = useState(0)   // makes the side cards reload with the queue
  function refresh() {
    queue.reload()
    billing.reload()
    setTick((t) => t + 1)
  }

  async function markIntake(row) {
    try {
      await api.post(`/patients/${row.patientId}/intake/desk`, { note: 'History taken on paper at reception' })
      toast.success(`${row.patientName}: intake marked complete`)
      refresh()
    } catch (err) {
      toast.error(err)
    }
  }

  async function setStatus(row, status) {
    try {
      await api.patch(`/appointments/${row.id}`, { status })
      toast.success(`${row.patientName}: ${status}`)
      refresh()
    } catch (err) {
      toast.error(err)
    }
  }

  const items = queue.data ? queue.data.items : []
  const counts = queue.data ? queue.data.counts : { waiting: 0, inVisit: 0, intakeComplete: 0, total: 0 }
  const rows = items.filter(FILTERS[tab])
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="col grow">
        <div className="row between center">
          <h1>Live queue</h1>
          <button className="btn small outline" onClick={refresh} title="Updates by itself every 10 seconds"><RefreshCw size={13} /> Refresh</button>
        </div>
        <p className="muted">{today}. {counts.total} appointments today. Updates by itself.</p>

        <div className="grid-3">
          <Card tone="amber"><div className="small">Waiting now</div><div className="big-number">{counts.waiting}</div></Card>
          <Card tone="sky"><div className="small">In visit</div><div className="big-number">{counts.inVisit}</div></Card>
          <Card tone="green"><div className="small">Intake complete</div><div className="big-number">{counts.intakeComplete} of {counts.total}</div></Card>
        </div>

        <Card>
          <Segmented options={Object.keys(FILTERS)} value={tab} onChange={setTab} />
          <ErrorBox error={queue.error} onRetry={queue.reload} />
          {queue.loading && !queue.data && <Loading />}
          {queue.data && rows.length === 0 && (
            <Empty text="No appointments in this list" action={<button className="btn small" onClick={() => setEditing({})}><Plus size={13} /> New booking</button>} />
          )}
          {rows.length > 0 && (
            <div className="table-scroll mt"><table className="table">
              <thead>
                <tr><th>Time</th><th>Patient</th><th>Reason</th><th>Status</th><th>Intake</th><th>Wait</th><th className="actions-col">Actions</th></tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td><b>{formatTime(row.startsAt)}</b></td>
                    <td className="cell-name">
                      <b>{row.patientName}</b>
                      <div className="cell-sub">
                        {row.isChild && row.patientAge !== null && <span className="small">Child, {row.patientAge} y</span>}
                        {row.flag && <Tag color={row.flag === 'Urgent' ? 'red' : ''}>{row.flag}</Tag>}
                      </div>
                    </td>
                    <td className="cell-text">{row.reason || row.visitType || '-'}</td>
                    <td>
                      <Tag color={statusColor(row.status)}>{row.status}</Tag>
                      <div className="small" style={{ marginTop: 3 }}>{row.room ? `Room ${row.room}` : 'Room on check-in'}</div>
                    </td>
                    <td>
                      <Tag color={statusColor(row.intakeStatus)}>{row.intakeStatus}</Tag>
                      {row.intakeStatus !== 'Complete' && !['Completed', 'Cancelled', 'No-show'].includes(row.status) && (
                        <button className="link-btn small" style={{ display: 'block', marginTop: 3 }} title="The patient filled the paper form at the desk" onClick={() => markIntake(row)}>Mark complete</button>
                      )}
                    </td>
                    <td>{row.waitMin !== null && row.waitMin !== undefined ? `${row.waitMin} min` : '-'}</td>
                    <td className="actions-col">
                      <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                        {row.status === 'Booked' && <button className="btn small" onClick={() => setStatus(row, 'Checked in')}>Check in</button>}
                        {row.status === 'Checked in' && <button className="btn small outline" onClick={() => setStatus(row, 'Waiting')}>Waiting</button>}
                        {['Booked', 'Checked in', 'Waiting'].includes(row.status) && <button className="btn small outline" onClick={() => setStatus(row, 'No-show')}>No-show</button>}
                        {!['Completed', 'Cancelled', 'No-show'].includes(row.status) && <button className="btn small outline" title="Queue QR code for the patient" onClick={() => setQrFor(row)}><QrCode size={14} /></button>}
                        <button className="btn small outline" title="Change appointment" onClick={() => setEditing(row)}><MoreHorizontal size={14} /></button>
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
        <AppUrgentCard tick={tick} onBook={setEditing} />
        <RequestsCard tick={tick} onChanged={refresh} />
        <CheckInCard items={items} onCheckIn={setStatus} onBook={(patient) => setEditing({ patientId: patient.id, patientName: patient.fullName })} />
        <UrgentCard items={items} onBooked={refresh} />
        <BillingCard ready={billing} onBilled={refresh} />
        <RemindersCard tick={tick} />
        <button className="btn" onClick={() => setEditing({})}><Plus size={14} /> New booking</button>
        <button className="btn outline" onClick={() => setAddingPatient(true)}><UserPlus size={14} /> Add patient</button>
      </div>

      {qrFor && <QueueQrModal appointment={qrFor} onClose={() => setQrFor(null)} />}
      {editing && (
        <AppointmentForm initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh() }} />
      )}
      {addingPatient && (
        <PatientForm onClose={() => setAddingPatient(false)} onSaved={(p) => { setAddingPatient(false); setEditing({ patientId: p.id, patientName: p.fullName }) }} />
      )}
    </div>
  )
}

// Find a patient: check in today's appointment, or book one
function CheckInCard({ items, onCheckIn, onBook }) {
  const [patient, setPatient] = useState(null)
  const appointment = patient ? items.find((a) => a.patientId === patient.id && a.status === 'Booked') : null
  const already = patient ? items.find((a) => a.patientId === patient.id && a.status !== 'Booked' && a.status !== 'Cancelled') : null

  return (
    <Card tone="blue">
      <h3>Check in</h3>
      <div className="mt" style={{ color: 'var(--ink)' }}><PatientPicker placeholder="Name, phone or national ID" onPick={setPatient} /></div>
      {patient && (
        <div className="mt">
          <b>{patient.fullName}</b>
          {appointment && <div className="small">Booked at {formatTime(appointment.startsAt)}</div>}
          {!appointment && already && <div className="small">Already {already.status.toLowerCase()} today</div>}
          {!appointment && !already && <div className="small">No appointment today</div>}
        </div>
      )}
      {appointment
        ? <button className="btn white full mt" onClick={() => { onCheckIn(appointment, 'Checked in'); setPatient(null) }}>Check in patient</button>
        : patient && !already && <button className="btn white full mt" onClick={() => { onBook(patient); setPatient(null) }}>Book now</button>}
    </Card>
  )
}

// The first free 10-minute slot from now that does not clash with today's bookings
function nextFreeSlot(items, durationMin = 20) {
  const start = new Date()
  start.setSeconds(0, 0)
  start.setMinutes(Math.ceil(start.getMinutes() / 10) * 10)
  const busy = items.filter((a) => !['Cancelled', 'No-show', 'Completed'].includes(a.status))
  for (let tries = 0; tries < 60; tries++) {
    const s = start.getTime()
    const e = s + durationMin * 60000
    const clash = busy.some((a) => {
      const as = new Date(a.startsAt).getTime()
      return as < e && s < as + (a.durationMin || 20) * 60000
    })
    if (!clash) return new Date(s)
    start.setMinutes(start.getMinutes() + 10)
  }
  return start
}

function UrgentCard({ items, onBooked }) {
  const toast = useToast()
  const [patient, setPatient] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const slot = nextFreeSlot(items)

  async function book() {
    setBusy(true)
    try {
      await api.post('/appointments', { patientId: patient.id, startsAt: slot.toISOString(), reason: reason || 'Urgent', visitType: 'Urgent', flag: 'Urgent' })
      toast.success('Urgent slot booked. The doctor has been alerted.')
      setPatient(null)
      setReason('')
      onBooked()
    } catch (err) {
      toast.error(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card tone="red">
      <div className="row between center"><h3>Urgent request</h3><Tag color="red">Fast-track</Tag></div>
      <div className="col mt" style={{ gap: 8, color: 'var(--ink)' }}>
        {patient
          ? <div className="list-item"><b className="grow">{patient.fullName}</b><button className="btn small outline" onClick={() => setPatient(null)}>Change</button></div>
          : <PatientPicker placeholder="Find the patient" onPick={setPatient} />}
        <Combo field="complaint" value={reason} onChange={setReason} placeholder="Reason, e.g. sudden hearing loss" />
      </div>
      <div className="list-item mt"><span className="grow">Next free slot</span><b>{formatTime(slot.toISOString())}</b></div>
      <button className="btn full mt" disabled={!patient || busy} onClick={book}>{busy ? 'Booking…' : 'Book and alert doctor'}</button>
    </Card>
  )
}

function BillingCard({ ready, onBilled }) {
  const [billing, setBilling] = useState(null)
  const list = ready.data || []
  return (
    <Card>
      <div className="row between center"><h3>Ready for billing</h3><Tag color="blue">{list.length}</Tag></div>
      {ready.loading && !ready.data && <Loading />}
      <ErrorBox error={ready.error} />
      {ready.data && list.length === 0 && <p className="small mt">No completed visits waiting for a bill.</p>}
      {list.map((b) => (
        <div key={b.appointmentId} className="list-item mt">
          <div className="grow">
            <b>{b.patientName}</b><div className="small">{[b.visitType, b.reason].filter(Boolean).join(', ')}</div>
            {b.insuranceStatus && <InsuranceBox visit={b} onSaved={onBilled} />}
          </div>
          <button className="btn small" onClick={() => setBilling(b)}>Bill</button>
        </div>
      ))}
      {billing && <BillModal visit={billing} onClose={() => setBilling(null)} onSaved={() => { setBilling(null); onBilled() }} />}
    </Card>
  )
}

const BILL_ITEMS = ['Consultation', 'Follow-up', 'Ear wash', 'Audiogram', 'Nasal endoscopy', 'Tympanometry']

function BillModal({ visit, onClose, onSaved }) {
  const toast = useToast()
  const [items, setItems] = useState([{ name: visit.visitType === 'Follow-up' ? 'Follow-up' : 'Consultation', amount: '' }])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // Insured patient without approval: can still pay as self-pay
  const needsApproval = visit.insuranceStatus && visit.insuranceStatus !== 'Approved'
  const [selfPay, setSelfPay] = useState(false)
  const update = (i, key, value) => setItems(items.map((item, j) => (j === i ? { ...item, [key]: value } : item)))
  const total = items.reduce((sum, i) => sum + (Number(i.amount) || 0), 0)

  async function save() {
    setError('')
    setBusy(true)
    try {
      await api.post('/billing/invoices', { patientId: visit.patientId, appointmentId: visit.appointmentId, items: items.map((i) => ({ name: i.name, amount: Number(i.amount) })), paid: true, selfPay: selfPay || undefined })
      toast.success(`Invoice saved: EGP ${total}`)
      onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`Bill ${visit.patientName}`} onClose={onClose} width={480}>
      <div className="col">
        {items.map((item, i) => (
          <div key={i} className="row center">
            <div className="grow"><Combo options={BILL_ITEMS} value={item.name} onChange={(v) => update(i, 'name', v)} /></div>
            <input className="field" style={{ width: 120 }} type="number" min="0" placeholder="EGP" value={item.amount} onChange={(e) => update(i, 'amount', e.target.value)} />
            {items.length > 1 && <button className="icon-plain" onClick={() => setItems(items.filter((_, j) => j !== i))}>✕</button>}
          </div>
        ))}
        <button className="btn small outline" style={{ alignSelf: 'flex-start' }} onClick={() => setItems([...items, { name: '', amount: '' }])}><Plus size={13} /> Add item</button>
        <Field label="Total"><div className="field readonly">EGP {total}</div></Field>
        {visit.insuranceStatus === 'Approved' && <div className="state ok">Insurance approval {visit.approvalNo} is added to the invoice.</div>}
        {needsApproval && (
          <label className="row center small" style={{ gap: 6 }}>
            <input type="checkbox" checked={selfPay} onChange={(e) => setSelfPay(e.target.checked)} />
            No insurance approval: the patient pays as self-pay
          </label>
        )}
        {error && <div className="state error">{error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn outline" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy || items.some((i) => !i.name || i.amount === '') || (needsApproval && !selfPay)} onClick={save}>{busy ? 'Saving…' : 'Save as paid'}</button>
        </div>
      </div>
    </Modal>
  )
}

// v2.7: the patient scans this to follow the queue (number, who is with the doctor, wait)
function QueueQrModal({ appointment, onClose }) {
  const toast = useToast()
  const [code, setCode] = useState(null)
  useEffect(() => { api.get(`/appointments/${appointment.id}/queue-code`).then((r) => setCode(r.code)).catch((err) => toast.error(err)) }, [appointment.id]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal title={`Queue QR: ${appointment.patientName}`} onClose={onClose} width={380}
      footer={<><button className="btn outline" onClick={() => { navigator.clipboard.writeText(queueLink(code)).then(() => toast.success('Link copied')) }} disabled={!code}>Copy link</button><button className="btn" onClick={() => window.print()}>Print</button></>}>
      <div className="col center" style={{ alignItems: 'center', gap: 10 }}>
        {code ? <QueueQr code={code} size={200} caption="Scan to see your number, who the doctor is with and the expected wait." /> : <Loading />}
        <p className="small" style={{ textAlign: 'center' }}>The page shows numbers and the doctor only. It updates every 30 seconds. The link can also be sent on WhatsApp.</p>
      </div>
    </Modal>
  )
}
