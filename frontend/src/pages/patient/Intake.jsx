// =========================================================
// Intake.jsx  (wireframe W13)
// "Before your visit": five steps the patient (or parent) fills before
// coming. Allergies and medicines are picked from lists (typing is
// allowed). The answers are sent to the clinic; the doctor confirms them
// before anything is copied into the medical record.
// =========================================================
import { useState } from 'react'
import { X, Plus, Check } from 'lucide-react'
import { Combo } from '../../components/fields.jsx'
import { useToast } from '../../components/feedback.jsx'
import { api } from '../../services/api.js'

// History items are stored in English so the doctor always reads the same words
const HISTORY_ITEMS = ['Recurrent ear infections', 'Ear, nose or throat surgery', 'Diabetes', 'High blood pressure', 'Asthma', 'Bleeding problems']
const ANSWERS = ['Yes', 'No', "Don't know"]
const SIDES = ['Right', 'Left', 'Both']

const TEXT = {
  en: {
    title: 'Before your visit', steps: ['Consent', 'Allergies', 'History', 'Medicines', 'Review'],
    consent: 'I agree that the clinic may use these answers in my medical record, as described in the clinic privacy notice.',
    allergies: 'Do you have any allergies?', addAllergy: 'Add allergy', type: 'Type', substance: 'Allergic to', reaction: 'Reaction', noAllergies: 'No allergies added. Leave empty if you have none.',
    question: 'Do you have any of these?', answers: ['Yes', 'No', "Don't know"],
    items: HISTORY_ITEMS, side: 'Which ear?', sides: ['Right', 'Left', 'Both'],
    medicines: 'Current medicines', pick: 'Search or type a medicine', noMeds: 'No medicines added.',
    review: 'Check your answers', send: 'Send to the clinic', sending: 'Sending…', next: 'Next', back: 'Back',
    sent: 'Thank you. Your answers were sent to the clinic. The doctor will check them with you.', lastSent: 'Last sent', confirmed: 'confirmed by the doctor', pending: 'waiting for the doctor',
    needConsent: 'Please tick the consent box to continue.', none: 'None',
  },
  ar: {
    title: 'قبل زيارتك', steps: ['الموافقة', 'الحساسية', 'التاريخ المرضي', 'الأدوية', 'المراجعة'],
    consent: 'أوافق على أن تستخدم العيادة هذه الإجابات في ملفي الطبي كما هو موضح في إشعار الخصوصية.',
    allergies: 'هل لديك أي حساسية؟', addAllergy: 'إضافة حساسية', type: 'النوع', substance: 'الحساسية من', reaction: 'رد الفعل', noAllergies: 'لم تتم إضافة حساسية. اتركها فارغة إن لم يكن لديك.',
    question: 'هل لديك أي مما يلي؟', answers: ['نعم', 'لا', 'لا أعرف'],
    items: ['التهابات أذن متكررة', 'جراحة سابقة في الأذن أو الأنف أو الحلق', 'السكري', 'ارتفاع ضغط الدم', 'الربو', 'مشاكل في النزيف'], side: 'أي أذن؟', sides: ['اليمنى', 'اليسرى', 'الاثنتان'],
    medicines: 'الأدوية الحالية', pick: 'ابحث أو اكتب اسم الدواء', noMeds: 'لم تتم إضافة أدوية.',
    review: 'راجع إجاباتك', send: 'إرسال للعيادة', sending: 'جارٍ الإرسال…', next: 'التالي', back: 'السابق',
    sent: 'شكراً. تم إرسال إجاباتك للعيادة وسيراجعها الطبيب معك.', lastSent: 'آخر إرسال', confirmed: 'أكدها الطبيب', pending: 'في انتظار الطبيب',
    needConsent: 'يرجى الموافقة للمتابعة.', none: 'لا يوجد',
  },
}

