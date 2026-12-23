// =========================================================
// PharmacyOrderCard.jsx  (v2.7)
// Send a prescription to a partner pharmacy and follow it, for the
// clinic (doctor) and for the patient app (English / Arabic):
//   pickup or delivery, the pharmacy's progress, each medicine with its
//   picture and whether it was available / substituted / out of stock,
//   prices, the pharmacist's note and the timeline. Cancel while the
//   pharmacy has not prepared it yet. Updates by itself (live updates).
// =========================================================
import { useState } from 'react'
import { Store, Truck, Send, XCircle, CheckCircle2 } from 'lucide-react'
import { Tag } from './ui.jsx'
import { Loading, ErrorBox, useToast } from './feedback.jsx'
import { api } from '../services/api.js'
import useLoad from '../hooks/useLoad.js'
import DrugImage, { doseLine } from './DrugImage.jsx'

const T = {
  en: {
    send: 'Send to a partner pharmacy', choose: 'Choose a pharmacy', pickup: 'Pickup', delivery: 'Delivery', address: 'Delivery address',
    note: 'Note to the pharmacy (optional)', sendBtn: 'Send', sent: 'Sent to the pharmacy', cancel: 'Cancel order', cancelled: 'Order cancelled',
    none: 'No partner pharmacy yet. The QR code works at any pharmacy.', total: 'Total', pharmacistNote: 'Pharmacist', timeline: 'Timeline',
    dispensedAt: 'Dispensed by', status: { Received: 'Received', Preparing: 'Preparing', Ready: 'Ready for pickup', 'Out for delivery': 'Out for delivery', Dispensed: 'Handed over', 'Cannot fill': 'Cannot fill', Cancelled: 'Cancelled' },
    item: { Pending: 'Being checked', Available: 'Available', 'Out of stock': 'Out of stock', Substituted: 'Same medicine, other brand' }, egp: 'EGP', again: 'Send to another pharmacy',
  },
  ar: {
    send: 'إرسال إلى صيدلية شريكة', choose: 'اختر صيدلية', pickup: 'استلام من الصيدلية', delivery: 'توصيل للمنزل', address: 'عنوان التوصيل',
    note: 'ملاحظة للصيدلية (اختياري)', sendBtn: 'إرسال', sent: 'تم الإرسال إلى الصيدلية', cancel: 'إلغاء الطلب', cancelled: 'تم إلغاء الطلب',
    none: 'لا توجد صيدلية شريكة بعد. رمز QR يعمل في أي صيدلية.', total: 'الإجمالي', pharmacistNote: 'الصيدلي', timeline: 'المراحل',
    dispensedAt: 'صُرفت من', status: { Received: 'تم الاستلام', Preparing: 'جاري التجهيز', Ready: 'جاهزة للاستلام', 'Out for delivery': 'في الطريق إليك', Dispensed: 'تم التسليم', 'Cannot fill': 'لا يمكن صرفها', Cancelled: 'أُلغي' },
    item: { Pending: 'قيد المراجعة', Available: 'متوفر', 'Out of stock': 'غير متوفر', Substituted: 'نفس الدواء باسم تجاري آخر' }, egp: 'جنيه', again: 'إرسال إلى صيدلية أخرى',
  },
}
const COLOR = { Received: 'blue', Preparing: 'amber', Ready: 'green', 'Out for delivery': 'green', Dispensed: '', 'Cannot fill': 'red', Cancelled: '' }

export function OrderStatusTag({ order, lang = 'en' }) {
  if (!order) return null
  return <Tag color={COLOR[order.status]}>{(T[lang] || T.en).status[order.status] || order.status}</Tag>
}

