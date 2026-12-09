// =========================================================
// PatientBooking.jsx   (v2.6)
// The patient (or parent) books an appointment themselves:
//   1. pick a day (the next 21 days, Friday closed)
//   2. pick a free time (same 20-minute slots as the clinic schedule)
//   3. say why (pick a reason or type it) and confirm
// Booked times come from GET /api/me/slots (times only, no names).
// Upcoming appointments are listed with a Cancel button.
// =========================================================
import { useEffect, useState } from 'react'
import { CalendarDays, Check, X } from 'lucide-react'
import { Modal, useToast } from '../../components/feedback.jsx'
import { Select } from '../../components/fields.jsx'
import { daySlots, isClosedDay, DAY_END } from '../../components/schedule/slots.js'
import { api } from '../../services/api.js'

const TEXT = {
  en: {
    title: 'Book an appointment', sub: 'Choose a day and a free time. Reception confirms it and you get a message.',
    day: '1. Choose a day', time: '2. Choose a time', why: '3. Reason for the visit', type: 'Visit type', types: ['New consultation', 'Follow-up'],
    reasons: ['Ear pain', 'Hearing problem', 'Ear discharge', 'Blocked nose', 'Nosebleed', 'Sore throat', 'Snoring', 'Dizziness', 'Check-up after surgery'],
    other: 'Other (write it below)', write: 'Write the reason in your own words', book: 'Book appointment', booking: 'Booking…', booked: 'Appointment booked',
    free: (n) => `${n} free time${n === 1 ? '' : 's'}`, loading: 'Checking free times…', none: 'No free time on this day. Try another day.',
    closed: 'Closed', upcoming: 'My upcoming appointments', noUpcoming: 'No upcoming appointments.', cancel: 'Cancel', keep: 'Keep it',
    cancelAsk: 'Cancel this appointment?', cancelled: 'Appointment cancelled', pickTime: 'Choose a time first', morning: 'Morning', afternoon: 'Afternoon',
    requested: 'Waiting for reception to confirm', confirmed: 'Confirmed', sentNote: 'Request sent. Reception will confirm it and you will get a message.',
  },
  ar: {
    title: 'احجز موعداً', sub: 'اختر يوماً ووقتاً متاحاً. ستؤكد العيادة الموعد برسالة.',
    day: '١. اختر اليوم', time: '٢. اختر الوقت', why: '٣. سبب الزيارة', type: 'نوع الزيارة', types: ['كشف جديد', 'متابعة'],
    reasons: ['ألم في الأذن', 'مشكلة في السمع', 'إفرازات من الأذن', 'انسداد الأنف', 'نزيف من الأنف', 'التهاب الحلق', 'الشخير', 'الدوخة', 'متابعة بعد العملية'],
    other: 'سبب آخر (اكتبه بالأسفل)', write: 'اكتب السبب بكلماتك', book: 'احجز الموعد', booking: 'جارٍ الحجز…', booked: 'تم حجز الموعد',
    free: (n) => `${n} وقت متاح`, loading: 'جارٍ البحث عن الأوقات المتاحة…', none: 'لا يوجد وقت متاح في هذا اليوم. جرّب يوماً آخر.',
    closed: 'مغلق', upcoming: 'مواعيدي القادمة', noUpcoming: 'لا توجد مواعيد قادمة.', cancel: 'إلغاء', keep: 'الإبقاء عليه',
    cancelAsk: 'إلغاء هذا الموعد؟', cancelled: 'تم إلغاء الموعد', pickTime: 'اختر الوقت أولاً', morning: 'صباحاً', afternoon: 'بعد الظهر',
    requested: 'في انتظار تأكيد الاستقبال', confirmed: 'مؤكد', sentNote: 'تم إرسال الطلب. سيؤكده الاستقبال وستصلك رسالة.',
  },
}

const pad = (n) => String(n).padStart(2, '0')
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const locale = (lang) => (lang === 'ar' ? 'ar-EG' : 'en-GB')

function nextDays(count = 21) {
  const out = []
  const d = new Date()
  for (let i = 0; i < count; i++) {
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i)
    out.push({ key: keyOf(day), date: day, closed: isClosedDay(day) })
  }
  return out
}

