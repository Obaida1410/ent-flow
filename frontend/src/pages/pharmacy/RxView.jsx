// =========================================================
// RxView.jsx   (v2.6)
// What a pharmacy sees for one prescription, and the Dispense form.
// Used by:
//   - PharmacyVerify: the public page the QR code opens (/rx/<token>),
//     no sign-in; pharmacy and pharmacist name are typed in.
//   - PharmacyDesk: the partner pharmacist's screen (signed in; the
//     pharmacy name comes from the account).
// =========================================================
import { useState } from 'react'
import { CheckCircle2, AlertTriangle, Pill, Download } from 'lucide-react'

export default function RxView({ rx, onDispense, signedIn = false, onFhir }) {
  const [pharmacy, setPharmacy] = useState('')
  const [pharmacist, setPharmacist] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function dispense(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try { await onDispense(signedIn ? {} : { pharmacy, pharmacist }) } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  const blocked = rx.dispensed || rx.expired || rx.status !== 'Active'
  return (
    <div className="card col" style={{ gap: 12 }}>
      <div className="row between center wrap">
        <div>
          <div className="logo" style={{ margin: 0, fontSize: 20 }}>ENT<span>Flow</span></div>
          <div className="small">{rx.clinic} · prescription {rx.id}</div>
        </div>
        <div className="small" style={{ textAlign: 'right' }}>Issued {new Date(rx.issuedAt).toLocaleDateString('en-GB')}<br />{rx.doctor}{rx.doctorTitle ? `, ${rx.doctorTitle}` : ''}</div>
      </div>

      {rx.dispensed && <div className="state ok"><CheckCircle2 size={16} /> Dispensed by {rx.dispensed.pharmacy} ({rx.dispensed.by}) on {new Date(rx.dispensed.at).toLocaleString('en-GB')}</div>}
      {!rx.dispensed && rx.expired && <div className="state error"><AlertTriangle size={16} /> Older than {rx.validDays} days: do not dispense. The patient should see the doctor.</div>}
      {!rx.dispensed && rx.status !== 'Active' && <div className="state error"><AlertTriangle size={16} /> This prescription is {rx.status.toLowerCase()}.</div>}

      <div>
        <b style={{ fontSize: 17 }}>{rx.patient}</b>
        <div className="small">{[rx.sex, rx.age !== null && rx.age !== undefined ? `${rx.age} y` : null, rx.weightKg ? `${rx.weightKg} kg` : null, rx.fileNo].filter(Boolean).join(' · ')}</div>
        {rx.allergies.length > 0 && <div className="row wrap mt" style={{ gap: 6 }}>{rx.allergies.map((a) => <span key={a} className="tag red"><AlertTriangle size={12} /> Allergy: {a}</span>)}</div>}
      </div>

      <div className="col" style={{ gap: 8 }}>
        {rx.items.map((item, i) => (
          <div key={i} className="list-item" style={{ alignItems: 'flex-start' }}>
            <Pill size={18} color="#2f74d6" />
            <div className="grow">
              <b>{item.drug}</b>
              <div className="small">{[item.dose, item.route, item.frequency, item.duration && `for ${item.duration}`].filter(Boolean).join(' · ')}</div>
              {item.instructions && <div className="small">{item.instructions}</div>}
            </div>
          </div>
        ))}
      </div>
      {rx.advice.length > 0 && <div className="small"><b>Advice:</b> {rx.advice.join(' · ')}</div>}

      {onFhir && <button className="btn outline small" style={{ alignSelf: 'flex-start' }} onClick={onFhir}><Download size={13} /> Download for pharmacy system (FHIR R4)</button>}

      {!blocked && (
        <form className="card sky col" style={{ gap: 10 }} onSubmit={dispense}>
          <b>Dispense</b>
          {!signedIn && (
            <div className="form-grid">
              <label className="form-field"><span className="label">Pharmacy name</span><input className="field" required minLength={3} value={pharmacy} onChange={(e) => setPharmacy(e.target.value)} /></label>
              <label className="form-field"><span className="label">Pharmacist name</span><input className="field" required minLength={3} value={pharmacist} onChange={(e) => setPharmacist(e.target.value)} /></label>
            </div>
          )}
          <p className="small">Check the patient's identity and the allergies above before dispensing. This can be done once and is recorded.</p>
          {error && <div className="state error">{error}</div>}
          <button className="btn" disabled={busy}><CheckCircle2 size={14} /> {busy ? 'Saving…' : 'Mark as dispensed'}</button>
        </form>
      )}
    </div>
  )
}
