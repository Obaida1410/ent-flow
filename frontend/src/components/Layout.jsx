// =========================================================
// Layout.jsx
// The frame around every signed-in page: sidebar on the left, top bar
// (patient search, notifications bell, signed-in user menu) and the
// page itself in the middle.
//
// Notifications come from the backend every 30 seconds. New red ones
// are added to the on-demand "Alerts" list (Alerts.jsx); nothing pops
// up over the page (Lecture 6: avoid excessive alerts).
// =========================================================
import { useEffect, useRef, useState } from 'react'
import { Bell, LogOut, ChevronDown, Ear, KeyRound, CheckCheck } from 'lucide-react'
import { Avatar } from './ui.jsx'
import { useAlerts, AlertsButton } from './Alerts.jsx'
import PatientPicker from './PatientPicker.jsx'
import ChangePassword from './ChangePassword.jsx'
import { api } from '../services/api.js'

const POLL_MS = 30000

// The help chatbot is an optional part (patient care module); shown when its file exists
const HelpChat = (Object.values(import.meta.glob('./HelpChat.jsx', { eager: true }))[0] || {}).default || null

function Sidebar({ menu, activePage, onNavigate, onLogout, labels }) {
  return (
    <aside className="sidebar">
      <div className="logo"><Ear size={26} /> ENT<span>Flow</span></div>
      <nav className="col" style={{ gap: 2 }}>
        {menu.map((item) => {
          const Icon = item.icon
          return (
            <button key={item.id} className={'nav-item' + (item.id === activePage ? ' active' : '')} onClick={() => onNavigate(item.id)}>
              <Icon size={18} /> {item.label}
            </button>
          )
        })}
      </nav>
      <div className="sidebar-promo">
        {labels.promo}
        <img src="/icons/head.png" alt="" />
      </div>
      <button className="nav-item" onClick={onLogout}>
        <LogOut size={18} /> {labels.logout}
      </button>
    </aside>
  )
}

// Follow-up red / amber flags go to the on-demand Alerts list (doctor and
// assistant). The id includes the latest check-in, so a new bad answer
// raises a new alert even after the previous one was dismissed.
function FollowupAlerts() {
  const { raise } = useAlerts()
  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const list = await api.get('/followups')
        if (!alive) return
        for (const f of list) {
          if (!['Red', 'Amber'].includes(f.level) || f.acknowledgedAt) continue
          raise({
            id: `followup-${f.id}-${(f.lastCheckin && f.lastCheckin.createdAt) || f.level}`,
            level: f.level === 'Red' ? 'red' : 'amber',
            title: `${f.level} follow-up: ${f.patientName}`,
            text: `${f.program}, day ${f.day} of ${f.daysTotal}. ${f.reason || ''}`.trim(),
            page: 'followup',
          })
        }
      } catch { /* no access or offline: nothing to raise */ }
    }
    load()
    const timer = setInterval(load, POLL_MS)
    return () => { alive = false; clearInterval(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

// Bell with the list of notifications from the backend
function NotificationBell({ onNavigate, canOpen }) {
  const { raise } = useAlerts()
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const shown = useRef(new Set())

  async function load() {
    try {
      const list = await api.get('/notifications')
      setItems(list)
      // Unread red notifications pop up once per session
      for (const n of list) {
        if (n.level === 'red' && !n.read && !shown.current.has(n.id)) {
          shown.current.add(n.id)
          raise({ id: n.id, title: n.title, text: n.body, page: n.page })
        }
      }
    } catch { /* the bell simply stays as it was */ }
  }

  useEffect(() => {
    load()
    const timer = setInterval(load, POLL_MS)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const unread = items.filter((n) => !n.read)

  async function markAll() {
    await api.post('/notifications/read', { ids: unread.map((n) => n.id) }).catch(() => {})
    load()
  }

  return (
    <div className="menu-anchor">
      <button className="bell" title="Notifications" onClick={() => setOpen(!open)}>
        <Bell size={19} />
        {unread.length > 0 && <span className="bell-count">{unread.length}</span>}
      </button>
      {open && (
        <div className="dropdown notif-panel" onMouseLeave={() => setOpen(false)}>
          <div className="row between center">
            <b>Notifications</b>
            {unread.length > 0 && <button className="btn small outline" onClick={markAll}><CheckCheck size={13} /> Mark all read</button>}
          </div>
          {items.length === 0 && <p className="small mt">No notifications.</p>}
          <div className="col mt" style={{ gap: 6, maxHeight: 380, overflow: 'auto' }}>
            {items.map((n) => (
              <button
                key={n.id}
                className={'notif' + (n.read ? '' : ' unread') + (n.level === 'red' ? ' red' : '')}
                onClick={async () => {
                  await api.post('/notifications/read', { ids: [n.id] }).catch(() => {})
                  if (n.page && canOpen(n.page)) onNavigate(n.page)
                  setOpen(false)
                  load()
                }}
              >
                <b>{n.title}</b>
                {n.body && <span>{n.body}</span>}
                <span className="small">{new Date(n.createdAt).toLocaleString()}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function UserMenu({ user, onLogout, labels }) {
  const [open, setOpen] = useState(false)
  const [changing, setChanging] = useState(false)
  return (
    <div className="menu-anchor">
      <button className="topbar-user" onClick={() => setOpen(!open)}>
        <Avatar name={user.fullName} />
        <div style={{ textAlign: 'start' }}>
          <b>{user.fullName}</b>
          <div className="small">{user.title}</div>
        </div>
        <ChevronDown size={16} color="#64748b" />
      </button>
      {open && (
        <div className="dropdown" style={{ minWidth: 220 }} onMouseLeave={() => setOpen(false)}>
          <div className="small" style={{ padding: '4px 8px' }}>{user.roleLabel} · {user.username}</div>
          <button className="nav-item" onClick={() => { setChanging(true); setOpen(false) }}><KeyRound size={16} /> {labels.changePassword || 'Change password'}</button>
          <button className="nav-item" onClick={onLogout}><LogOut size={16} /> {labels.logout}</button>
        </div>
      )}
      {changing && <ChangePassword onClose={() => setChanging(false)} />}
    </div>
  )
}

const STAFF_LABELS = { promo: 'Better care through smarter ENT technology', logout: 'Log out' }

export default function AppShell({
  user, menu, activePage, onNavigate, onLogout, navButtons, children, onPatientSearch = null,
  dir = 'ltr', labels = STAFF_LABELS, topbarExtra = null, className = '',
}) {
  const canOpen = (id) => menu.some((item) => item.id === id)
  return (
    <div className={'app ' + className} dir={dir}>
      <Sidebar menu={menu} activePage={activePage} onNavigate={onNavigate} onLogout={onLogout} labels={labels} />
      <div className="main-wrap">
        <div className="topbar">
          {navButtons}
          {onPatientSearch && <div style={{ flex: 1, maxWidth: 460 }}><PatientPicker onPick={onPatientSearch} /></div>}
          <div className="grow" />
          {topbarExtra}
          {user.role !== 'patient' && <AlertsButton />}
          {['doctor', 'nurse'].includes(user.role) && <FollowupAlerts />}
          <NotificationBell onNavigate={onNavigate} canOpen={canOpen} />
          <UserMenu user={user} onLogout={onLogout} labels={labels} />
        </div>
        <main className="main" key={activePage}>{children}</main>
      </div>
      {HelpChat && <HelpChat dir={dir} />}
    </div>
  )
}
