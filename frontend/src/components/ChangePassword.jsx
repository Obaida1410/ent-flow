// Change-password dialog. Also shown automatically after an
// administrator reset (the account must choose a new password).
import { useState } from 'react'
import { authApi } from '../services/api.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Modal } from './feedback.jsx'

export default function ChangePassword({ onClose, required = false }) {
  const { reload } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)

  async function save(e) {
    e.preventDefault()
    setError('')
    if (next !== repeat) return setError('The two new passwords are different')
    setSaving(true)
    try {
      await authApi.changePassword(current, next)
      setDone(true)
      await reload()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={required ? 'Choose a new password' : 'Change password'} onClose={required && !done ? () => {} : onClose} width={420}>
      {done ? (
        <div className="col">
          <p>Your password was changed. Other devices were signed out.</p>
          <button className="btn" onClick={onClose}>Continue</button>
        </div>
      ) : (
        <form className="col" onSubmit={save}>
          {required && <p className="muted">Your password was reset by the administrator. Please choose your own password.</p>}
          <div><label className="label">Current password</label><input className="field" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required /></div>
          <div><label className="label">New password</label><input className="field" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} /></div>
          <div><label className="label">Repeat new password</label><input className="field" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} required /></div>
          <p className="small">At least 8 characters, with letters and numbers.</p>
          {error && <div className="state error">{error}</div>}
          <button className="btn" disabled={saving}>{saving ? 'Saving…' : 'Save new password'}</button>
        </form>
      )}
    </Modal>
  )
}