export default function PatientBooking({ lang, current, reload }) {
  const t = TEXT[lang]
  const toast = useToast()
  const days = nextDays()
  const [dayKey, setDayKey] = useState(() => (days.find((d) => !d.closed) || days[0]).key)
  const [busy, setBusy] = useState(null)
  const [time, setTime] = useState('')
  const [reason, setReason] = useState('')
  const [ownWords, setOwnWords] = useState('')
  const [type, setType] = useState(0)
  const [saving, setSaving] = useState(false)
  const [cancelling, setCancelling] = useState(null)
  const patient = current.patient

  useEffect(() => {
    let alive = true
    setBusy(null)
    setTime('')
    api.get('/me/slots', { date: dayKey }).then((list) => { if (alive) setBusy(list) }).catch(() => { if (alive) setBusy([]) })
    return () => { alive = false }
  }, [dayKey])

  const day = days.find((d) => d.key === dayKey)
  const slots = day.closed ? [] : daySlots(busy || [], `${dayKey}T12:00:00`, { durationMin: 20, until: DAY_END }).filter((s) => s.state === 'free')
  const upcoming = current.appointments
    .filter((a) => new Date(a.startsAt) >= new Date() && !['Completed', 'Cancelled', 'No-show'].includes(a.status))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const finalReason = reason === t.other ? ownWords.trim() : reason

  async function book() {
    if (!time) return toast.error(t.pickTime)
    setSaving(true)
    try {
      const [h, m] = time.split(':').map(Number)
      const start = new Date(day.date)
      start.setHours(h, m, 0, 0)
      await api.post(`/me/patients/${patient.id}/appointments`, { startsAt: start.toISOString(), reason: finalReason, visitType: type === 1 ? 'Follow-up' : 'New consultation' })
      toast.success(t.sentNote)
      setTime('')
      setReason('')
      setOwnWords('')
      reload()
      api.get('/me/slots', { date: dayKey }).then(setBusy).catch(() => {})
    } catch (err) {
      toast.error(err)
    } finally {
      setSaving(false)
    }
  }

  async function cancel() {
    try {
      await api.post(`/me/patients/${patient.id}/appointments/${cancelling.id}/cancel`)
      toast.success(t.cancelled)
      setCancelling(null)
      reload()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <div className="col" style={{ gap: 18 }}>
      <div>
        <h1>{t.title}</h1>
        <p className="muted" style={{ marginTop: 4 }}>{t.sub}</p>
      </div>

      <div className="patient-grid">
        <div className="card col" style={{ gap: 14 }}>
          <b>{t.day}</b>
          <div className="pb-days">
            {days.map((d) => (
              <button key={d.key} type="button" disabled={d.closed}
                className={'pb-day' + (d.key === dayKey ? ' on' : '') + (d.closed ? ' closed' : '')}
                onClick={() => setDayKey(d.key)}>
                <span>{d.date.toLocaleDateString(locale(lang), { weekday: 'short' })}</span>
                <b>{d.date.getDate()}</b>
                <span>{d.closed ? t.closed : d.date.toLocaleDateString(locale(lang), { month: 'short' })}</span>
              </button>
            ))}
          </div>

          <div className="row between center">
            <b>{t.time}</b>
            <span className="small">{busy === null ? t.loading : t.free(slots.length)}</span>
          </div>
          {busy !== null && slots.length === 0 && <p className="small">{t.none}</p>}
          {[[t.morning, (s) => s.minutes < 12 * 60], [t.afternoon, (s) => s.minutes >= 12 * 60]].map(([label, test]) => {
            const list = slots.filter(test)
            if (!list.length) return null
            return (
              <div key={label}>
                <div className="slot-group-label">{label}</div>
                <div className="slot-chips">
                  {list.map((s) => (
                    <button key={s.time} type="button" dir="ltr" className={'slot-chip free' + (time === s.time ? ' on' : '')} onClick={() => setTime(s.time)}>{s.time}</button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>

        <div className="card col" style={{ gap: 12 }}>
          <b>{t.why}</b>
          <Select options={[...t.reasons, t.other]} value={reason} onChange={setReason} placeholder={t.why} />
          {reason === t.other && <input className="field" value={ownWords} onChange={(e) => setOwnWords(e.target.value)} placeholder={t.write} maxLength={120} />}
          <label className="label">{t.type}</label>
          <div className="row" style={{ gap: 8 }}>
            {t.types.map((label, i) => <button key={label} type="button" className={'choice' + (type === i ? ' on' : '')} onClick={() => setType(i)}>{label}</button>)}
          </div>
          {time && (
            <div className="card sky">
              <div className="row center"><CalendarDays size={18} /><b>{day.date.toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long' })}, <span dir="ltr">{time}</span></b></div>
              {finalReason && <div className="small mt">{finalReason}</div>}
            </div>
          )}
          <button className="btn" disabled={saving || !time} onClick={book}><Check size={14} /> {saving ? t.booking : t.book}</button>

          <h3 className="mt">{t.upcoming}</h3>
          {upcoming.length === 0 && <p className="small">{t.noUpcoming}</p>}
          {upcoming.map((a) => (
            <div key={a.id} className="list-item">
              <CalendarDays size={18} color="#2f74d6" />
              <div className="grow">
                <b>{new Date(a.startsAt).toLocaleString(locale(lang), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b>
                <div className="small">{a.reason || a.visitType}</div>
                <span className={'tag ' + (a.status === 'Requested' ? 'amber' : 'green')}>{a.status === 'Requested' ? t.requested : t.confirmed}</span>
              </div>
              {['Booked', 'Requested'].includes(a.status) && <button className="btn small outline" onClick={() => setCancelling(a)}><X size={13} /> {t.cancel}</button>}
            </div>
          ))}
        </div>
      </div>

      {cancelling && (
        <Modal title={t.cancelAsk} onClose={() => setCancelling(null)} width={420}
          footer={<><button className="btn outline" onClick={() => setCancelling(null)}>{t.keep}</button><button className="btn danger" onClick={cancel}>{t.cancel}</button></>}>
          <p>{new Date(cancelling.startsAt).toLocaleString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>
        </Modal>
      )}
    </div>
  )
}
