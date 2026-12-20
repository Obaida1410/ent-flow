// =========================================================
// FrontDeskCards.jsx   (v2.6)
// Reception work lists beside the live queue. Each reloads when the
// queue refreshes (the "tick" prop changes).
//   <AppUrgentCard>   urgent requests sent from the patient app
//   <RequestsCard>    bookings the patient made in the app: confirm / decline
//   <RemindersCard>   tomorrow's patients: WhatsApp / SMS reminder links
//   <InsuranceBox>    insurance approval number before billing
// =========================================================
import { useEffect, useState } from 'react'
import { Phone, Check, X, MessageCircle, MessageSquare, CalendarPlus, ShieldCheck } from 'lucide-react'
import { Card, Tag } from '../../components/ui.jsx'
import { Modal, useToast } from '../../components/feedback.jsx'
import { Select } from '../../components/fields.jsx'
import { formatTime, formatDateTime } from '../../components/clinical.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

const digits = (phone) => String(phone || '').replace(/\D/g, '')
const telHref = (phone) => `tel:+${digits(phone)}`

// ---------- Urgent requests from the app ----------
export function AppUrgentCard({ tick, onBook }) {
  const toast = useToast()
  const list = useLoad(() => api.get('/urgent-requests'), [tick])
  const [closing, setClosing] = useState(null)
  const [outcome, setOutcome] = useState('Called the patient and booked a fast-track slot')

  async function handled() {
    try {
      await api.post(`/urgent-requests/${closing.id}/handle`, { outcome })
      toast.success('Marked as handled')
      setClosing(null)
      list.reload()
    } catch (err) { toast.error(err) }
  }

  const items = list.data || []
  if (list.data && items.length === 0) return null
  return (
    <Card tone="red">
      <div className="row between center"><h3>Urgent from the app</h3><Tag color="red">{items.length} open</Tag></div>
      <div className="col mt" style={{ gap: 8, color: 'var(--ink)' }}>
        {items.map((u) => (
          <div key={u.id} className="list-item" style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 6 }}>
            <div><b>{u.patientName}</b>{u.isChild && u.age !== null ? <span className="small">, child {u.age} y</span> : null}</div>
            <div className="small">“{u.text}” · {formatDateTime(u.createdAt)}</div>
            <div className="row wrap" style={{ gap: 6 }}>
              {u.phone && <a className="btn small outline" href={telHref(u.phone)}><Phone size={12} /> Call</a>}
              <button className="btn small outline" onClick={() => onBook({ patientId: u.patientId, patientName: u.patientName, flag: 'Urgent', visitType: 'Urgent', reason: u.text.slice(0, 120) })}><CalendarPlus size={12} /> Book</button>
              <button className="btn small" onClick={() => setClosing(u)}><Check size={12} /> Handled</button>
            </div>
          </div>
        ))}
      </div>
      {closing && (
        <Modal title={`Handled: ${closing.patientName}`} onClose={() => setClosing(null)} width={440}
          footer={<><button className="btn outline" onClick={() => setClosing(null)}>Cancel</button><button className="btn" onClick={handled}>Save</button></>}>
          <p className="small">The patient sees this message in the app.</p>
          <Select options={['Called the patient and booked a fast-track slot', 'Called the patient: advised to go to the emergency department', 'Called the patient: no visit needed now', 'No answer: message sent']} value={outcome} onChange={setOutcome} />
        </Modal>
      )}
    </Card>
  )
}

