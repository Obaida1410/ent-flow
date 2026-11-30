// =========================================================
// feedback.jsx
// Small pieces every page uses to show what is happening:
//   <Loading />, <Empty />, <ErrorBox />, <Modal>, and the toast
//   messages (useToast) for "Saved" / error feedback.
// =========================================================
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { CheckCircle2, AlertTriangle, X, Loader2, Inbox } from 'lucide-react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function getFocusableElements(container) {
  if (!container) return []
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  )
}

export function Loading({ text = 'Loading…' }) {
  return <div className="state"><Loader2 size={18} className="spin" /> {text}</div>
}

export function Empty({ text = 'Nothing here yet', action = null }) {
  return (
    <div className="state empty">
      <Inbox size={20} />
      <span>{text}</span>
      {action}
    </div>
  )
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null
  return (
    <div className="state error" role="alert">
      <AlertTriangle size={18} />
      <span className="grow">{error.message || String(error)}</span>
      {onRetry && <button className="btn small outline" onClick={onRetry}>Try again</button>}
    </div>
  )
}

// A dialog over the page. Closes with the X, the Escape key or a click outside.
export function Modal({ title, onClose, children, width = 560, footer = null }) {
  const dialogRef = useRef(null)
  const openerRef = useRef(null)

  useEffect(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null

    const dialog = dialogRef.current
    const focusables = getFocusableElements(dialog)
    if (focusables.length > 0) {
      focusables[0].focus()
    } else if (dialog && typeof dialog.focus === 'function') {
      if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1')
      dialog.focus()
    }

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }

      if (e.key === 'Tab') {
        const items = getFocusableElements(dialogRef.current)
        if (items.length === 0) {
          e.preventDefault()
          dialogRef.current?.focus()
          return
        }

        const first = items[0]
        const last = items[items.length - 1]
        const active = document.activeElement

        if (e.shiftKey) {
          if (active === first || !dialogRef.current?.contains(active)) {
            e.preventDefault()
            last.focus()
          }
        } else if (active === last || !dialogRef.current?.contains(active)) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const opener = openerRef.current
      if (opener && opener.isConnected && typeof opener.focus === 'function') {
        setTimeout(() => opener.focus(), 0)
      }
    }
  }, [onClose])

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        className="modal"
        style={{ width }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="row between center">
          <h2>{title}</h2>
          <button type="button" className="icon-plain" title="Close" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>{footer}</div>}
      </div>
    </div>
  )
}

// ---------- Toasts ----------
const ToastContext = createContext(null)

export function useToast() {
  return useContext(ToastContext)
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  function show(text, kind = 'success') {
    const id = Math.random().toString(36).slice(2)
    setToasts((list) => [...list, { id, text, kind }])
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), kind === 'error' ? 6000 : 3000)
  }

  const value = {
    success: (text) => show(text, 'success'),
    error: (err) => show(err && err.message ? err.message : String(err), 'error'),
  }

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="mini-toasts">
        {toasts.map((t) => (
          <div key={t.id} className={'mini-toast ' + t.kind}>
            {t.kind === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
