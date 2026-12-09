// =========================================================
// PatientApp.jsx
// The patient / parent web app. Same frame as the staff screens
// (sidebar, top bar, back / forward arrows) with an English / Arabic
// switch. Arabic is right-to-left: dir="rtl" on the frame flips the
// whole layout.
//
// Data comes from GET /api/me/overview. A parent account can be linked
// to several children; a switcher picks whose record is shown.
// =========================================================
import { useState } from 'react'
import { Home, HeartPulse, ClipboardList, Scissors, Sparkles, CalendarPlus, UserRound } from 'lucide-react'
import AppShell from '../../components/Layout.jsx'
import { Segmented } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty } from '../../components/feedback.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'
import PatientHome from './PatientHome.jsx'
import DailyCheckin from './DailyCheckin.jsx'
import Intake from './Intake.jsx'
import PatientSurgery from './PatientSurgery.jsx'
import PatientBooking from './PatientBooking.jsx'
import PatientProfile from './PatientProfile.jsx'

const SCREENS = { home: PatientHome, book: PatientBooking, checkin: DailyCheckin, intake: Intake, surgery: PatientSurgery, profile: PatientProfile }
const MENU_ICONS = { home: Home, book: CalendarPlus, checkin: HeartPulse, intake: ClipboardList, surgery: Scissors, profile: UserRound }
const LANG_KEY = 'ent-flow-patient-lang'
const KIDS_KEY = 'ent-flow-kids-mode'   // parent's choice: 'off' turns Kids mode off

// Sidebar links and frame texts in both languages
const MENU_TEXT = {
  en: { home: 'My health', book: 'Book appointment', profile: 'My details', checkin: 'Daily check-in', intake: 'Before your visit', surgery: 'Before your surgery', promo: 'Your ENT care, in one place', logout: 'Log out', changePassword: 'Change password', title: 'Patient', parentTitle: 'Parent / guardian', kids: 'Kids mode', whose: 'Showing the record of', none: 'No patient record is linked to this account yet. Please contact the clinic.' },
  ar: { home: 'صحتي', book: 'حجز موعد', profile: 'بياناتي', checkin: 'المتابعة اليومية', intake: 'قبل زيارتك', surgery: 'قبل العملية', promo: 'رعاية الأنف والأذن والحنجرة في مكان واحد', logout: 'تسجيل الخروج', changePassword: 'تغيير كلمة المرور', title: 'مريض', parentTitle: 'ولي الأمر', kids: 'وضع الأطفال', whose: 'عرض ملف', none: 'لا يوجد ملف مريض مرتبط بهذا الحساب بعد. يرجى التواصل مع العيادة.' },
}

function readLang() {
  try { return localStorage.getItem(LANG_KEY) === 'ar' ? 'ar' : 'en' } catch { return 'en' }
}

export default function PatientApp({ user, screen, onNavigate, onLogout, navButtons }) {
  const [lang, setLangState] = useState(readLang)
  const [currentId, setCurrentId] = useState(null)
  const [kidsPref, setKidsPref] = useState(() => { try { return localStorage.getItem(KIDS_KEY) || 'on' } catch { return 'on' } })
  const { data, loading, error, reload } = useLoad(() => api.get('/me/overview'), [])
  const text = MENU_TEXT[lang]

  function setLang(next) {
    setLangState(next)
    try { localStorage.setItem(LANG_KEY, next) } catch { /* the choice is kept until the page reloads */ }
  }

  const page = SCREENS[screen] ? screen : 'home'
  const Screen = SCREENS[page]
  const menu = Object.keys(SCREENS).map((id) => ({ id, label: text[id], icon: MENU_ICONS[id] }))

  const patients = (data && data.patients) || []
  const current = patients.find((p) => p.patient.id === currentId) || patients[0] || null
  const isParent = patients.some((p) => p.patient.isChild)

  // Kids mode: on by default for a child's record; the parent can turn it off
  const kids = Boolean(current && current.patient.isChild && kidsPref !== 'off')
  function toggleKids() {
    const next = kids ? 'off' : 'on'
    setKidsPref(next)
    try { localStorage.setItem(KIDS_KEY, next) } catch { /* kept until reload */ }
  }

  const languageSwitch = (
    <div className="row center" style={{ gap: 8 }}>
      {current && current.patient.isChild && (
        <button className={'kids-toggle' + (kids ? ' on' : '')} onClick={toggleKids} aria-pressed={kids}><Sparkles size={14} /> {text.kids}</button>
      )}
    <div className="seg">
      <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
      <button className={lang === 'ar' ? 'on' : ''} onClick={() => setLang('ar')}>العربية</button>
    </div>
    </div>
  )

  let content
  if (loading && !data) content = <Loading />
  else if (error) content = <ErrorBox error={error} onRetry={reload} />
  else if (!current) content = <Empty text={text.none} />
  else {
    content = (
      <>
        {patients.length > 1 && (
          <div className="row center wrap">
            <span className="small">{text.whose}</span>
            <Segmented options={patients.map((p) => p.patient.fullName)} value={current.patient.fullName} onChange={(name) => setCurrentId(patients.find((p) => p.patient.fullName === name).patient.id)} />
          </div>
        )}
        <Screen key={current.patient.id + page} lang={lang} data={data} current={current} reload={reload} onNavigate={onNavigate} kids={kids} />
      </>
    )
  }

  return (
    <AppShell
      user={{ ...user, title: isParent ? text.parentTitle : text.title }}
      menu={menu}
      activePage={page}
      onNavigate={onNavigate}
      onLogout={onLogout}
      navButtons={navButtons}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      labels={text}
      topbarExtra={languageSwitch}
      className={kids ? 'kids' : ''}
    >
      {content}
    </AppShell>
  )
}