// ---------- Booking requests from the app ----------
export function RequestsCard({ tick, onChanged }) {
  const toast = useToast()
  const list = useLoad(() => api.get('/appointments/requests'), [tick])

  async function decide(a, status) {
    try {
      await api.patch(`/appointments/${a.id}`, { status, cancelReason: status === 'Cancelled' ? 'This time is not available' : undefined })
      toast.success(status === 'Booked' ? `${a.patientName}: confirmed` : `${a.patientName}: declined`)
      list.reload()
      onChanged()
    } catch (err) { toast.error(err) }
  }

  const items = list.data || []
  if (list.data && items.length === 0) return null
  return (
    <Card tone="amber">
      <div className="row between center"><h3>Booking requests</h3><Tag color="amber">{items.length}</Tag></div>
      <p className="small">Made by patients in the app. Confirm or decline; the patient is told.</p>
      <div className="col mt" style={{ gap: 8 }}>
        {items.map((a) => (
          <div key={a.id} className="list-item" style={{ alignItems: 'flex-start' }}>
            <div className="grow">
              <b>{a.patientName}</b>
              <div className="small">{new Date(a.startsAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, {formatTime(a.startsAt)}</div>
              {a.reason && <div className="small">{a.reason}</div>}
            </div>
            <div className="col" style={{ gap: 4 }}>
              <button className="btn small" onClick={() => decide(a, 'Booked')}><Check size={12} /> Confirm</button>
              <button className="btn small outline" onClick={() => decide(a, 'Cancelled')}><X size={12} /> Decline</button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

// ---------- Reminders for tomorrow ----------
export function RemindersCard({ tick }) {
  const toast = useToast()
  const list = useLoad(() => api.get('/reminders'), [tick])
  const items = list.data || []

  function message(a) {
    const when = `${new Date(a.startsAt).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} at ${formatTime(a.startsAt)}`
    return `ENT Flow Clinic: reminder of your appointment${a.patientName ? ` for ${a.patientName}` : ''} on ${when}. Please reply if you cannot come.`
  }

  async function done(a) {
    try { await api.post(`/appointments/${a.id}/reminded`); list.reload() } catch (err) { toast.error(err) }
  }

  if (list.data && items.length === 0) return null
  return (
    <Card>
      <div className="row between center"><h3>Reminders for tomorrow</h3><Tag color="blue">{items.filter((a) => !a.remindedAt).length} to send</Tag></div>
      <p className="small">The app reminds patients by itself the day before. Send WhatsApp or SMS too for those without the app.</p>
      <div className="col mt" style={{ gap: 6 }}>
        {items.map((a) => (
          <div key={a.id} className="list-item">
            <div className="grow">
              <b style={{ fontSize: 13 }}>{a.patientName}</b>
              <div className="small">{formatTime(a.startsAt)}{a.status === 'Requested' ? ' · not confirmed yet' : ''}{a.remindedAt ? ' · reminded' : ''}</div>
            </div>
            {a.patientPhone && (
              <>
                <a className="icon-btn" title="WhatsApp" target="_blank" rel="noreferrer noopener" href={`https://wa.me/${digits(a.patientPhone)}?text=${encodeURIComponent(message(a))}`} onClick={() => done(a)}><MessageCircle size={15} /></a>
                <a className="icon-btn" title="SMS" href={`sms:+${digits(a.patientPhone)}?body=${encodeURIComponent(message(a))}`} onClick={() => done(a)}><MessageSquare size={15} /></a>
              </>
            )}
            {!a.remindedAt && <button className="icon-btn" title="Mark as reminded" onClick={() => done(a)}><Check size={15} /></button>}
          </div>
        ))}
      </div>
    </Card>
  )
}

// ---------- Insurance approval (inside the billing card) ----------
export function InsuranceBox({ visit, onSaved }) {
  const toast = useToast()
  const [number, setNumber] = useState(visit.approvalNo || '')
  useEffect(() => { setNumber(visit.approvalNo || '') }, [visit.approvalNo])

  async function save(status) {
    try {
      await api.post(`/appointments/${visit.appointmentId}/insurance`, { status, approvalNo: number })
      toast.success(status === 'Approved' ? 'Approval saved' : 'Marked as rejected')
      onSaved()
    } catch (err) { toast.error(err) }
  }

  const type = (visit.payer || '').replace(/^Insurance:?\s*/, '') || 'Insurance'
  return (
    <div className="insurance-box">
      <div className="row center" style={{ gap: 6 }}><ShieldCheck size={14} /><b style={{ fontSize: 12.5 }}>{type}</b>
        <Tag color={visit.insuranceStatus === 'Approved' ? 'green' : visit.insuranceStatus === 'Rejected' ? 'red' : 'amber'}>{visit.insuranceStatus}</Tag></div>
      {visit.insuranceStatus !== 'Approved' && (
        <div className="row center mt" style={{ gap: 6 }}>
          <input className="field" style={{ flex: 1, minWidth: 0 }} placeholder="Approval number" value={number} onChange={(e) => setNumber(e.target.value)} />
          <button className="btn small" disabled={!number.trim()} onClick={() => save('Approved')}>Approve</button>
          {visit.insuranceStatus !== 'Rejected' && <button className="btn small outline" onClick={() => save('Rejected')}>Rejected</button>}
        </div>
      )}
      {visit.insuranceStatus === 'Approved' && <div className="small">Approval {visit.approvalNo}</div>}
    </div>
  )
}
