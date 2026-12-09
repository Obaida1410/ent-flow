// =========================================================
// PatientHome.jsx  (wireframe W10)
// Next appointment, the urgent button, today's medicines and check-in,
// and the patient's reports (prescriptions, approved visit summaries,
// documents). Every text exists in English and Arabic; "t" holds the
// texts for the language selected now.
// =========================================================
import { useState } from 'react'
import { Pill, HeartPulse, FileText, AlertTriangle, Check, CalendarDays, Phone, Printer, ClipboardList, Ear } from 'lucide-react'
import { Modal, Loading, ErrorBox, useToast } from '../../components/feedback.jsx'
import { SummaryText } from '../../components/clinical.jsx'
import { api, openProtectedFile } from '../../services/api.js'
import { EarBuddy, NoseBuddy, ThroatBuddy, Star, Cloud } from '../../components/kids/KidsArt.jsx'
import useLoad from '../../hooks/useLoad.js'
import { Select } from '../../components/fields.jsx'
import RxQr from '../../components/RxQr.jsx'

const TEXT = {
  en: {
    hello: 'Hello', sub: 'Here is what matters for your care today.', next: 'Next appointment', noNext: 'No upcoming appointment', with: 'with',
    today: 'Today', noMeds: 'No current medicines recorded.', checkin: 'Daily check-in', checkinSub: (f) => `${f.program}, day ${f.day} of ${f.daysTotal}`, start: 'Start now',
    reports: 'My reports', prescriptions: 'Prescriptions', summaries: 'Visit summaries', documents: 'Documents', none: 'Nothing yet.',
    urgent: 'Urgent request', urgentSub: 'Tell the clinic what is wrong. Reception is alerted right away and calls you back.', emergency: 'Emergency? Call 123',
    urgentConfirm: 'Choose what is happening, or write it in your own words. Reception will call you to book the first available slot.', send: 'Send alert',
    urgentPick: 'What is happening?', urgentOther: 'Something else (write it below)', urgentWrite: 'Describe the problem', urgentNeed: 'Choose a reason or write it',
    urgentReasons: ['Sudden hearing loss', 'Heavy nosebleed', 'Bleeding after surgery', 'Severe ear pain', 'High fever after surgery', 'Difficulty breathing or swallowing', 'Swelling of the face or neck'],
    book: 'Book an appointment', bookSub: 'Pick a free day and time yourself.', cancel: 'Cancel', alerted: 'The clinic has been alerted. Keep your phone near you.',
    taken: 'Taken', tap: 'Mark as taken', takenNote: 'Ticks are saved on this device only.', allergies: 'Allergies', noAllergies: 'No known allergies',
    print: 'Print', close: 'Close', prescription: 'Prescription', sendTo: 'Send to a partner pharmacy', send2: 'Send', sentOk: 'Sent. The pharmacy will prepare it.', noPartners: 'Show the QR code at any pharmacy.', scan: 'Pharmacy: scan to check and dispense', code: 'Code', dispensed: 'Dispensed', sent: 'Sent to', pickPharmacy: 'Choose a pharmacy', issued: 'Issued', advice: 'Advice', intake: 'Before your visit', intakeSub: 'Answer the history questions before you come.',
    hearing: 'Latest hearing test',
    kidsHello: (n) => `Hi ${n}! 👋`, kidsSub: 'Echo, Sniff and Gulp are here to help you feel better.', kidsStars: 'Medicine stars today', kidsTip: 'Tip: tap a medicine after you take it to win a star!',
    buddies: [['Echo', 'Looks after your ears'], ['Sniff', 'Looks after your nose'], ['Gulp', 'Looks after your throat']],
    buddyFacts: ['Loud music can tire your ears. Keep the volume low!', 'Blow your nose gently, one side at a time.', 'Sip water often to keep your throat happy.'],
  },
  ar: {
    hello: 'مرحباً', sub: 'هذا ما يهم لرعايتك اليوم.', next: 'موعدك القادم', noNext: 'لا يوجد موعد قادم', with: 'مع',
    today: 'مهام اليوم', noMeds: 'لا توجد أدوية حالية مسجلة.', checkin: 'المتابعة اليومية', checkinSub: (f) => `${f.program}، اليوم ${f.day} من ${f.daysTotal}`, start: 'ابدأ الآن',
    reports: 'تقاريري', prescriptions: 'الوصفات', summaries: 'ملخصات الزيارات', documents: 'المستندات', none: 'لا يوجد شيء بعد.',
    urgent: 'طلب عاجل', urgentSub: 'أخبر العيادة بالمشكلة. يتم تنبيه الاستقبال فوراً وسيتصلون بك.', emergency: 'طوارئ؟ اتصل 123',
    urgentConfirm: 'اختر ما يحدث أو اكتبه بكلماتك. سيتصل بك الاستقبال لحجز أقرب موعد.', send: 'إرسال التنبيه',
    urgentPick: 'ماذا يحدث؟', urgentOther: 'شيء آخر (اكتبه بالأسفل)', urgentWrite: 'صف المشكلة', urgentNeed: 'اختر سبباً أو اكتبه',
    urgentReasons: ['فقدان مفاجئ للسمع', 'نزيف شديد من الأنف', 'نزيف بعد العملية', 'ألم شديد في الأذن', 'حرارة عالية بعد العملية', 'صعوبة في التنفس أو البلع', 'تورم في الوجه أو الرقبة'],
    book: 'احجز موعداً', bookSub: 'اختر اليوم والوقت المتاح بنفسك.', cancel: 'إلغاء', alerted: 'تم تنبيه العيادة. أبقِ هاتفك بجانبك.',
    taken: 'تم', tap: 'تم أخذها', takenNote: 'العلامات محفوظة على هذا الجهاز فقط.', allergies: 'الحساسية', noAllergies: 'لا توجد حساسية معروفة',
    print: 'طباعة', close: 'إغلاق', prescription: 'وصفة طبية', sendTo: 'إرسال إلى صيدلية شريكة', send2: 'إرسال', sentOk: 'تم الإرسال. ستجهزها الصيدلية.', noPartners: 'اعرض رمز QR في أي صيدلية.', scan: 'الصيدلية: امسح الرمز للتحقق والصرف', code: 'الرمز', dispensed: 'تم الصرف', sent: 'أُرسلت إلى', pickPharmacy: 'اختر صيدلية', issued: 'تاريخ الإصدار', advice: 'نصائح', intake: 'قبل زيارتك', intakeSub: 'أجب على أسئلة التاريخ المرضي قبل حضورك.',
    hearing: 'آخر اختبار سمع',
    kidsHello: (n) => `أهلاً ${n}! 👋`, kidsSub: 'إيكو وسنيف وجلب هنا ليساعدوك على التحسن.', kidsStars: 'نجوم الدواء اليوم', kidsTip: 'اضغط على الدواء بعد أن تأخذه لتربح نجمة!',
    buddies: [['إيكو', 'يعتني بأذنيك'], ['سنيف', 'يعتني بأنفك'], ['جلب', 'يعتني بحلقك']],
    buddyFacts: ['الصوت العالي يتعب أذنيك. اخفض الصوت!', 'امسح أنفك بلطف، جهة واحدة كل مرة.', 'اشرب الماء كثيراً ليبقى حلقك سعيداً.'],
  },
}

