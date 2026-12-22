// =========================================================
// AdminCards.jsx   (v2.6)
//   <ClinicHoursCard>      opening hours, closed days, slot length
//   <SupplierCard>         supplier for purchase orders
//   <PurchaseOrderButton>  order the stock alerts from the supplier:
//                          saved, printable, and an email draft
// =========================================================
import { useEffect, useState } from 'react'
import { Clock, Truck, Printer, Mail, ShoppingCart } from 'lucide-react'
import { Card } from '../../components/ui.jsx'
import { Modal, useToast } from '../../components/feedback.jsx'
import { Field, Select } from '../../components/fields.jsx'
import { setClinicHours } from '../../components/schedule/slots.js'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function ClinicHoursCard() {
  const toast = useToast()
  const settings = useLoad(() => api.get('/settings/clinic'), [], { live: false })
  const [form, setForm] = useState(null)
  useEffect(() => { if (settings.data) setForm(settings.data.hours) }, [settings.data])
  if (!form) return null
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const toggleDay = (d) => setForm((f) => ({ ...f, closedDays: f.closedDays.includes(d) ? f.closedDays.filter((x) => x !== d) : [...f.closedDays, d] }))

  async function save() {
    try {
      const saved = await api.put('/settings/hours', { ...form, slotMin: Number(form.slotMin) })
      setClinicHours(saved)
      toast.success('Clinic hours saved')
    } catch (err) { toast.error(err) }
  }

  return (
    <Card>
      <h3 className="row center" style={{ gap: 8 }}><Clock size={16} /> Clinic hours</h3>
      <div className="form-grid mt">
        <Field label="Opens"><input className="field" type="time" value={form.start} onChange={(e) => set('start')(e.target.value)} /></Field>
        <Field label="Closes"><input className="field" type="time" value={form.end} onChange={(e) => set('end')(e.target.value)} /></Field>
        <Field label="Evening slots until"><input className="field" type="time" value={form.eveningEnd} onChange={(e) => set('eveningEnd')(e.target.value)} /></Field>
        <Field label="Slot length"><Select options={['10', '15', '20', '30'].map((m) => ({ value: m, label: `${m} minutes` }))} value={String(form.slotMin)} onChange={set('slotMin')} /></Field>
      </div>
      <label className="label mt">Closed days</label>
      <div className="row wrap" style={{ gap: 6 }}>
        {DAYS.map((name, d) => <button key={d} type="button" className={'choice' + (form.closedDays.includes(d) ? ' on' : '')} onClick={() => toggleDay(d)}>{name.slice(0, 3)}</button>)}
      </div>
      <p className="small mt">Patients can book in the app only inside these hours. Reception can still book evening slots.</p>
      <button className="btn full mt" onClick={save}>Save hours</button>
    </Card>
  )
}

export function SupplierCard() {
  const toast = useToast()
  const settings = useLoad(() => api.get('/settings/clinic'), [], { live: false })
  const [form, setForm] = useState(null)
  useEffect(() => { if (settings.data) setForm(settings.data.supplier || { name: '', phone: '', email: '' }) }, [settings.data])
  if (!form) return null
  const input = (key, props = {}) => <input className="field" value={form[key] || ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />
  async function save() {
    try { await api.put('/settings/supplier', form); toast.success('Supplier saved') } catch (err) { toast.error(err) }
  }
  return (
    <Card>
      <h3 className="row center" style={{ gap: 8 }}><Truck size={16} /> Supplier</h3>
      <div className="col mt" style={{ gap: 8 }}>
        <Field label="Supplier / pharmacy">{input('name', { placeholder: 'Medical supplies company' })}</Field>
        <Field label="Phone">{input('phone')}</Field>
        <Field label="Email">{input('email', { type: 'email' })}</Field>
      </div>
      <button className="btn outline full mt" onClick={save}>Save supplier</button>
    </Card>
  )
}

export function PurchaseOrderButton({ currency = 'EGP', disabled, onDone }) {
  const toast = useToast()
  const [order, setOrder] = useState(null)
  const [supplier, setSupplier] = useState(null)
  const [busy, setBusy] = useState(false)
  const money = (n) => (n == null ? '—' : `${currency} ${Number(n).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`)

  async function create() {
    setBusy(true)
    try {
      const [po, settings] = await Promise.all([api.post('/stock/purchase-orders', {}), api.get('/settings/clinic')])
      setOrder(po)
      setSupplier(settings.supplier || {})
      onDone && onDone()
    } catch (err) { toast.error(err) } finally { setBusy(false) }
  }

  const mailBody = order ? [
    `Purchase order ${order.id} from ENT Flow Clinic`, '',
    ...order.lines.map((l) => `- ${l.name}: ${l.quantity} ${l.unit}${l.unitPrice != null ? ` x ${l.unitPrice} = ${l.cost}` : ''}`),
    '', `Total: ${money(order.total)}`,
  ].join('\n') : ''

  return (
    <>
      <button className="btn small" disabled={disabled || busy} onClick={create}><ShoppingCart size={13} /> {busy ? 'Creating…' : 'Order from supplier'}</button>
      {order && (
        <Modal title={`Purchase order ${order.id}`} onClose={() => setOrder(null)} width={640}
          footer={<>
            {supplier && supplier.email && <a className="btn outline" href={`mailto:${supplier.email}?subject=${encodeURIComponent('Purchase order ' + order.id)}&body=${encodeURIComponent(mailBody)}`}><Mail size={14} /> Email supplier</a>}
            <button className="btn" onClick={() => window.print()}><Printer size={14} /> Print</button>
          </>}>
          <div className="print-sheet col">
            <div className="row between">
              <div className="logo" style={{ margin: 0, fontSize: 20 }}>ENT<span>Flow</span></div>
              <div className="small" style={{ textAlign: 'right' }}>{order.id}<br />{new Date(order.createdAt).toLocaleDateString('en-GB')}</div>
            </div>
            <p><b>To:</b> {(supplier && supplier.name) || 'Supplier (set it in Supplier settings)'}{supplier && supplier.phone ? ` · ${supplier.phone}` : ''}</p>
            <table className="table">
              <thead><tr><th>Item</th><th>Quantity</th><th>Unit price</th><th>Cost</th></tr></thead>
              <tbody>
                {order.lines.map((l) => <tr key={l.itemId}><td>{l.name}</td><td>{l.quantity} {l.unit}</td><td>{money(l.unitPrice)}</td><td>{money(l.cost)}</td></tr>)}
              </tbody>
            </table>
            <p style={{ textAlign: 'right' }}><b>Total {money(order.total)}</b></p>
            <p className="small">Ordered by {order.createdBy}. The assistant was told to restock the items when they arrive.</p>
          </div>
        </Modal>
      )}
    </>
  )
}
