// =========================================================
// PharmacyProfile.jsx  (v2.7)
// The partner pharmacy's own profile, like the doctor's account:
// pharmacy name, pharmacist, phone, address, opening hours, delivery and
// fee, licence number. Doctors and patients see it when they choose a
// pharmacy. Sign-in details (username) and "Change password" are here too.
// =========================================================
import { useEffect, useState } from 'react'
import { Store, Save, KeyRound, Truck, MapPin, Phone, Clock } from 'lucide-react'
import { Card } from '../../components/ui.jsx'
import { Loading, ErrorBox, useToast } from '../../components/feedback.jsx'
import { Field } from '../../components/fields.jsx'
import ChangePassword from '../../components/ChangePassword.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

export default function PharmacyProfile() {
  const toast = useToast()
  const profile = useLoad(() => api.get('/pharmacy/profile'), [], { live: false })
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [changing, setChanging] = useState(false)
  useEffect(() => { if (profile.data) setForm(profile.data) }, [profile.data])

  if (profile.loading && !form) return <Loading />
  if (profile.error) return <ErrorBox error={profile.error} onRetry={profile.reload} />
  if (!form) return null
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    try { const p = await api.put('/pharmacy/profile', form); setForm(p); toast.success('Pharmacy profile saved') } catch (err) { toast.error(err) } finally { setSaving(false) }
  }

  return (
    <div className="col" style={{ gap: 16, maxWidth: 980 }}>
      <div className="pharm-hero">
        <div className="pharm-hero-icon"><Store size={30} /></div>
        <div className="grow">
          <h1 style={{ margin: 0 }}>{form.name}</h1>
          <div className="muted">{form.pharmacist} · Partner pharmacy of ENT Flow clinic</div>
          <div className="row wrap mt" style={{ gap: 14, fontSize: 13 }}>
            {form.phone && <span className="row center" style={{ gap: 5 }}><Phone size={13} /> {form.phone}</span>}
            {(form.address || form.area) && <span className="row center" style={{ gap: 5 }}><MapPin size={13} /> {[form.address, form.area].filter(Boolean).join(', ')}</span>}
            {form.hours && <span className="row center" style={{ gap: 5 }}><Clock size={13} /> {form.hours}</span>}
            <span className="row center" style={{ gap: 5 }}><Truck size={13} /> {form.delivery ? `Delivery${form.deliveryFee !== null && form.deliveryFee !== '' ? ` · ${form.deliveryFee} EGP` : ''}` : 'Pickup only'}</span>
          </div>
        </div>
      </div>

      <div className="row" style={{ gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <form className="card col grow" style={{ gap: 12, minWidth: 420 }} onSubmit={save}>
          <h3>Pharmacy details</h3>
          <div className="form-grid">
            <Field label="Pharmacy name"><input className="field" required value={form.name} onChange={set('name')} /></Field>
            <Field label="Pharmacist in charge"><input className="field" required value={form.pharmacist} onChange={set('pharmacist')} /></Field>
            <Field label="Phone"><input className="field" value={form.phone} onChange={set('phone')} placeholder="+20 2 3333 4444" /></Field>
            <Field label="Licence number"><input className="field" value={form.licenseNo} onChange={set('licenseNo')} placeholder="Ministry of Health licence" /></Field>
            <Field label="Address"><input className="field" value={form.address} onChange={set('address')} placeholder="Street and building" /></Field>
            <Field label="Area / city"><input className="field" value={form.area} onChange={set('area')} placeholder="e.g. Dokki, Giza" /></Field>
            <Field label="Opening hours"><input className="field" value={form.hours} onChange={set('hours')} placeholder="e.g. Daily 9 am – 2 am" /></Field>
          </div>
          <label className="row center" style={{ gap: 8 }}><input type="checkbox" checked={form.delivery} onChange={set('delivery')} /> We deliver to the patient's home</label>
          {form.delivery && <Field label="Delivery fee (EGP)"><input className="field" type="number" min="0" style={{ maxWidth: 160 }} value={form.deliveryFee ?? ''} onChange={set('deliveryFee')} /></Field>}
          <Field label="About (shown to patients)"><textarea className="field" rows={2} value={form.about} onChange={set('about')} placeholder="e.g. 24-hour pharmacy next to the clinic" /></Field>
          <button className="btn" style={{ alignSelf: 'flex-start' }} disabled={saving}><Save size={14} /> {saving ? 'Saving…' : 'Save profile'}</button>
        </form>

        <Card style={{ width: 320 }}>
          <h3>Sign-in</h3>
          <div className="col mt" style={{ gap: 8, fontSize: 13 }}>
            <div><span className="small">Username</span><div><b>{form.username}</b></div></div>
            <div><span className="small">Role</span><div><b>Partner pharmacist</b></div></div>
            <p className="small">The pharmacy signs in on the same page as the doctor: choose <b>Pharmacy</b> and enter this username and the password.</p>
            <button className="btn outline" onClick={() => setChanging(true)}><KeyRound size={14} /> Change password</button>
          </div>
        </Card>
      </div>
      {changing && <ChangePassword onClose={() => setChanging(false)} />}
    </div>
  )
}