export default function PharmacyOrderCard({ prescription, patient = false, lang = 'en', onChanged }) {
  const t = T[lang] || T.en
  const toast = useToast()
  const base = patient ? '/me' : ''
  const order = useLoad(() => api.get(`${base}/prescriptions/${prescription.id}/pharmacy-order`), [prescription.id])
  const partners = useLoad(() => api.get(patient ? '/me/pharmacies' : '/pharmacies'), [])
  const [form, setForm] = useState({ pharmacyId: '', fulfilment: 'Pickup', address: '', note: '' })
  const [busy, setBusy] = useState(false)

  const o = order.data && order.data.order
  const chosen = (partners.data || []).find((p) => p.id === form.pharmacyId)
  const canSend = !prescription.dispensedAt && prescription.status === 'Active' && (!o || ['Cannot fill', 'Cancelled'].includes(o.status))

  async function send() {
    setBusy(true)
    try {
      await api.post(patient ? `/me/prescriptions/${prescription.id}/send` : `/prescriptions/${prescription.id}/pharmacy-order`, form)
      toast.success(t.sent); order.reload(); onChanged && onChanged()
    } catch (err) { toast.error(err) } finally { setBusy(false) }
  }
  async function cancel() {
    setBusy(true)
    try { await api.post(`${base}/pharmacy-orders/${o.id}/cancel`, {}); toast.success(t.cancelled); order.reload(); onChanged && onChanged() } catch (err) { toast.error(err) } finally { setBusy(false) }
  }

  if (order.loading && !order.data) return <Loading />
  return (
    <div className="col rx-order" style={{ gap: 10 }} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <ErrorBox error={order.error} onRetry={order.reload} />
      {o && (
        <div className="col" style={{ gap: 10 }}>
          <div className="row between center wrap" style={{ gap: 8 }}>
            <div className="row center" style={{ gap: 8 }}>{o.fulfilment === 'Delivery' ? <Truck size={16} /> : <Store size={16} />}<b>{o.pharmacy}</b></div>
            <OrderStatusTag order={o} lang={lang} />
          </div>
          <Progress order={o} t={t} />
          <div className="col" style={{ gap: 6 }}>
            {o.items.map((i) => (
              <div key={i.position} className="drug-line">
                <DrugImage info={i.substituteInfo || i.info} size={44} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <b className="drug-name">{i.substitute || i.drug}</b>
                  {i.substitute && <div className="small">{lang === 'ar' ? 'بدلاً من' : 'instead of'} {i.drug}</div>}
                  <div className="drug-dose">{doseLine(i)}</div>
                </div>
                <div style={{ textAlign: 'end' }}>
                  <Tag color={i.status === 'Out of stock' ? 'red' : i.status === 'Substituted' ? 'amber' : i.status === 'Available' ? 'green' : ''}>{t.item[i.status]}</Tag>
                  {i.price !== null && i.status !== 'Out of stock' && <div className="small">{i.quantity} × {i.price} {t.egp}</div>}
                </div>
              </div>
            ))}
          </div>
          {o.total !== null && <div className="row between"><b>{t.total}</b><b>{o.total} {t.egp}</b></div>}
          {o.pharmacistNote && <div className="card sky small" style={{ padding: '8px 10px' }}><b>{t.pharmacistNote}:</b> {o.pharmacistNote}</div>}
          <details>
            <summary className="small">{t.timeline}</summary>
            <div className="timeline mt">
              {o.timeline.map((e, i) => (
                <div key={i} className="timeline-row"><span className={'timeline-dot ' + (COLOR[e.status] || 'grey')} /><div><b style={{ fontSize: 12.5 }}>{t.status[e.status] || e.status}</b> <span className="small">{new Date(e.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>{e.note && <div className="small">{e.note}</div>}</div></div>
              ))}
            </div>
          </details>
          {['Received', 'Preparing'].includes(o.status) && <button className="btn outline small" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={cancel}><XCircle size={13} /> {t.cancel}</button>}
        </div>
      )}
      {prescription.dispensedAt && !o && <div className="state ok"><CheckCircle2 size={15} /> {t.dispensedAt} {prescription.dispensedPharmacy}</div>}

      {canSend && partners.data && (partners.data.length ? (
        <div className="col" style={{ gap: 8 }}>
          <b>{o ? t.again : t.send}</b>
          <select className="field" value={form.pharmacyId} onChange={(e) => setForm({ ...form, pharmacyId: e.target.value, fulfilment: 'Pickup' })}>
            <option value="">{t.choose}</option>
            {partners.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {chosen && (
            <div className="pharm-partner-info">
              {[chosen.address, chosen.area].filter(Boolean).join(', ')}{chosen.phone ? ` · ${chosen.phone}` : ''}{chosen.hours ? ` · ${chosen.hours}` : ''}
              {chosen.delivery ? ` · ${lang === 'ar' ? 'توصيل' : 'Delivery'}${chosen.deliveryFee ? ` ${chosen.deliveryFee} ${t.egp}` : ''}` : ` · ${lang === 'ar' ? 'استلام فقط' : 'Pickup only'}`}
            </div>
          )}
          <div className="seg" style={{ alignSelf: 'flex-start' }}>
            {['Pickup', ...(chosen && !chosen.delivery ? [] : ['Delivery'])].map((f) => <button key={f} className={form.fulfilment === f ? 'on' : ''} onClick={() => setForm({ ...form, fulfilment: f })}>{f === 'Pickup' ? t.pickup : t.delivery}</button>)}
          </div>
          {form.fulfilment === 'Delivery' && <input className="field" placeholder={t.address} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />}
          <input className="field" placeholder={t.note} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          <button className="btn" style={{ alignSelf: 'flex-start' }} disabled={busy || !form.pharmacyId || (form.fulfilment === 'Delivery' && !form.address.trim())} onClick={send}><Send size={13} /> {t.sendBtn}</button>
        </div>
      ) : <p className="small">{t.none}</p>)}
    </div>
  )
}

function Progress({ order, t }) {
  const steps = ['Received', 'Preparing', order.fulfilment === 'Delivery' ? 'Out for delivery' : 'Ready', 'Dispensed']
  const at = steps.indexOf(order.status)
  if (['Cannot fill', 'Cancelled'].includes(order.status)) {
    const last = order.timeline[order.timeline.length - 1]
    return <div className="state error">{t.status[order.status]}{last && last.note ? `: ${last.note}` : ''}</div>
  }
  return (
    <div className="rx-progress">
      {steps.map((s, i) => <div key={s} className={'rx-progress-step' + (i <= at ? ' done' : '')}><span />{t.status[s]}</div>)}
    </div>
  )
}
