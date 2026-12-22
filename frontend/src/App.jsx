// =========================================================
// App.jsx
// Decides what to show:
//   1. still checking the session        -> a loading screen
//   2. nobody signed in                  -> the login page
//   3. a patient / parent account        -> the patient web app
//   4. staff                             -> sidebar frame + the open page
// The role comes from the backend (the signed-in account), never from
// a choice on the screen. useNavigation keeps the open page in the
// browser history, so Back and Forward work.
//
// Pages are found automatically (import.meta.glob): every file in
// pages/<role folder>/ that is listed in PAGE_FILES below becomes a page.
// So each team member's part can be merged on its own, and the sidebar
// only shows the pages that exist in the code right now.
// =========================================================
import { useEffect } from 'react'
import useNavigation from './useNavigation.js'
import { api } from './services/api.js'
import { startLive, stopLive } from './services/live.js'
import Login from './pages/Login.jsx'
import AppShell from './components/Layout.jsx'
import ChangePassword from './components/ChangePassword.jsx'
import { AlertProvider } from './components/Alerts.jsx'
import { Loading, Empty } from './components/feedback.jsx'
import { NavButtons } from './components/ui.jsx'
import { MENUS, RECORD_ROLES } from './menus.js'
import { useAuth } from './context/AuthContext.jsx'
import { useClinic } from './context/ClinicContext.jsx'

// Every page component that exists in the code (loaded with the app)
const FOUND = import.meta.glob(['./pages/doctor/*.jsx', './pages/nurse/*.jsx', './pages/reception/*.jsx', './pages/admin/*.jsx', './pages/pharmacy/*.jsx', './pages/patient/PatientApp.jsx', './pages/patient/QueueStatus.jsx'], { eager: true })
// v2.6: clinic hours for the booking screens (front-desk module) and the
// public prescription check page (pharmacy module), when they are merged
const SLOTS = import.meta.glob('./components/schedule/slots.js', { eager: true })['./components/schedule/slots.js']
const QueueStatusPage = FOUND['./pages/patient/QueueStatus.jsx'] ? FOUND['./pages/patient/QueueStatus.jsx'].default : null
const PharmacyVerify = FOUND['./pages/pharmacy/PharmacyVerify.jsx'] ? FOUND['./pages/pharmacy/PharmacyVerify.jsx'].default : null

// Page id (from menus.js) -> the file that draws it
const PAGE_FILES = {
  dashboard: './pages/doctor/Dashboard.jsx', schedule: './pages/doctor/Schedule.jsx', patients: './pages/doctor/Patients.jsx',
  record: './pages/doctor/PatientRecord.jsx', visit: './pages/doctor/VisitDetails.jsx', consultation: './pages/doctor/Consultation.jsx',
  prescription: './pages/doctor/Prescription.jsx', followup: './pages/doctor/FollowUp.jsx', hearing: './pages/doctor/HearingTools.jsx',
  referrals: './pages/doctor/Referrals.jsx', surgery: './pages/doctor/BeforeSurgery.jsx', news: './pages/doctor/EntNews.jsx',
  nurse: './pages/nurse/NurseWorkspace.jsx', scan: './pages/nurse/DocumentScan.jsx', stock: './pages/nurse/Stock.jsx', queue: './pages/reception/LiveQueue.jsx',
  owner: './pages/admin/Overview.jsx', users: './pages/admin/UserManagement.jsx', audit: './pages/admin/AuditLogs.jsx',
  pharmacy: './pages/pharmacy/PharmacyDesk.jsx', pharmacyProfile: './pages/pharmacy/PharmacyProfile.jsx',
}
const PAGES = Object.fromEntries(Object.entries(PAGE_FILES).filter(([, file]) => FOUND[file]).map(([id, file]) => [id, FOUND[file].default]))
const PatientApp = FOUND['./pages/patient/PatientApp.jsx'] ? FOUND['./pages/patient/PatientApp.jsx'].default : null

function NotYet({ text }) {
  return <div style={{ maxWidth: 560 }}><Empty text={text} /></div>
}

// The page a prescription QR code opens (/rx/<token>): public, no sign-in
const RX_TOKEN = (window.location.pathname.match(/^\/rx\/([0-9a-f]{32})$/i) || [])[1]

// v2.7: the page the queue QR code opens (/queue/<appointment>.<signature>)
const QUEUE_CODE = (window.location.pathname.match(/^\/queue\/([A-Za-z0-9-]+\.[0-9a-f]{20})$/) || [])[1]

export default function App() {
  if (QUEUE_CODE && QueueStatusPage) return <QueueStatusPage code={QUEUE_CODE} />
  if (RX_TOKEN && PharmacyVerify) return <PharmacyVerify token={RX_TOKEN.toLowerCase()} />
  return <ClinicApp />
}

function ClinicApp() {
  const { user, checking, logout } = useAuth()
  const clinic = useClinic()
  const nav = useNavigation()

  // v2.7: live updates while signed in
  useEffect(() => {
    if (!user) return undefined
    startLive()
    return () => stopLive()
  }, [user])

  // Clinic hours (admin settings) for every booking screen
  useEffect(() => {
    if (user) api.get('/settings/clinic').then((s) => SLOTS && SLOTS.setClinicHours(s.hours)).catch(() => {})
  }, [user])

  const arrows = <NavButtons canBack={nav.canBack} canForward={nav.canForward} onBack={nav.back} onForward={nav.forward} />

  if (checking) return <div className="center-screen"><Loading text="Starting ENT Flow…" /></div>
  if (!user) return <Login navButtons={arrows} />

  const role = user.role
  const openPage = (page) => nav.go(role, page)
  async function signOut() {
    clinic.clear()
    await logout()
    nav.go(null, null)
  }
  const passwordGate = user.mustChangePassword ? <ChangePassword required onClose={() => {}} /> : null

  if (role === 'patient') {
    return (
      <AlertProvider storageKey={`ent-alerts:${user.id}`} canOpen={() => true} onOpen={openPage}>
        {PatientApp
          ? <PatientApp user={user} screen={nav.page} onNavigate={openPage} onLogout={signOut} navButtons={arrows} />
          : <div className="center-screen"><NotYet text="The patient app is not part of this build yet." /></div>}
        {passwordGate}
      </AlertProvider>
    )
  }

  // Only the pages whose code is present are shown in the sidebar
  const menu = (MENUS[role] || []).filter((m) => PAGES[m.id])
  // A page this role cannot open (for example an old link) falls back to its first page
  const page = menu.some((m) => m.id === nav.page) ? nav.page : (menu[0] && menu[0].id)
  const Page = page ? PAGES[page] : null
  const openRecord = RECORD_ROLES.includes(role) && PAGES.record
    ? (patient) => { clinic.selectPatient(patient.id); openPage('record') }
    : (patient) => { clinic.selectPatient(patient.id); if (PAGES.patients) openPage('patients') }

  return (
    <AlertProvider storageKey={`ent-alerts:${user.id}`} canOpen={(id) => menu.some((item) => item.id === id)} onOpen={openPage}>
      <AppShell user={user} menu={menu} activePage={page} onNavigate={openPage} onLogout={signOut} navButtons={arrows} onPatientSearch={openRecord}>
        {Page ? <Page key={page} user={user} onNavigate={openPage} /> : <NotYet text="The pages for this role are not part of this build yet." />}
      </AppShell>
      {passwordGate}
    </AlertProvider>
  )
}
