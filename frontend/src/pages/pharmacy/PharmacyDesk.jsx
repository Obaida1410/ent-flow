// =========================================================
// PharmacyDesk.jsx  (v2.7, partner pharmacy works like a real pharmacy)
// Orders sent by the clinic or the patient, in tabs by step:
//   New -> Preparing -> Ready / delivery -> Done
// For each medicine: its picture, strength, form and the doctor's dose;
// the pharmacist marks Available / Out of stock / Substitute (same
// generic), quantity and price; the total is worked out. Buttons move the
// order on; the patient and doctor see each step at once (live updates).
// A walk-in patient's QR code still opens the prescription directly.
// =========================================================
import { useMemo, useState } from 'react'
import { Search, Inbox, Truck, Store, Camera, Clock, CheckCircle2, AlertTriangle, PackageCheck, XCircle } from 'lucide-react'
import { Card, Tag } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty, Modal, useToast } from '../../components/feedback.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'
import DrugImage, { doseLine } from '../../components/DrugImage.jsx'
import RxView from './RxView.jsx'

const tokenFrom = (text) => (String(text).match(/[0-9a-f]{32}/i) || [''])[0].toLowerCase()
const TABS = [
  { id: 'new', label: 'New', statuses: ['Received'] },
  { id: 'preparing', label: 'Preparing', statuses: ['Preparing'] },
  { id: 'ready', label: 'Ready / delivery', statuses: ['Ready', 'Out for delivery'] },
  { id: 'done', label: 'Done', statuses: ['Dispensed', 'Cannot fill', 'Cancelled'] },
]
const STATUS_COLOR = { Received: 'blue', Preparing: 'amber', Ready: 'green', 'Out for delivery': 'green', Dispensed: '', 'Cannot fill': 'red', Cancelled: '' }
const ACTION = {
  Preparing: { label: 'Start preparing', icon: Clock, cls: 'btn' },
  Ready: { label: 'Ready for pickup', icon: PackageCheck, cls: 'btn' },
  'Out for delivery': { label: 'Out for delivery', icon: Truck, cls: 'btn' },
  Dispensed: { label: 'Handed to patient', icon: CheckCircle2, cls: 'btn' },
  'Cannot fill': { label: 'Cannot fill', icon: XCircle, cls: 'btn outline danger-text' },
}
const ago = (iso) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  return min < 1 ? 'now' : min < 60 ? `${min} min ago` : min < 1440 ? `${Math.round(min / 60)} h ago` : new Date(iso).toLocaleDateString('en-GB')
}

export default function PharmacyDesk({ user }) {
  const toast = useToast()
  const orders = useLoad(() => api.get('/pharmacy/orders'), [])
  const [tab, setTab] = useState('new')
  const [openId, setOpenId] = useState(null)
  const [walkIn, setWalkIn] = useState(null) // { token, rx } from a QR code
  const [text, setText] = useState('')

  const list = orders.data || []
  const counts = Object.fromEntries(TABS.map((t) => [t.id, list.filter((o) => t.statuses.includes(o.status)).length]))
  const shown = list.filter((o) => TABS.find((t) => t.id === tab).statuses.includes(o.status))
  const open = list.find((o) => o.id === openId) || null

  async function find(e) {
    e.preventDefault()
    const token = tokenFrom(text)
    if (!token) return toast.error('Paste the link from the QR code (it contains a 32-character code)')
    try { setWalkIn({ token, rx: await api.get(`/pharmacy/rx/${token}`) }); setOpenId(null) } catch (err) { toast.error(err) }
  }
  async function dispenseWalkIn() {
    const rx = await api.post(`/pharmacy/rx/${walkIn.token}/dispense`, {})
    setWalkIn({ ...walkIn, rx })
    toast.success('Marked as dispensed')
  }

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between center wrap" style={{ gap: 10 }}>
        <div>
          <h1 className="row center" style={{ gap: 10 }}><Store size={24} color="var(--blue)" /> {user.title || user.fullName}</h1>
          <p className="muted">Orders from ENT Flow clinic. New orders and changes appear by themselves.</p>
        </div>
        <form className="row" style={{ gap: 6, minWidth: 340 }} onSubmit={find}>
          <div className="search grow"><Search size={16} color="#64748b" /><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Walk-in: paste the QR link or code" /></div>
          <button className="btn">Open</button>
        </form>
      </div>

      <div className="pharm-stats">
        {TABS.map((t) => (
          <button key={t.id} className={'pharm-stat' + (tab === t.id ? ' on' : '') + (t.id === 'new' && counts.new ? ' alert' : '')} onClick={() => { setTab(t.id); setWalkIn(null) }}>
            <b>{counts[t.id]}</b><span>{t.label}</span>
          </button>
        ))}
      </div>

      <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
        <div className="col" style={{ width: 360, flex: 'none', gap: 8 }}>
          {orders.loading && !orders.data && <Loading />}
          <ErrorBox error={orders.error} onRetry={orders.reload} />
          {orders.data && shown.length === 0 && <Empty text={tab === 'new' ? 'No new orders' : 'Nothing here'} />}
          {shown.map((o) => (
            <button key={o.id} className={'pharm-order' + (open && open.id === o.id && !walkIn ? ' selected' : '')} onClick={() => { setOpenId(o.id); setWalkIn(null) }}>
              <div className="row between center">
                <b>{o.prescription.patient}</b>
                <Tag color={STATUS_COLOR[o.status]}>{o.status}</Tag>
              </div>
              <div className="pharm-thumbs">
                {o.items.slice(0, 5).map((i) => <DrugImage key={i.position} info={i.info} size={30} />)}
                <span className="small">{o.items.length} medicine{o.items.length > 1 ? 's' : ''}</span>
              </div>
              <div className="small row center" style={{ gap: 6 }}>
                {o.fulfilment === 'Delivery' ? <Truck size={12} /> : <Store size={12} />} {o.fulfilment} · {ago(o.createdAt)} · {o.id}
                {o.prescription.allergies.length > 0 && <span className="tag red" style={{ padding: '0 6px' }}><AlertTriangle size={10} /> allergy</span>}
              </div>
            </button>
          ))}
        </div>

        <div className="col grow" style={{ minWidth: 0 }}>
          {walkIn ? <RxView key={walkIn.token} rx={walkIn.rx} signedIn onDispense={dispenseWalkIn} />
            : open ? <OrderPanel key={open.id + open.updatedAt} order={open} onChanged={orders.reload} />
              : <Empty text="Open an order from the list, or paste a walk-in patient's QR link" />}
        </div>
      </div>
    </div>
  )
}

