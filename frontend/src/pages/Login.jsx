// =========================================================
// Login.jsx  (wireframe L0)
// Real sign-in against the backend, and new patient registration.
//
// The role cards are only a visual hint (they change the first field's
// placeholder and show "Create new profile" for patients). The account
// itself decides the role: the backend sends it back after sign-in.
// =========================================================
import { useState } from 'react'
import { Stethoscope, HeartPulse, ClipboardList, User, Lock, Plus, ArrowLeft, Check, Ear, ShieldCheck, Store } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { authApi } from '../services/api.js'
import { Combo, Field, Select, PasswordInput } from '../components/fields.jsx'
import { HistoryForm, emptyHistory, historyAnswers } from './patient/Intake.jsx'

const ROLES = [
  { id: 'doctor', label: 'Doctor', icon: Stethoscope, color: 'sky' },
  { id: 'receptionist', label: 'Receptionist', icon: ClipboardList, color: 'amber' },
  { id: 'nurse', label: 'Assistant', icon: HeartPulse, color: 'sky' },
  { id: 'patient', label: 'Patient', icon: User, color: 'green' },
  { id: 'admin', label: 'Administrator', icon: ShieldCheck, color: 'inner' },
  { id: 'pharmacist', label: 'Pharmacy', icon: Store, color: 'green' },
]
// Example username shown in the box for each role
const USERNAME_HINT = { doctor: 'dr.mohammed', receptionist: 'hana.samir', nurse: 'nurse.amira', admin: 'admin', pharmacist: 'pharmacy.nile' }

export default function Login({ navButtons }) {
  const { login, notice } = useAuth()
  const [role, setRole] = useState('doctor')
  const [showCreateProfile, setShowCreateProfile] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const isPatient = role === 'patient'

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(username.trim(), password)
    } catch (err) {
      // The backend already words these safely (no hint whether the account exists)
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-hero">
        <div className="logo"><Ear size={26} /> ENT<span>Flow</span></div>
        <div style={{ fontSize: 30, fontWeight: 500, letterSpacing: -1, marginTop: 60 }}>
          One record for the ear, nose and throat clinic.
        </div>
        <p style={{ color: '#d6e4fb', marginTop: 14 }}>
          Queue, consultation, prescriptions and follow-up in one place. AI suggests, the doctor decides.
        </p>
        <img src="/icons/head.png" alt="" style={{ position: 'absolute', width: 170, right: -20, bottom: 150 }} />
        <img src="/icons/ear.png" alt="" style={{ position: 'absolute', width: 140, left: 20, bottom: 40 }} />
        <img src="/icons/mouth.png" alt="" style={{ position: 'absolute', width: 120, right: 40, bottom: 10 }} />
      </div>

      <div className="card grow" style={{ padding: '40px 50px', maxWidth: 680 }}>
        <div style={{ marginBottom: 18 }}>{navButtons}</div>
        <h1>Welcome</h1>
        <p className="muted" style={{ margin: '6px 0 22px' }}>Sign in with your account. Your role comes from your account.</p>

        <div className="grid-4" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          {ROLES.map((r) => {
            const Icon = r.icon
            const selected = r.id === role
            return (
              <button
                key={r.id}
                type="button"
                className={'role-card card ' + r.color + (selected ? ' selected' : '')}
                onClick={() => { setRole(r.id); setShowCreateProfile(false) }}
              >
                <div className="row between">
                  <Icon size={20} color="#2f74d6" />
                  {selected && <Check size={16} />}
                </div>
                <b>{r.label}</b>
              </button>
            )
          })}
        </div>

        <form className="col" style={{ marginTop: 24 }} onSubmit={submit}>
          {notice && <div className="state error">{notice}</div>}
          <div>
            <label className="label">{isPatient ? 'Phone number' : 'Username or email'}</label>
            <input
              className="field"
              autoComplete="username"
              placeholder={isPatient ? '+201012345678' : USERNAME_HINT[role] || 'dr.mohammed'}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label">Password</label>
            <PasswordInput autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>

          {error && <div className="state error" role="alert">{error}</div>}

          <button className="btn full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="small">Forgot your password? Ask the clinic administrator to reset it.</p>

          {isPatient && (
            <div className="card amber row center">
              <User size={20} />
              <div className="grow">
                <b>New patient?</b>
                <div className="muted">Create a profile before your first visit.</div>
              </div>
              <button type="button" className="btn small" onClick={() => setShowCreateProfile(true)}>
                <Plus size={13} /> Create new profile
              </button>
            </div>
          )}

          <div className="card inner row center">
            <Lock size={16} />
            <span className="muted">Every view and change is written to the audit log.</span>
          </div>
        </form>
      </div>

      {showCreateProfile && <CreateProfile onBack={() => setShowCreateProfile(false)} onRegistered={login} />}
    </div>
  )
}