const locale = (lang) => (lang === 'ar' ? 'ar-EG' : 'en-GB')
const today = () => new Date().toISOString().slice(0, 10)

// Medicine ticks for today, kept in this browser only
function useTakenToday(patientId) {
  const key = `ent-flow-taken-${patientId}-${today()}`
  const [taken, setTaken] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) || [] } catch { return [] }
  })
  function toggle(id) {
    const next = taken.includes(id) ? taken.filter((x) => x !== id) : [...taken, id]
    setTaken(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* kept until reload */ }
  }
  return [taken, toggle]
}

export default function PatientHome({ lang, current, onNavigate, kids = false }) {
  const t = TEXT[lang]
  const toast = useToast()
  const { patient, allergies, medications, appointments, prescriptions, followups, summaries, documents, audiograms } = current
  const [taken, toggleTaken] = useTakenToday(patient.id)
  const [confirmUrgent, setConfirmUrgent] = useState(false)
  const [urgentReason, setUrgentReason] = useState('')
  const [urgentText, setUrgentText] = useState('')
  const [alerted, setAlerted] = useState(false)
  const [openRx, setOpenRx] = useState(null)

  const next = appointments
    .filter((a) => new Date(a.startsAt) >= new Date(Date.now() - 3600000) && !['Completed', 'Cancelled', 'No-show'].includes(a.status))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0]
  const activeFollowup = followups[0]

  async function sendUrgent() {
    const text = urgentReason === t.urgentOther || !urgentReason ? urgentText.trim() : (urgentText.trim() ? `${urgentReason}: ${urgentText.trim()}` : urgentReason)
    if (!text) return toast.error(t.urgentNeed)
    try {
      await api.post(`/me/patients/${patient.id}/urgent`, { text })
      setAlerted(true)
      setConfirmUrgent(false)
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <div className="col" style={{ gap: 18 }}>
      {kids && <KidsHero t={t} name={patient.fullName.split(' ')[0]} medications={medications} taken={taken} />}
      <div>
        {!kids && <h1>{t.hello}, {patient.fullName.split(' ')[0]}</h1>}
        {!kids && <p className="muted" style={{ marginTop: 4 }}>{t.sub}</p>}
        <div className={'row wrap' + (kids ? '' : ' mt')} style={{ gap: 6 }}>
          {allergies.map((a) => <span key={a.id} className="tag red"><AlertTriangle size={12} /> {t.allergies}: {a.substance}</span>)}
        </div>
      </div>

      <div className="patient-grid">
        <div className="card blue">
          <div className="row center"><CalendarDays size={22} /><div className="small">{t.next}</div></div>
          {next ? (
            <>
              <div style={{ fontSize: 26, fontWeight: 600, margin: '14px 0 4px' }}>
                {new Date(next.startsAt).toLocaleString(locale(lang), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </div>
              <div className="small">{next.visitType || next.reason}{next.doctorName ? `, ${t.with} ${next.doctorName}` : ''}</div>
            </>
          ) : <div style={{ fontSize: 20, fontWeight: 600, margin: '14px 0 4px' }}>{t.noNext}</div>}
          <button className="btn white mt" onClick={() => onNavigate('book')}><CalendarDays size={14} /> {t.book}</button>
        </div>

        {/* The urgent button is a full red card so it cannot be missed */}
        <div className="card red col">
          <div className="row center"><AlertTriangle size={20} /><h2>{t.urgent}</h2></div>
          <div className="small">{alerted ? t.alerted : t.urgentSub}</div>
          <div className="row center">
            <button className="btn" disabled={alerted} onClick={() => setConfirmUrgent(true)}><Phone size={14} /> {alerted ? <Check size={14} /> : t.urgent}</button>
            <span className="small">{t.emergency}</span>
          </div>
        </div>
      </div>

      <div className="patient-grid">
        <div className="card col">
          <h2>{t.today}</h2>
          {medications.length === 0 && <p className="muted">{t.noMeds}</p>}
          {medications.map((m) => {
            const done = taken.includes(m.id)
            return (
              <button key={m.id} className={'list-item' + (done ? ' selected' : '')} onClick={() => toggleTaken(m.id)}>
                <Pill size={20} color="#2f74d6" />
                <div className="grow"><b dir="ltr">{m.name}</b>{m.dose && <div className="small" dir="ltr">{m.dose}</div>}</div>
                {done ? <span className="tag blue"><Check size={12} /> {t.taken}</span> : <span className="small">{t.tap}</span>}
              </button>
            )
          })}
          {medications.length > 0 && <span className="small">{t.takenNote}</span>}
          {activeFollowup && (
            <button className="list-item" onClick={() => onNavigate('checkin')}>
              <HeartPulse size={20} color="#2f74d6" />
              <div className="grow"><b>{t.checkin}</b><div className="small">{t.checkinSub(activeFollowup)}</div></div>
              <span className="btn small">{t.start}</span>
            </button>
          )}
          <button className="list-item" onClick={() => onNavigate('intake')}>
            <ClipboardList size={20} color="#2f74d6" />
            <div className="grow"><b>{t.intake}</b><div className="small">{t.intakeSub}</div></div>
          </button>
        </div>

        <div className="card col">
          <h2>{t.reports}</h2>
          <div className="card sky">
            <div className="row center"><Pill size={18} /><b>{t.prescriptions}</b></div>
            <div className="col mt" style={{ gap: 6 }}>
              {prescriptions.length === 0 && <span className="small">{t.none}</span>}
              {prescriptions.map((rx) => (
                <button key={rx.id} className="list-item" onClick={() => setOpenRx(rx.id)}>
                  <div className="grow"><b>{new Date(rx.issuedAt).toLocaleDateString(locale(lang))}</b><div className="small" dir="ltr">{rx.items.map((i) => i.drug).join(', ')}</div></div>
                </button>
              ))}
            </div>
          </div>
          <div className="card amber">
            <div className="row center"><FileText size={18} /><b>{t.summaries}</b></div>
            {summaries.length === 0 && <div className="small mt">{t.none}</div>}
            {summaries.map((s) => (
              <div key={s.id} className="card inner mt" dir="ltr">
                <div className="small">{new Date(s.approvedAt).toLocaleDateString(locale(lang))}</div>
                <SummaryText text={s.content} />
              </div>
            ))}
          </div>
          {audiograms.length > 0 && (
            <div className="card sky">
              <div className="row center"><Ear size={18} /><b>{t.hearing}</b></div>
              <div className="small mt">{new Date(audiograms[0].testDate).toLocaleDateString(locale(lang))}</div>
            </div>
          )}
          {documents.length > 0 && (
            <div>
              <b>{t.documents}</b>
              <div className="col mt" style={{ gap: 6 }}>
                {documents.map((d) => (
                  <button key={d.id} className="list-item" onClick={() => openProtectedFile(`/api/me/documents/${d.id}/file`).catch(toast.error)}>
                    <FileText size={16} /><div className="grow"><b style={{ fontSize: 13 }}>{d.label || d.docType}</b><div className="small">{new Date(d.createdAt).toLocaleDateString(locale(lang))}</div></div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {confirmUrgent && (
        <Modal title={t.urgent} onClose={() => setConfirmUrgent(false)} width={440}
          footer={<><button className="btn outline" onClick={() => setConfirmUrgent(false)}>{t.cancel}</button><button className="btn danger" onClick={sendUrgent}>{t.send}</button></>}>
          <p>{t.urgentConfirm}</p>
          <div className="col mt" style={{ gap: 10 }}>
            <Select options={[...t.urgentReasons, t.urgentOther]} value={urgentReason} onChange={setUrgentReason} placeholder={t.urgentPick} />
            <textarea className="field" rows={3} maxLength={400} value={urgentText} onChange={(e) => setUrgentText(e.target.value)} placeholder={t.urgentWrite} />
          </div>
        </Modal>
      )}
      {openRx && <PrescriptionView id={openRx} t={t} lang={lang} patient={patient} onClose={() => setOpenRx(null)} />}
    </div>
  )
}

// Kids mode header: friendly characters, medicine stars and a fun fact
function KidsHero({ t, name, medications, taken }) {
  const [fact, setFact] = useState(null)
  const Buddies = [EarBuddy, NoseBuddy, ThroatBuddy]
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="kids-hero">
        <Cloud style={{ top: 10, right: 120 }} />
        <Cloud style={{ bottom: 6, right: 20, animationDuration: '18s' }} />
        <EarBuddy />
        <div className="grow" style={{ position: 'relative' }}>
          <h1>{t.kidsHello(name)}</h1>
          <p>{t.kidsSub}</p>
          {medications.length > 0 && (
            <div className="row center wrap mt" style={{ gap: 10 }}>
              <b style={{ color: '#5b4bb3', fontSize: 13 }}>{t.kidsStars}</b>
              <div className="kids-stars">
                {medications.map((m) => <Star key={m.id} filled={taken.includes(m.id)} className={taken.includes(m.id) ? 'won' : ''} />)}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="kids-buddies">
        {Buddies.map((Buddy, i) => (
          <button key={i} className="kids-buddy" onClick={() => setFact(fact === i ? null : i)}>
            <Buddy className="" />
            <b>{t.buddies[i][0]}</b>
            <span className="small">{t.buddies[i][1]}</span>
          </button>
        ))}
      </div>
      {fact !== null && <div className="kids-tip">💡 {t.buddyFacts[fact]}</div>}
      {medications.length > 0 && <div className="kids-tip">⭐ {t.kidsTip}</div>}
    </div>
  )
}

// A prescription as the patient sees it. Printable; no signature line.
function PrescriptionView({ id, t, lang, patient, onClose }) {
  const toast = useToast()
  const { data, loading, error, reload } = useLoad(() => api.get(`/me/prescriptions/${id}`), [id])
  const partners = useLoad(() => api.get('/me/pharmacies'), [])
  const [pharmacyId, setPharmacyId] = useState('')
  async function send() {
    try { await api.post(`/me/prescriptions/${id}/send`, { pharmacyId }); toast.success(t.sentOk); reload() } catch (err) { toast.error(err) }
  }
  return (
    <Modal title={t.prescription} onClose={onClose} width={640}
      footer={<><button className="btn outline" onClick={onClose}>{t.close}</button><button className="btn" onClick={() => window.print()}><Printer size={14} /> {t.print}</button></>}>
      {loading && <Loading />}
      <ErrorBox error={error} />
      {data && (
        <div className="print-sheet col" dir="ltr">
          <div className="row between">
            <div className="logo" style={{ margin: 0, fontSize: 20 }}>ENT<span>Flow</span></div>
            <div className="small" style={{ textAlign: 'right' }}>{t.issued}: {new Date(data.issuedAt).toLocaleDateString(locale(lang))}<br />{data.id}</div>
          </div>
          <div><b>{patient.fullName}</b> <span className="small">{patient.fileNo}{data.weightKg ? ` · ${data.weightKg} kg` : ''}</span></div>
          <div className="small">{data.doctorName}</div>
          <table className="data-table">
            <thead><tr><th>Medicine</th><th>Dose</th><th>Route</th><th>How often</th><th>For</th><th>Instructions</th></tr></thead>
            <tbody>
              {data.items.map((i) => (
                <tr key={i.id}><td><b>{i.drug}</b></td><td>{i.dose}</td><td>{i.route}</td><td>{i.frequency}</td><td>{i.duration}</td><td>{i.instructions}</td></tr>
              ))}
            </tbody>
          </table>
          {data.advice.length > 0 && <div><b>{t.advice}:</b> {data.advice.join(' · ')}</div>}
          <RxQr prescription={data} labels={t} />
          {!data.dispensedAt && (
            <div className="card sky no-print" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
              <b>{t.sendTo}</b>
              {partners.data && partners.data.length > 0 ? (
                <div className="row center mt" style={{ gap: 8 }}>
                  <div className="grow"><Select options={partners.data.map((p) => ({ value: p.id, label: p.name }))} value={pharmacyId} onChange={setPharmacyId} placeholder={t.pickPharmacy} /></div>
                  <button className="btn" disabled={!pharmacyId} onClick={send}>{t.send2}</button>
                </div>
              ) : <div className="small mt">{t.noPartners}</div>}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