function OrderPanel({ order, onChanged }) {
  const toast = useToast()
  const editable = ['Received', 'Preparing'].includes(order.status)
  const [lines, setLines] = useState(() => order.items.map((i) => ({ position: i.position, status: i.status === 'Pending' ? 'Available' : i.status, substitute: i.substitute || '', quantity: i.quantity || 1, price: i.price ?? '' })))
  const [dirty, setDirty] = useState(order.items.some((i) => i.status === 'Pending'))
  const [note, setNote] = useState(order.pharmacistNote || '')
  const [busy, setBusy] = useState(false)
  const [refusing, setRefusing] = useState(false)
  const [photoFor, setPhotoFor] = useState(null)
  const rx = order.prescription

  const set = (pos, key, value) => { setLines((ls) => ls.map((l) => (l.position === pos ? { ...l, [key]: value } : l))); setDirty(true) }
  const total = useMemo(() => lines.filter((l) => l.status !== 'Out of stock' && l.price !== '').reduce((s, l) => s + Number(l.price) * Number(l.quantity || 1), 0), [lines])

  async function save(status, extra = {}) {
    setBusy(true)
    try {
      const body = { ...extra, pharmacistNote: note || null }
      if (editable && (dirty || status)) body.items = lines.map((l) => ({ ...l, price: l.price === '' ? null : Number(l.price), quantity: Number(l.quantity || 1), substitute: l.status === 'Substituted' ? l.substitute : null }))
      if (status) body.status = status
      await api.patch(`/pharmacy/orders/${order.id}`, body)
      toast.success(status ? `Order: ${status}` : 'Saved')
      setDirty(false)
      onChanged()
    } catch (err) { toast.error(err) } finally { setBusy(false) }
  }

  return (
    <div className="col" style={{ gap: 12 }}>
      <Card>
        <div className="row between wrap" style={{ gap: 10 }}>
          <div>
            <div className="small">Order {order.id} · prescription {order.prescriptionId} · sent by the {order.sentByRole === 'patient' ? 'patient' : 'clinic'} {ago(order.createdAt)}</div>
            <h2 style={{ margin: '4px 0' }}>{rx.patient}</h2>
            <div className="small">{[rx.sex, rx.age !== null && rx.age !== undefined ? `${rx.age} y` : null, rx.weightKg ? `${rx.weightKg} kg` : null, rx.fileNo].filter(Boolean).join(' · ')}</div>
            <div className="row wrap mt" style={{ gap: 6 }}>
              {rx.allergies.length ? rx.allergies.map((a) => <span key={a} className="tag red"><AlertTriangle size={12} /> Allergy: {a}</span>) : <span className="tag soft-green">No known allergies</span>}
            </div>
          </div>
          <div className="small" style={{ textAlign: 'right' }}>
            <b>{rx.doctor}</b>{rx.doctorTitle ? `, ${rx.doctorTitle}` : ''}<br />{rx.clinic}<br />Issued {new Date(rx.issuedAt).toLocaleDateString('en-GB')}
            {rx.expired && <div className="tag red mt">Older than {rx.validDays} days</div>}
          </div>
        </div>
        <div className={'pharm-fulfil' + (order.fulfilment === 'Delivery' ? ' delivery' : '')}>
          {order.fulfilment === 'Delivery' ? <Truck size={16} /> : <Store size={16} />}
          <div><b>{order.fulfilment === 'Delivery' ? 'Home delivery' : 'Pickup at the pharmacy'}</b>{order.address && <div className="small">{order.address}</div>}</div>
          {order.patientNote && <div className="small grow" style={{ textAlign: 'right' }}>Note: {order.patientNote}</div>}
        </div>
        <Stepper order={order} />
      </Card>

      <Card>
        <div className="row between center" style={{ marginBottom: 8 }}>
          <h3>Medicines</h3>
          {!editable && order.total !== null && <b>Total {order.total} EGP</b>}
        </div>
        <div className="col" style={{ gap: 10 }}>
          {order.items.map((item) => {
            const l = lines.find((x) => x.position === item.position)
            return (
              <div key={item.position} className={'pharm-item' + (l.status === 'Out of stock' ? ' oos' : '')}>
                <div className="pharm-photo">
                  <DrugImage info={item.info} size={72} />
                  <button className="icon-plain small" title="Add a photo of the box you stock" onClick={() => setPhotoFor(item)}><Camera size={13} /> Photo</button>
                </div>
                <div className="grow" style={{ minWidth: 0 }}>
                  <b className="drug-name">{item.drug}</b>
                  <div className="drug-meta">
                    {item.info.strength && <span className="drug-chip">{item.info.strength}</span>}
                    <span className="drug-chip">{item.info.formLabel}</span>
                    {item.info.generic && <span className="small">{item.info.generic}</span>}
                    {!item.info.inCatalog && <span className="small">not in the clinic catalog</span>}
                  </div>
                  <div className="drug-dose">{doseLine(item) || 'No dose written'}</div>
                  {item.instructions && <div className="small">{item.instructions}</div>}
                  {editable ? (
                    <div className="pharm-controls">
                      <div className="seg">
                        {['Available', 'Out of stock', 'Substituted'].map((s) => (
                          <button key={s} className={l.status === s ? 'on' : ''} onClick={() => set(item.position, 'status', s)}>{s === 'Substituted' ? 'Substitute' : s}</button>
                        ))}
                      </div>
                      {l.status === 'Substituted' && <input className="field" style={{ maxWidth: 240 }} placeholder="Same medicine, other brand (e.g. Zyrtec 10)" value={l.substitute} onChange={(e) => set(item.position, 'substitute', e.target.value)} />}
                      {l.status !== 'Out of stock' && (
                        <>
                          <label className="small row center" style={{ gap: 4 }}>Qty <input className="field" type="number" min="1" max="20" style={{ width: 64 }} value={l.quantity} onChange={(e) => set(item.position, 'quantity', e.target.value)} /></label>
                          <label className="small row center" style={{ gap: 4 }}>Price <input className="field" type="number" min="0" step="0.5" style={{ width: 90 }} value={l.price} onChange={(e) => set(item.position, 'price', e.target.value)} /> EGP</label>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="row wrap mt" style={{ gap: 6 }}>
                      <Tag color={item.status === 'Out of stock' ? 'red' : item.status === 'Substituted' ? 'amber' : 'green'}>{item.status}{item.substitute ? `: ${item.substitute}` : ''}</Tag>
                      {item.price !== null && <span className="small">{item.quantity} × {item.price} EGP</span>}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        {rx.advice.length > 0 && <p className="small mt"><b>Doctor's advice:</b> {rx.advice.join(' · ')}</p>}
        {editable && (
          <div className="row between center mt wrap" style={{ gap: 10 }}>
            <b>Total {Math.round(total * 100) / 100} EGP</b>
            <button className="btn outline small" disabled={busy || !dirty} onClick={() => save(null)}>Save medicines</button>
          </div>
        )}
      </Card>

      <Card>
        <label className="form-field"><span className="label">Note to the patient (counselling, pickup time…)</span>
          <textarea className="field" rows={2} value={note} disabled={!order.active} onChange={(e) => { setNote(e.target.value); setDirty(true) }} placeholder="e.g. Take Zyrtec at night; it can make you sleepy." />
        </label>
        {order.next.length > 0 && (
          <div className="row wrap mt" style={{ gap: 8 }}>
            {order.next.filter((s) => s !== 'Cannot fill').map((s) => { const A = ACTION[s]; return <button key={s} className={A.cls} disabled={busy} onClick={() => save(s)}><A.icon size={14} /> {A.label}</button> })}
            {order.next.includes('Cannot fill') && <button className="btn outline" disabled={busy} onClick={() => setRefusing(true)}><XCircle size={14} /> Cannot fill</button>}
          </div>
        )}
        <p className="small mt">Check the patient's identity and allergies before handing over. Every step is recorded and the patient and doctor are told.</p>
      </Card>

      <Card>
        <h3>Timeline</h3>
        <div className="timeline mt">
          {order.timeline.map((e, i) => (
            <div key={i} className="timeline-row">
              <span className={'timeline-dot ' + (STATUS_COLOR[e.status] || 'grey')} />
              <div><b style={{ fontSize: 13 }}>{e.status}</b> <span className="small">{new Date(e.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{e.byName ? ` · ${e.byName}` : ''}</span>{e.note && <div className="small">{e.note}</div>}</div>
            </div>
          ))}
        </div>
      </Card>

      {refusing && <RefuseModal onClose={() => setRefusing(false)} onConfirm={(reason) => { setRefusing(false); save('Cannot fill', { note: reason }) }} />}
      {photoFor && <PhotoModal item={photoFor} onClose={() => setPhotoFor(null)} onSaved={() => { setPhotoFor(null); onChanged() }} />}
    </div>
  )
}

function Stepper({ order }) {
  const steps = ['Received', 'Preparing', order.fulfilment === 'Delivery' ? 'Out for delivery' : 'Ready', 'Dispensed']
  const stopped = ['Cannot fill', 'Cancelled'].includes(order.status)
  const at = steps.indexOf(order.status)
  return (
    <div className="pharm-steps">
      {steps.map((s, i) => <div key={s} className={'pharm-step' + (i <= at ? ' done' : '') + (i === at ? ' now' : '')}><span>{i + 1}</span>{s === 'Dispensed' ? 'Handed over' : s}</div>)}
      {stopped && <div className="pharm-step stopped"><span>!</span>{order.status}</div>}
    </div>
  )
}

function RefuseModal({ onClose, onConfirm }) {
  const [reason, setReason] = useState('')
  const quick = ['Medicines out of stock', 'Prescription unclear: call the clinic', 'Patient allergy concern: call the doctor']
  return (
    <Modal title="Cannot fill this order" onClose={onClose} width={460}
      footer={<><button className="btn outline" onClick={onClose}>Back</button><button className="btn danger" disabled={!reason.trim()} onClick={() => onConfirm(reason.trim())}>Send to patient and doctor</button></>}>
      <div className="row wrap" style={{ gap: 6 }}>{quick.map((q) => <button key={q} className="topic-chip" onClick={() => setReason(q)}>{q}</button>)}</div>
      <textarea className="field mt" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" />
    </Modal>
  )
}

// Resize in the browser before upload (max 480 px, JPEG)
function shrink(file) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, 480 / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', 0.82))
      URL.revokeObjectURL(img.src)
    }
    img.onerror = reject
    img.src = URL.createObjectURL(file)
  })
}

function PhotoModal({ item, onClose, onSaved }) {
  const toast = useToast()
  const [image, setImage] = useState(null)
  const [name, setName] = useState(item.substitute || item.drug)
  async function pick(e) { const f = e.target.files[0]; if (f) setImage(await shrink(f)) }
  async function save() {
    try { await api.post('/pharmacy/drug-photos', { drug: name, image }); toast.success('Photo saved: it now shows for this medicine everywhere'); onSaved() } catch (err) { toast.error(err) }
  }
  async function remove() {
    try { await api.del(`/pharmacy/drug-photos?drug=${encodeURIComponent(name)}`); toast.success('Photo removed'); onSaved() } catch (err) { toast.error(err) }
  }
  return (
    <Modal title="Photo of the medicine box" onClose={onClose} width={440}
      footer={<>{item.info.photoUrl && <button className="btn outline" onClick={remove}>Remove photo</button>}<button className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={!image} onClick={save}>Save photo</button></>}>
      <label className="form-field"><span className="label">Medicine name</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="row center mt" style={{ gap: 14 }}>
        {image ? <img src={image} alt="" width={120} height={120} style={{ objectFit: 'cover', borderRadius: 12, border: '1px solid #e2e8f0' }} /> : <DrugImage info={item.info} size={120} />}
        <label className="btn outline"><Camera size={14} /> Take / choose photo<input type="file" accept="image/*" capture="environment" hidden onChange={pick} /></label>
      </div>
      <p className="small mt">Use your own photo of the box you stock (no internet pictures). Doctors and patients will see it next to this medicine's name.</p>
    </Modal>
  )
}
