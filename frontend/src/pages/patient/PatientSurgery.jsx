// =========================================================
// PatientSurgery.jsx
// "Before your surgery": the checklist the doctor prepared for this
// patient, in English or Arabic. The patient (or parent) ticks each
// item; ticks are saved to the clinic record. Warning signs are shown
// in red with the emergency number.
// =========================================================
import { useState } from 'react'
import { AlertTriangle, CalendarDays, Clock, Check } from 'lucide-react'
import { Empty, useToast } from '../../components/feedback.jsx'
import { api } from '../../services/api.js'

const TEXT = {
  en: {
    title: 'Before your surgery', none: 'No operation is planned. If your doctor books one, the preparation checklist will appear here.',
    date: 'Operation date', arrival: 'Arrive at', notSet: 'To be confirmed', done: (d, n) => `${d} of ${n} done`, notes: "Doctor's notes",
    emergency: 'Emergency: go to the nearest emergency department or call 123', saved: 'Saved',
    groups: { Fasting: 'Fasting', Medicines: 'Medicines', Tests: 'Tests', Health: 'Health', Paperwork: 'Paperwork', 'On the day': 'On the day', 'After surgery': 'After surgery', 'Warning signs': 'Warning signs' },
  },
  ar: {
    title: 'قبل العملية', none: 'لا توجد عملية مخططة. إذا حجز طبيبك عملية ستظهر قائمة التحضير هنا.',
    date: 'تاريخ العملية', arrival: 'الحضور الساعة', notSet: 'سيتم التأكيد', done: (d, n) => `تم ${d} من ${n}`, notes: 'ملاحظات الطبيب',
    emergency: 'في حالة الطوارئ توجّه لأقرب قسم طوارئ أو اتصل بالإسعاف 123', saved: 'تم الحفظ',
    groups: { Fasting: 'الصيام', Medicines: 'الأدوية', Tests: 'التحاليل', Health: 'الصحة', Paperwork: 'الأوراق', 'On the day': 'يوم العملية', 'After surgery': 'بعد العملية', 'Warning signs': 'علامات الخطر' },
  },
}

export default function PatientSurgery({ lang, current }) {
  const t = TEXT[lang]
  const preps = current.surgeryPreps

  return (
    <div className="col" style={{ gap: 18 }}>
      <h1>{t.title}</h1>
      {preps.length === 0 && <Empty text={t.none} />}
      {preps.map((prep) => <Prep key={prep.id} prep={prep} t={t} lang={lang} />)}
      <div className="emergency"><AlertTriangle size={16} /> {t.emergency}</div>
    </div>
  )
}

function Prep({ prep, t, lang }) {
  const toast = useToast()
  const [checklist, setChecklist] = useState(prep.checklist)
  const doneCount = checklist.filter((i) => i.done).length

  // Items grouped by their heading, in the order they first appear
  const groups = []
  for (const item of checklist) {
    let group = groups.find((g) => g.name === item.group)
    if (!group) groups.push((group = { name: item.group, items: [] }))
    group.items.push(item)
  }

  async function toggle(id) {
    const next = checklist.map((i) => (i.id === id ? { ...i, done: !i.done } : i))
    setChecklist(next)
    try {
      await api.patch(`/me/surgery-preps/${prep.id}`, { checklist: next.map((i) => ({ id: i.id, done: i.done })) })
    } catch (err) {
      setChecklist(checklist) // put the tick back as it was
      toast.error(err)
    }
  }

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="patient-grid">
        <div className="card blue">
          <div className="row center"><CalendarDays size={22} /><div className="small">{t.date}</div></div>
          <div style={{ fontSize: 24, fontWeight: 600, margin: '12px 0 4px' }} dir="ltr">{prep.procedure}</div>
          <div>{prep.surgeryDate ? new Date(prep.surgeryDate).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : t.notSet}</div>
          {prep.arrivalTime && <div className="small row center" style={{ gap: 4, marginTop: 4 }}><Clock size={13} /> {t.arrival} {prep.arrivalTime}</div>}
        </div>
        <div className="card">
          <h3>{t.done(doneCount, checklist.length)}</h3>
          <div className="bar mt"><div style={{ width: (checklist.length ? (doneCount / checklist.length) * 100 : 0) + '%' }} /></div>
          {prep.notes && <><div className="small mt">{t.notes}</div><p style={{ fontSize: 13 }}>{prep.notes}</p></>}
        </div>
      </div>

      {groups.map((group) => {
        const warning = group.name === 'Warning signs'
        return (
          <div key={group.name} className={'card' + (warning ? ' red' : '')}>
            <h3 className="row center" style={{ gap: 6 }}>{warning && <AlertTriangle size={16} />}{t.groups[group.name] || group.name}</h3>
            <div className="col mt" style={{ gap: 8 }}>
              {group.items.map((item) => (
                <label key={item.id} className="row" style={{ gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
                  <input type="checkbox" checked={item.done} onChange={() => toggle(item.id)} style={{ marginTop: 3 }} />
                  <span style={{ fontSize: 13.5, textDecoration: item.done && !warning ? 'line-through' : 'none', opacity: item.done && !warning ? 0.7 : 1 }}>
                    {lang === 'ar' && item.textAr ? item.textAr : item.text}
                  </span>
                  {item.done && <Check size={14} />}
                </label>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