export default function Intake({ lang, current, reload }) {
  const t = TEXT[lang]
  const toast = useToast()
  const [step, setStep] = useState(0)
  const [consent, setConsent] = useState(false)
  const [allergies, setAllergies] = useState([])
  const [history, setHistory] = useState({})
  const [earSide, setEarSide] = useState('')
  const [medicines, setMedicines] = useState([])
  const [medText, setMedText] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const last = current.intake

  function next() {
    if (step === 0 && !consent) return toast.error(t.needConsent)
    setStep(Math.min(4, step + 1))
  }

  async function submit() {
    setSending(true)
    try {
      const answers = {
        consent,
        allergies: allergies.filter((a) => a.substance),
        history: { ...history, ...(history[HISTORY_ITEMS[0]] === 'Yes' && earSide ? { earSide } : {}) },
        medicines,
      }
      await api.post(`/me/patients/${current.patient.id}/intake`, { answers })
      setSent(true)
      reload()
    } catch (err) {
      toast.error(err)
    } finally {
      setSending(false)
    }
  }

  const updateAllergy = (i, key, value) => setAllergies(allergies.map((a, j) => (j === i ? { ...a, [key]: value } : a)))
  const label = (list, value) => t[list][(list === 'answers' ? ANSWERS : SIDES).indexOf(value)] || value

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="row between center">
        <h1>{t.title}</h1>
        {last && <span className="small">{t.lastSent}: {new Date(last.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB')} ({last.confirmedAt ? t.confirmed : t.pending})</span>}
      </div>

      {/* Progress: blue bars for steps already reached */}
      <div className="card row" style={{ gap: 10 }}>
        {t.steps.map((name, i) => (
          <button key={name} className="grow" style={{ border: 0, background: 'none', textAlign: 'start', padding: 0 }} onClick={() => (i <= step || consent) && setStep(i)}>
            <div style={{ height: 6, borderRadius: 3, background: i <= step ? '#2f74d6' : '#d6dfea' }} />
            <div style={{ fontSize: 12.5, marginTop: 6, color: i === step ? '#1b2a41' : '#64748b', fontWeight: i === step ? 600 : 400 }}>{i + 1}. {name}</div>
          </button>
        ))}
      </div>

      {sent ? (
        <div className="card green row center"><Check size={20} /> {t.sent}</div>
      ) : (
        <div className="card col">
          {step === 0 && (
            <label className="row center" style={{ gap: 10 }}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>{t.consent}</span>
            </label>
          )}

          {step === 1 && (
            <>
              <h2>{t.allergies}</h2>
              {allergies.length === 0 && <p className="muted">{t.noAllergies}</p>}
              {allergies.map((a, i) => (
                <div key={i} className="grid-3" style={{ gridTemplateColumns: '1fr 1.4fr 1.4fr auto', alignItems: 'end' }}>
                  <div><label className="label">{t.type}</label><Combo field="allergyType" value={a.type} onChange={(v) => updateAllergy(i, 'type', v)} /></div>
                  <div><label className="label">{t.substance}</label><Combo field="allergen" value={a.substance} onChange={(v) => updateAllergy(i, 'substance', v)} /></div>
                  <div><label className="label">{t.reaction}</label><Combo field="allergyReaction" value={a.reaction} onChange={(v) => updateAllergy(i, 'reaction', v)} /></div>
                  <button className="icon-plain" style={{ marginBottom: 10 }} onClick={() => setAllergies(allergies.filter((_, j) => j !== i))}><X size={16} /></button>
                </div>
              ))}
              <button className="btn outline small" style={{ alignSelf: 'flex-start' }} onClick={() => setAllergies([...allergies, { type: 'Drug', substance: '', reaction: '' }])}><Plus size={13} /> {t.addAllergy}</button>
            </>
          )}

          {step === 2 && (
            <>
              <h2>{t.question}</h2>
              <div className="col" style={{ gap: 0 }}>
                {HISTORY_ITEMS.map((item, q) => (
                  <div key={item} className="question-row">
                    <div className="grow">
                      <div>{t.items[q]}</div>
                      {/* Extra question only when the first item is answered "Yes" */}
                      {q === 0 && history[item] === 'Yes' && (
                        <div className="row center" style={{ gap: 6, marginTop: 8 }}>
                          <span className="small">{t.side}</span>
                          {SIDES.map((s, i) => (
                            <button key={s} className={'tag ' + (earSide === s ? 'blue' : '')} style={{ border: 0 }} onClick={() => setEarSide(s)}>{t.sides[i]}</button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="row" style={{ gap: 6, width: 330, flex: 'none' }}>
                      {ANSWERS.map((answer, a) => (
                        <button key={answer} className={'choice' + (history[item] === answer ? ' on' : '')} onClick={() => setHistory({ ...history, [item]: answer })}>{t.answers[a]}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h2>{t.medicines}</h2>
              <div style={{ maxWidth: 460 }}>
                <Combo field="drugs" value={medText} placeholder={t.pick} dir="ltr" onChange={(v) => {
                  if (v && !medicines.includes(v)) setMedicines([...medicines, v])
                  setMedText('')
                }} />
              </div>
              {medicines.length === 0 && <p className="muted">{t.noMeds}</p>}
              {medicines.map((m) => (
                <div key={m} className="list-item" style={{ maxWidth: 460 }}>
                  <b className="grow" style={{ fontSize: 13 }} dir="ltr">{m}</b>
                  <button className="icon-plain" onClick={() => setMedicines(medicines.filter((x) => x !== m))}><X size={15} /></button>
                </div>
              ))}
            </>
          )}

          {step === 4 && (
            <>
              <h2>{t.review}</h2>
              <div className="grid-3">
                <div className="card inner">
                  <b>{t.steps[1]}</b>
                  {allergies.filter((a) => a.substance).length === 0 && <div className="small">{t.none}</div>}
                  {allergies.filter((a) => a.substance).map((a, i) => <div key={i} style={{ fontSize: 13 }} dir="ltr">{a.substance}{a.reaction ? ` (${a.reaction})` : ''}</div>)}
                </div>
                <div className="card inner">
                  <b>{t.steps[2]}</b>
                  {Object.keys(history).length === 0 && <div className="small">{t.none}</div>}
                  {HISTORY_ITEMS.filter((item) => history[item]).map((item) => (
                    <div key={item} style={{ fontSize: 13 }}>{t.items[HISTORY_ITEMS.indexOf(item)]}: <b>{label('answers', history[item])}</b>{item === HISTORY_ITEMS[0] && earSide && history[item] === 'Yes' ? ` (${label('sides', earSide)})` : ''}</div>
                  ))}
                </div>
                <div className="card inner">
                  <b>{t.steps[3]}</b>
                  {medicines.length === 0 && <div className="small">{t.none}</div>}
                  {medicines.map((m) => <div key={m} style={{ fontSize: 13 }} dir="ltr">{m}</div>)}
                </div>
              </div>
            </>
          )}

          <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
            <button className="btn outline" disabled={step === 0} onClick={() => setStep(step - 1)}>
              {t.back}
            </button>
            {step < 4
              ? <button className="btn" onClick={next}>{t.next}</button>
              : <button className="btn" disabled={sending} onClick={submit}>{sending ? t.sending : t.send}</button>}
          </div>
        </div>
      )}
    </div>
  )
}
