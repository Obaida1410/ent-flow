// =========================================================
// Intake.jsx  (wireframe W13, changed in v2.7 after the doctor's review)
// The medical history (allergies, history questions, medicines) is filled
// once at sign-up, together with the consent (Login.jsx uses HistoryForm).
// "Before visit" then only asks: update the medical history or add new
// information? The answers go to the clinic and the doctor confirms them
// before anything is copied into the medical record.
// =========================================================
import { useState } from 'react'
import { X, Plus, Check, ClipboardEdit } from 'lucide-react'
import { Combo } from '../../components/fields.jsx'
import { useToast } from '../../components/feedback.jsx'
import { api } from '../../services/api.js'

// History items are stored in English so the doctor always reads the same words
export const HISTORY_ITEMS = ['Recurrent ear infections', 'Ear, nose or throat surgery', 'Diabetes', 'High blood pressure', 'Asthma', 'Bleeding problems']
const ANSWERS = ['Yes', 'No', "Don't know"]
const SIDES = ['Right', 'Left', 'Both']

export const HISTORY_TEXT = {
  en: {
    title: 'Before visit', sub: 'Medical history was filled at sign-up. Tell the clinic about anything new before the visit.',
    ask: 'Update medical history or add new information?', yes: 'Yes, update / add', no: 'No changes',
    noChange: 'Thank you. Nothing new to send.',
    allergies: 'Allergies', addAllergy: 'Add allergy', type: 'Type', substance: 'Allergic to', reaction: 'Reaction', noAllergies: 'No allergies added. Leave empty if none.',
    question: 'Any of these?', answers: ['Yes', 'No', "Don't know"],
    items: ['Recurrent ear infections', 'Ear, nose or throat surgery', 'Diabetes', 'High blood pressure', 'Asthma', 'Bleeding problems'], side: 'Which ear?', sides: ['Right', 'Left', 'Both'],
    medicines: 'Current medicines', pick: 'Search or type a medicine', noMeds: 'No medicines added.',
    newInfo: 'New information (new symptoms, tests, visits elsewhere…)', newInfoPlaceholder: 'Optional',
    send: 'Send to the clinic', sending: 'Sending…', cancel: 'Cancel',
    sent: 'Thank you. The update was sent to the clinic. The doctor will check it.', lastSent: 'Last sent', confirmed: 'confirmed by the doctor', pending: 'waiting for the doctor',
    current: 'On file', none: 'None', fromSignUp: 'from sign-up',
  },
  ar: {
    title: 'قبل الزيارة', sub: 'تم ملء التاريخ المرضي عند التسجيل. أخبر العيادة بأي جديد قبل الزيارة.',
    ask: 'تحديث التاريخ المرضي أو إضافة معلومات جديدة؟', yes: 'نعم، تحديث / إضافة', no: 'لا يوجد تغيير',
    noChange: 'شكراً. لا يوجد جديد للإرسال.',
    allergies: 'الحساسية', addAllergy: 'إضافة حساسية', type: 'النوع', substance: 'الحساسية من', reaction: 'رد الفعل', noAllergies: 'لم تتم إضافة حساسية. اتركها فارغة إن لم توجد.',
    question: 'هل يوجد أي مما يلي؟', answers: ['نعم', 'لا', 'لا أعرف'],
    items: ['التهابات أذن متكررة', 'جراحة سابقة في الأذن أو الأنف أو الحلق', 'السكري', 'ارتفاع ضغط الدم', 'الربو', 'مشاكل في النزيف'], side: 'أي أذن؟', sides: ['اليمنى', 'اليسرى', 'الاثنتان'],
    medicines: 'الأدوية الحالية', pick: 'ابحث أو اكتب اسم الدواء', noMeds: 'لم تتم إضافة أدوية.',
    newInfo: 'معلومات جديدة (أعراض جديدة، تحاليل، زيارات لأماكن أخرى…)', newInfoPlaceholder: 'اختياري',
    send: 'إرسال للعيادة', sending: 'جارٍ الإرسال…', cancel: 'إلغاء',
    sent: 'شكراً. تم إرسال التحديث للعيادة وسيراجعه الطبيب.', lastSent: 'آخر إرسال', confirmed: 'أكدها الطبيب', pending: 'في انتظار الطبيب',
    current: 'المسجل حالياً', none: 'لا يوجد', fromSignUp: 'من التسجيل',
  },
}

