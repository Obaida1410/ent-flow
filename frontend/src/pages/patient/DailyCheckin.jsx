// =========================================================
// DailyCheckin.jsx  (wireframe W8)
// Short daily questions during a follow-up program (for example after
// tonsillectomy). The answers go to the backend, which decides the level
// with fixed rules (fresh blood, cannot drink or 38.5 °C or more = red)
// and alerts the doctor at once when it is red.
// =========================================================
import { useState } from 'react'
import { AlertTriangle, Phone } from 'lucide-react'
import { Empty, useToast } from '../../components/feedback.jsx'
import { api } from '../../services/api.js'
import { Face, Confetti, ThroatBuddy } from '../../components/kids/KidsArt.jsx'

// The values the backend expects; the labels change with the language
const BLEEDING = ['None', 'Streaks', 'Fresh blood']
const FLUIDS = ['Yes', 'With difficulty', 'Cannot']

const TEXT = {
  en: {
    day: (f) => `Day ${f.day} of ${f.daysTotal}`, title: 'Daily check-in', sub: (f) => `${f.program}. About 1 minute.`,
    pain: 'Pain today', bleeding: 'Any bleeding?', bleedOptions: ['None', 'Streaks', 'Fresh blood'],
    fluids: 'Can you drink fluids?', fluidOptions: ['Yes', 'With difficulty', 'Cannot'],
    temp: 'Temperature (°C)', note: 'Anything else? Type here', send: 'Send check-in', sending: 'Sending…',
    red: 'Call the clinic now', redSub: 'Your doctor has been alerted.', amber: 'The clinic will review your answers today.', green: 'Thank you. Your answers are within normal recovery.',
    emergency: 'Emergency: go to the nearest emergency department or call 123',
    progress: 'Your recovery', progressSub: (f) => `${f.day} of ${f.daysTotal} days done`, waiting: 'Send your answers to see the result here.',
    none: 'There is no active follow-up program. Your doctor starts one after an operation or a treatment that needs daily checks.',
    sentToday: 'Last answer sent', why: 'Reasons',
    kidsPain: 'How much does it hurt? Tap a face', faces: ['No hurt', 'Hurts a little', 'Hurts more', 'Hurts even more', 'Hurts a lot', 'Hurts worst'], kidsDone: 'Great job! You earned a star ⭐',
  },
  ar: {
    day: (f) => `اليوم ${f.day} من ${f.daysTotal}`, title: 'المتابعة اليومية', sub: (f) => `${f.program}. دقيقة واحدة تقريباً.`,
    pain: 'مستوى الألم اليوم', bleeding: 'هل يوجد نزيف؟', bleedOptions: ['لا يوجد', 'خيوط دم', 'دم أحمر جديد'],
    fluids: 'هل تستطيع شرب السوائل؟', fluidOptions: ['نعم', 'بصعوبة', 'لا أستطيع'],
    temp: 'درجة الحرارة', note: 'أي شيء آخر؟ اكتب هنا', send: 'إرسال المتابعة', sending: 'جارٍ الإرسال…',
    red: 'اتصل بالعيادة الآن', redSub: 'تم تنبيه طبيبك.', amber: 'ستراجع العيادة إجاباتك اليوم.', green: 'شكراً. إجاباتك ضمن التعافي الطبيعي.',
    emergency: 'في حالة الطوارئ توجّه لأقرب قسم طوارئ أو اتصل بالإسعاف 123',
    progress: 'تعافيك', progressSub: (f) => `اكتمل ${f.day} من ${f.daysTotal} يوماً`, waiting: 'أرسل إجاباتك لترى النتيجة هنا.',
    none: 'لا يوجد برنامج متابعة نشط. يبدأ الطبيب البرنامج بعد العملية أو العلاج الذي يحتاج متابعة يومية.',
    sentToday: 'آخر إرسال', why: 'الأسباب',
    kidsPain: 'كم يؤلمك؟ اضغط على الوجه', faces: ['لا ألم', 'ألم قليل', 'ألم أكثر', 'ألم أكثر بكثير', 'ألم شديد', 'أسوأ ألم'], kidsDone: 'أحسنت! ربحت نجمة ⭐',
  },
}

