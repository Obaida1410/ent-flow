// =========================================================
// QueueStatus.jsx  (v2.7, doctor's request)
// "You are number 7 · the doctor is with number 3 · about 15 min".
//   <QueueStatusPage code=".." />  the page the queue QR code opens
//                                  (/queue/<code>), no sign-in, refreshes
//   <QueueCard item lang />        the same in the patient app, with the QR
//   <QueueQr code size />          the QR code alone (reception slip)
// Only numbers and the doctor are shown, never other patients' names.
// =========================================================
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Users, Clock, Stethoscope, RefreshCw } from 'lucide-react'

export const queueLink = (code) => `${window.location.origin}/queue/${code}`
const REFRESH_MS = 30000

const T = {
  en: {
    title: 'Queue status', you: 'Your number', now: 'Doctor is with', wait: 'Expected wait', ahead: 'ahead of you', min: 'min',
    inVisit: 'You are with the doctor now', done: 'Visit finished. Thank you.', cancelled: 'This appointment is not active.',
    notYet: 'The doctor has not started yet', updated: 'Updated', scan: 'Scan to follow the queue on your phone', of: 'of', approx: 'about',
    note: 'The time is an estimate from today\'s average visit length.',
  },
  ar: {
    title: 'حالة الدور', you: 'رقمك', now: 'الطبيب مع رقم', wait: 'الانتظار المتوقع', ahead: 'قبلك', min: 'دقيقة',
    inVisit: 'أنت الآن مع الطبيب', done: 'انتهت الزيارة. شكراً لك.', cancelled: 'هذا الموعد غير نشط.',
    notYet: 'لم يبدأ الطبيب بعد', updated: 'آخر تحديث', scan: 'امسح الرمز لمتابعة الدور من هاتفك', of: 'من', approx: 'حوالي',
    note: 'الوقت تقديري حسب متوسط مدة الزيارة اليوم.',
  },
}

function useQr(code, size) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!code) return
    QRCode.toDataURL(queueLink(code), { margin: 1, width: size * 2, errorCorrectionLevel: 'M' }).then(setSrc).catch(() => setSrc(''))
  }, [code, size])
  return src
}

export function QueueQr({ code, size = 120, caption }) {
  const src = useQr(code, size)
  if (!src) return null
  return (
    <div className="queue-qr">
      <img src={src} width={size} height={size} alt="Queue QR code" />
      {caption && <div className="small">{caption}</div>}
    </div>
  )
}

export function QueueNumbers({ q, lang = 'en' }) {
  const t = T[lang] || T.en
  const status = q.status
  const message = status === 'In visit' ? t.inVisit : status === 'Completed' ? t.done : ['Cancelled', 'No-show'].includes(status) ? t.cancelled : null
  return (
    <div className="queue-box">
      <div className="queue-tiles">
        <div className="queue-tile mine"><span>{t.you}</span><b>{q.number ?? '—'}</b><small>{t.of} {q.total}</small></div>
        <div className="queue-tile"><span><Stethoscope size={13} /> {t.now}</span><b>{q.nowServing || '—'}</b><small>{q.nowServing ? q.doctorName : t.notYet}</small></div>
        <div className="queue-tile"><span><Clock size={13} /> {t.wait}</span><b>{message ? '—' : `${q.waitMin}`}</b><small>{message ? '' : `${t.min} · ${q.ahead} ${t.ahead}`}</small></div>
      </div>
      {message && <div className="queue-msg">{message}</div>}
      {!message && <div className="queue-bar"><div style={{ width: `${q.total ? Math.min(100, Math.round(((q.nowServing || 0) / Math.max(1, q.number || q.total)) * 100)) : 0}%` }} /></div>}
      <div className="small">{t.note}</div>
    </div>
  )
}

// Patient app card
export function QueueCard({ item, lang = 'en' }) {
  const t = T[lang] || T.en
  return (
    <div className="card queue-card">
      <div className="row between center" style={{ marginBottom: 10 }}>
        <h3 className="row center" style={{ gap: 6 }}><Users size={16} /> {t.title}</h3>
        <span className="small">{new Date(item.startsAt).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
      </div>
      <div className="row" style={{ gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="grow"><QueueNumbers q={item} lang={lang} /></div>
        <QueueQr code={item.code} size={96} caption={t.scan} />
      </div>
    </div>
  )
}

// Public page from the QR code
export default function QueueStatusPage({ code }) {
  const [q, setQ] = useState(null)
  const [error, setError] = useState('')
  const lang = /^ar/i.test(navigator.language || '') ? 'ar' : 'en'
  const t = T[lang]

  async function load() {
    try {
      const res = await fetch(`/api/public/queue/${encodeURIComponent(code)}`, { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
      setQ(data); setError('')
    } catch (err) { setError(err.message) }
  }
  useEffect(() => {
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => clearInterval(timer)
  }, [code]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="queue-page" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <div className="queue-page-card">
        <div className="logo" style={{ margin: 0, fontSize: 20 }}>ENT<span>Flow</span></div>
        <h1 style={{ margin: '10px 0 4px' }}>{t.title}</h1>
        {error && <p className="error-text">{error}</p>}
        {!q && !error && <p className="small">…</p>}
        {q && <QueueNumbers q={q} lang={lang} />}
        {q && (
          <button className="btn outline small mt" onClick={load}><RefreshCw size={13} /> {t.updated} {new Date(q.updatedAt).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}</button>
        )}
      </div>
    </div>
  )
}