export const emptyHistory = () => ({ allergies: [], history: {}, medicines: [], newInfo: '' })

// The medical history questions on one page. value = { allergies, history, medicines, newInfo }
export function HistoryForm({ lang = 'en', value, onChange, showNewInfo = false }) {
  const t = HISTORY_TEXT[lang]
  const [medText, setMedText] = useState('')
  const set = (key, v) => onChange({ ...value, [key]: v })
  const allergies = value.allergies || []
  const history = value.history || {}
  const medicines = value.medicines || []
  const updateAllergy = (i, key, v) => set('allergies', allergies.map((a, j) => (j === i ? { ...a, [key]: v } : a)))

  return (
    <div className="col" style={{ gap: 18 }}>
      <section className="col" style={{ gap: 8 }}>
        <h3>{t.allergies}</h3>
        {allergies.length === 0 && <p className="muted small">{t.noAllergies}</p>}
        {allergies.map((a, i) => (
          <div key={i} className="grid-3" style={{ gridTemplateColumns: '1fr 1.4fr 1.4fr auto', alignItems: 'end' }}>
            <div><label className="label">{t.type}</label><Combo field="allergyType" value={a.type} onChange={(v) => updateAllergy(i, 'type', v)} /></div>
            <div><label className="label">{t.substance}</label><Combo field="allergen" value={a.substance} onChange={(v) => updateAllergy(i, 'substance', v)} /></div>
            <div><label className="label">{t.reaction}</label><Combo field="allergyReaction" value={a.reaction} onChange={(v) => updateAllergy(i, 'reaction', v)} /></div>
            <button type="button" className="icon-plain" style={{ marginBottom: 10 }} onClick={() => set('allergies', allergies.filter((_, j) => j !== i))}><X size={16} /></button>
          </div>
        ))}
        <button type="button" className="btn outline small" style={{ alignSelf: 'flex-start' }} onClick={() => set('allergies', [...allergies, { type: 'Drug', substance: '', reaction: '' }])}><Plus size={13} /> {t.addAllergy}</button>
      </section>

      <section className="col" style={{ gap: 0 }}>
        <h3 style={{ marginBottom: 6 }}>{t.question}</h3>
        {HISTORY_ITEMS.map((item, q) => (
          <div key={item} className="question-row">
            <div className="grow">
              <div>{t.items[q]}</div>
              {q === 0 && history[item] === 'Yes' && (
                <div className="row center" style={{ gap: 6, marginTop: 8 }}>
                  <span className="small">{t.side}</span>
                  {SIDES.map((s, i) => (
                    <button type="button" key={s} className={'tag ' + (history.earSide === s ? 'blue' : '')} style={{ border: 0 }} onClick={() => set('history', { ...history, earSide: s })}>{t.sides[i]}</button>
                  ))}
                </div>
              )}
            </div>
            <div className="row" style={{ gap: 6, flex: 'none' }}>
              {ANSWERS.map((answer, a) => (
                <button type="button" key={answer} className={'choice' + (history[item] === answer ? ' on' : '')} onClick={() => set('history', { ...history, [item]: answer })}>{t.answers[a]}</button>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="col" style={{ gap: 8 }}>
        <h3>{t.medicines}</h3>
        <div style={{ maxWidth: 460 }}>
          <Combo field="drugs" value={medText} placeholder={t.pick} dir="ltr" onChange={(v) => {
            if (v && !medicines.includes(v)) set('medicines', [...medicines, v])
            setMedText('')
          }} />
        </div>
        {medicines.length === 0 && <p className="muted small">{t.noMeds}</p>}
        {medicines.map((m) => (
          <div key={m} className="list-item" style={{ maxWidth: 460 }}>
            <b className="grow" style={{ fontSize: 13 }} dir="ltr">{m}</b>
            <button type="button" className="icon-plain" onClick={() => set('medicines', medicines.filter((x) => x !== m))}><X size={15} /></button>
          </div>
        ))}
      </section>

      {showNewInfo && (
        <section className="col" style={{ gap: 6 }}>
          <label className="label">{t.newInfo}</label>
          <textarea className="field" rows={3} value={value.newInfo || ''} placeholder={t.newInfoPlaceholder} onChange={(e) => set('newInfo', e.target.value)} />
        </section>
      )}
    </div>
  )
}

// Cleans the form for sending (drops empty allergy rows)
export function historyAnswers(value) {
  const history = { ...(value.history || {}) }
  if (history[HISTORY_ITEMS[0]] !== 'Yes') delete history.earSide
  return { allergies: (value.allergies || []).filter((a) => a.substance), history, medicines: value.medicines || [], newInfo: (value.newInfo || '').trim() }
}

function OnFile({ t, answers }) {
  const allergies = (answers.allergies || []).filter((a) => a.substance)
  const history = answers.history || {}
  const yes = HISTORY_ITEMS.filter((item) => history[item] === 'Yes')
  return (
    <div className="grid-3">
      <div className="card inner"><b>{t.allergies}</b>{allergies.length ? allergies.map((a, i) => <div key={i} style={{ fontSize: 13 }} dir="ltr">{a.substance}{a.reaction ? ` (${a.reaction})` : ''}</div>) : <div className="small">{t.none}</div>}</div>
      <div className="card inner"><b>{t.question}</b>{yes.length ? yes.map((item) => <div key={item} style={{ fontSize: 13 }}>{t.items[HISTORY_ITEMS.indexOf(item)]}</div>) : <div className="small">{t.none}</div>}</div>
      <div className="card inner"><b>{t.medicines}</b>{(answers.medicines || []).length ? answers.medicines.map((m) => <div key={m} style={{ fontSize: 13 }} dir="ltr">{m}</div>) : <div className="small">{t.none}</div>}</div>
    </div>
  )
}

// "Before visit": one question, then the same form prefilled with the last answers
export default function Intake({ lang, current, reload }) {
  const t = HISTORY_TEXT[lang]
  const toast = useToast()
  const last = current.intake
  const lastAnswers = last && last.answers && !String(last.answers.source || '').startsWith('Front desk') ? last.answers : null
  const [mode, setMode] = useState('ask') // ask | edit | sent | none
  const [form, setForm] = useState(() => (lastAnswers ? { ...emptyHistory(), ...lastAnswers, newInfo: '' } : emptyHistory()))
  const [sending, setSending] = useState(false)

  async function submit() {
    setSending(true)
    try {
      await api.post(`/me/patients/${current.patient.id}/intake`, { answers: { consent: true, source: 'Before visit update', ...historyAnswers(form) } })
      setMode('sent')
      reload()
    } catch (err) { toast.error(err) } finally { setSending(false) }
  }

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="row between center wrap">
        <div>
          <h1>{t.title}</h1>
          <p className="muted">{t.sub}</p>
        </div>
        {last && <span className="small">{t.lastSent}: {new Date(last.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB')} ({last.confirmedAt ? t.confirmed : t.pending})</span>}
      </div>

      {lastAnswers && mode !== 'edit' && (
        <div className="card col"><b>{t.current}{lastAnswers.source === 'Sign-up' ? ` (${t.fromSignUp})` : ''}</b><OnFile t={t} answers={lastAnswers} /></div>
      )}

      {mode === 'ask' && (
        <div className="card row center wrap" style={{ gap: 12 }}>
          <ClipboardEdit size={22} color="var(--blue)" />
          <b className="grow">{t.ask}</b>
          <button className="btn" onClick={() => setMode('edit')}>{t.yes}</button>
          <button className="btn outline" onClick={() => setMode('none')}>{t.no}</button>
        </div>
      )}
      {mode === 'none' && <div className="card green row center"><Check size={20} /> {t.noChange}</div>}
      {mode === 'sent' && <div className="card green row center"><Check size={20} /> {t.sent}</div>}

      {mode === 'edit' && (
        <div className="card col">
          <HistoryForm lang={lang} value={form} onChange={setForm} showNewInfo />
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
            <button className="btn outline" onClick={() => setMode('ask')}>{t.cancel}</button>
            <button className="btn" disabled={sending} onClick={submit}>{sending ? t.sending : t.send}</button>
          </div>
        </div>
      )}
    </div>
  )
}