export default function DailyCheckin({ lang, current, reload, kids = false }) {
  const t = TEXT[lang]
  const toast = useToast()
  const followup = current.followups[0]

  // Answers are stored as positions in the option lists, so they stay the same when the language changes
  const [pain, setPain] = useState(kids ? 2 : 3)
  const [bleeding, setBleeding] = useState(0)
  const [fluids, setFluids] = useState(0)
  const [temperature, setTemperature] = useState('')
  const [note, setNote] = useState('')
  const [result, setResult] = useState(null)
  const [sending, setSending] = useState(false)

  if (!followup) return <Empty text={t.none} />

  async function send() {
    setSending(true)
    try {
      const answer = await api.post(`/me/patients/${current.patient.id}/checkins/${followup.id}`, {
        pain, bleeding: BLEEDING[bleeding], fluids: FLUIDS[fluids],
        temperature: temperature === '' ? null : Number(temperature.replace(',', '.')), note: note.trim() || null,
      })
      setResult(answer)
      reload()
    } catch (err) {
      toast.error(err)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="row" style={{ gap: 20, alignItems: 'flex-start' }}>
      <div className="card col grow" style={{ maxWidth: 720, gap: 14 }}>
        <span className="tag blue" style={{ alignSelf: 'flex-start' }}>{t.day(followup)}</span>
        <div>
          <h1>{t.title}</h1>
          <p className="muted" style={{ marginTop: 4 }}>{t.sub(followup)}</p>
        </div>

        {kids ? (
          <>
            {/* Face scale: each face = 2 points on the 0-10 pain score sent to the clinic */}
            <b>{t.kidsPain}</b>
            <div className="kids-faces">
              {t.faces.map((label, i) => (
                <button key={i} className={'kids-face' + (pain === i * 2 ? ' on' : '')} onClick={() => setPain(i * 2)} aria-label={`${label} (${i * 2}/10)`}>
                  <Face level={i} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <b>{t.pain}</b>
            <div className="row" style={{ gap: 6 }}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button key={n} className={'choice' + (n === pain ? ' on' : '')} onClick={() => setPain(n)}>{n}</button>
              ))}
            </div>
          </>
        )}

        <b>{t.bleeding}</b>
        <div className="row" style={{ gap: 8 }}>
          {t.bleedOptions.map((option, i) => (
            <button key={i} className={'choice' + (i === bleeding ? ' on' : '')} onClick={() => setBleeding(i)}>{option}</button>
          ))}
        </div>

        <b>{t.fluids}</b>
        <div className="row" style={{ gap: 8 }}>
          {t.fluidOptions.map((option, i) => (
            <button key={i} className={'choice' + (i === fluids ? ' on' : '')} onClick={() => setFluids(i)}>{option}</button>
          ))}
        </div>

        <div className="grid-2">
          <div>
            <label className="label">{t.temp}</label>
            <input className="field" inputMode="decimal" value={temperature} placeholder="37.0" onChange={(e) => setTemperature(e.target.value)} dir="ltr" />
          </div>
          <div>
            <label className="label">&nbsp;</label>
            <textarea className="field" rows={1} placeholder={t.note} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>

        <button className="btn" style={{ alignSelf: 'flex-start' }} disabled={sending} onClick={send}>{sending ? t.sending : t.send}</button>
      </div>

      <div className="col" style={{ width: 340, flex: 'none' }}>
        <div className="card">
          <h3>{t.progress}</h3>
          <div className="bar mt"><div style={{ width: (followup.day / followup.daysTotal) * 100 + '%' }} /></div>
          <div className="small mt">{t.progressSub(followup)}</div>
          {followup.lastCheckin && <div className="small mt">{t.sentToday}: {new Date(followup.lastCheckin.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB')}</div>}
        </div>

        {kids && <div className="card row center" style={{ gap: 10 }}><ThroatBuddy className="kids-mini" /><span className="small" style={{ fontSize: 13 }}>{result ? t.kidsDone : t.waiting}</span></div>}
        {kids && result && result.level !== 'Red' && <Confetti />}
        {result === null && !kids && <div className="card inner muted">{t.waiting}</div>}
        {result && result.level === 'Red' && (
          <div className="card red row center">
            <Phone size={20} />
            <div><b>{t.red}</b><div className="small">{t.redSub}</div></div>
          </div>
        )}
        {result && result.level === 'Amber' && <div className="card amber">{t.amber}</div>}
        {result && result.level === 'Green' && <div className="card green">{t.green}</div>}
        {result && result.reasons.length > 0 && (
          <div className="card inner">
            <div className="small">{t.why}</div>
            <ul style={{ paddingInlineStart: 18, fontSize: 12.5 }} dir="ltr">{result.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          </div>
        )}

        <div className="emergency"><AlertTriangle size={16} /> {t.emergency}</div>
      </div>
    </div>
  )
}