// Registration form for a new patient (or a parent registering a child)
function CreateProfile({ onBack, onRegistered }) {
  const [form, setForm] = useState({
    fullName: '', sex: '', dateOfBirth: '', phone: '', nationalId: '', password: '', consent: false,
    isChild: false, guardianName: '', guardianRelation: '', guardianPhone: '', guardianNationalId: '', guardianOccupation: '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // v2.7: sign-up has two steps: details, then medical history + consent
  const [step, setStep] = useState(1)
  const [history, setHistory] = useState(emptyHistory)
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const input = (key, props = {}) => <input className="field" value={form[key]} onChange={(e) => set(key)(e.target.value)} {...props} />

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (step === 1) { setStep(2); return }
    setBusy(true)
    try {
      const body = { ...form, history: historyAnswers(history) }
      for (const key of Object.keys(body)) if (body[key] === '') body[key] = null
      const result = await authApi.registerPatient(body)
      // The new account signs in straight away
      await onRegistered(result.username, form.password)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card col" style={{ width: step === 1 ? 420 : 640, maxWidth: '100%', padding: 28, flex: 'none', alignSelf: 'flex-start' }} onSubmit={submit}>
      <button type="button" className="nav-item" onClick={step === 1 ? onBack : () => setStep(1)} style={{ width: 'auto' }}>
        <ArrowLeft size={16} /> {step === 1 ? 'Back to sign in' : 'Back to details'}
      </button>
      <h2>Create new profile</h2>
      <p className="muted">Step {step} of 2: {step === 1 ? 'personal details' : 'medical history and consent'}. Takes about 3 minutes.</p>
      {step === 2 && (
        <>
          <p className="small">Filled once. Later, &ldquo;Before visit&rdquo; only asks for updates or new information. The doctor checks the answers with you.</p>
          <HistoryForm lang="en" value={history} onChange={setHistory} />
          <label className="row center small">
            <input type="checkbox" checked={form.consent} onChange={(e) => set('consent')(e.target.checked)} required />
            I agree to the clinic privacy notice and consent terms, and that the clinic may use these answers in the medical record.
          </label>
          {error && <div className="state error" role="alert">{error}</div>}
          <button className="btn full" disabled={busy}>{busy ? 'Creating…' : 'Create profile'}</button>
        </>
      )}
      {step === 1 && (<>

      <Field label={form.isChild ? "Child's full name" : 'Full name'}>{input('fullName', { required: true })}</Field>
      <div className="grid-2">
        <Field label="Sex"><Select options={['Male', 'Female']} placeholder="Select sex" value={form.sex} onChange={set('sex')} /></Field>
        <Field label="Date of birth">{input('dateOfBirth', { type: 'date', max: new Date().toISOString().slice(0, 10) })}</Field>
      </div>
      <Field label="Phone number">{input('phone', { required: true, placeholder: '+20 10 1234 5678' })}</Field>
      <Field label="National ID or passport number">{input('nationalId')}</Field>

      <label className="row center">
        <input type="checkbox" checked={form.isChild} onChange={(e) => set('isChild')(e.target.checked)} />
        This profile is for a child
      </label>

      {form.isChild && (
        <div className="card amber col" style={{ gap: 10 }}>
          <b>Parent / guardian</b>
          <span className="small">The account belongs to the guardian, who signs in with the guardian phone.</span>
          <Field label="Guardian full name">{input('guardianName', { required: true })}</Field>
          <Field label="Relation"><Combo field="guardianRelation" value={form.guardianRelation} onChange={set('guardianRelation')} /></Field>
          <Field label="Guardian phone number">{input('guardianPhone', { required: true })}</Field>
          <Field label="Guardian national ID">{input('guardianNationalId')}</Field>
          <Field label="Guardian work"><Combo field="occupation" value={form.guardianOccupation} onChange={set('guardianOccupation')} /></Field>
        </div>
      )}

      <Field label="Password" hint="At least 8 characters, with letters and numbers.">
        <PasswordInput value={form.password} onChange={(e) => set('password')(e.target.value)} required minLength={8} autoComplete="new-password" />
      </Field>

      {error && <div className="state error" role="alert">{error}</div>}
      <button className="btn full">Next: medical history</button>
      </>)}
    </form>
  )
}
