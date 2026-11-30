// =========================================================
// Alerts.jsx
// Clinical alerts (follow-up red flags, allergies, urgent requests)
// shown ON DEMAND only.
//
// Why on demand: Lecture 6 (Medical decision support), "CDSS function":
// active systems must avoid generating excessive alerts (alert fatigue).
// Pages still call raise() — the alert is collected silently and the
// count appears on the "Alerts" button in the top bar. The clinician
// presses the button when they want to see the list. Nothing pops up
// over the page by itself.
//
// React idea: Context
//   <AlertProvider> wraps the staff screens. Any page inside it
//   can call  const { raise } = useAlerts()  and then
//   raise({ id, title, text, page?, level? })
// =========================================================
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { AlertTriangle, X, ChevronRight, CheckCheck, ShieldAlert } from 'lucide-react'

const AlertContext = createContext(null)

// Pages use this to reach the alert functions
export function useAlerts() {
  return useContext(AlertContext)
}

// - canOpen(page): true when this role can open that page
// - onOpen(page): opens the page the alert points to
export function AlertProvider({ canOpen, onOpen, children }) {
  const [alerts, setAlerts] = useState([])   // every alert collected since sign-in
  const [seen, setSeen] = useState(() => new Set())

  // Collect an alert. The same id is kept once.
  function raise(alert) {
    setAlerts((list) => (list.some((a) => a.id === alert.id) ? list : [{ level: 'red', ...alert, at: Date.now() }, ...list]))
  }

  function dismiss(id) {
    setAlerts((list) => list.filter((a) => a.id !== id))
  }

  function markSeen() {
    setSeen(new Set(alerts.map((a) => a.id)))
  }

  const unseen = alerts.filter((a) => !seen.has(a.id)).length

  return (
    <AlertContext.Provider value={{ raise, dismiss, markSeen, alerts, unseen, count: alerts.length, canOpen, onOpen }}>
      {children}
    </AlertContext.Provider>
  )
}

// The "Alerts" button in the top bar. Press it to see the list.
export function AlertsButton({ label = 'Alerts' }) {
  const ctx = useAlerts()
  const [open, setOpen] = useState(false)
  const box = useRef(null)

  // Close when clicking anywhere else
  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  if (!ctx) return null
  const { alerts, unseen, dismiss, markSeen, canOpen, onOpen } = ctx

  function toggle() {
    if (!open) markSeen()
    setOpen(!open)
  }

  return (
    <div className="menu-anchor" ref={box}>
      <button className={'alerts-btn' + (alerts.length ? ' has' : '')} title="Clinical alerts (shown only when you ask)" onClick={toggle} aria-expanded={open}>
        <ShieldAlert size={17} />
        <span>{label}</span>
        {alerts.length > 0 && <span className={'alerts-count' + (unseen ? ' new' : '')}>{alerts.length}</span>}
      </button>
      {open && (
        <div className="dropdown alerts-panel" role="dialog" aria-label="Clinical alerts">
          <div className="row between center">
            <div>
              <b>Clinical alerts</b>
              <div className="small">Shown on request to avoid alert fatigue</div>
            </div>
            {alerts.length > 0 && <button className="btn small outline" onClick={() => alerts.forEach((a) => dismiss(a.id))}><CheckCheck size={13} /> Clear all</button>}
          </div>
          {alerts.length === 0 && <div className="state empty mt"><CheckCheck size={18} /> No active alerts</div>}
          <div className="col mt" style={{ gap: 8, maxHeight: 420, overflow: 'auto' }}>
            {alerts.map((a) => (
              <div key={a.id} className={'alert-item ' + (a.level || 'red')}>
                <div className="alert-item-icon"><AlertTriangle size={15} /></div>
                <div className="grow">
                  <b>{a.title}</b>
                  {a.text && <div className="alert-item-text">{a.text}</div>}
                  {a.page && canOpen(a.page) && (
                    <button className="link-btn" onClick={() => { onOpen(a.page); setOpen(false) }}>Open <ChevronRight size={13} /></button>
                  )}
                </div>
                <button className="icon-plain" title="Dismiss" onClick={() => dismiss(a.id)}><X size={14} /></button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
