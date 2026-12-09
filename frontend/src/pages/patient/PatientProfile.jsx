// =========================================================
// PatientProfile.jsx   (v2.6)
// "My details": the patient (or parent) keeps their own contact and
// payment details up to date. Doctors cannot change these details;
// reception and the patient can. Saved with PATCH /api/me/patients/:id/profile
// (the backend accepts only the fields listed there).
// =========================================================
import { useState } from 'react'
import { Save } from 'lucide-react'
import { useToast } from '../../components/feedback.jsx'
import { Field, Select, PayerSelect } from '../../components/fields.jsx'
import { api } from '../../services/api.js'

const TEXT = {
  en: {
    title: 'My details', sub: 'Keep your phone number and details up to date so the clinic can reach you.', fileNo: 'File number',
    phone: 'Phone', sex: 'Sex', male: 'Male', female: 'Female', dob: 'Date of birth', residence: 'Residence', work: 'Work', payer: 'Payer', language: 'Language',
    guardian: 'Parent / guardian', guardianName: 'Guardian name', relation: 'Relation', guardianPhone: 'Guardian phone', school: 'School grade',
    save: 'Save', saving: 'Saving…', saved: 'Your details were saved', select: 'Select…', fixed: 'To correct your date of birth or sex, ask reception.',
    payers: { 'Self-pay': 'Self-pay', Insurance: 'Insurance', Charity: 'Charity', placeholder: 'Select payer', typePlaceholder: 'Insurance type' },
  },
  ar: {
    title: 'بياناتي', sub: 'حدّث رقم هاتفك وبياناتك حتى تتمكن العيادة من التواصل معك.', fileNo: 'رقم الملف',
    phone: 'الهاتف', sex: 'النوع', male: 'ذكر', female: 'أنثى', dob: 'تاريخ الميلاد', residence: 'محل الإقامة', work: 'العمل', payer: 'طريقة الدفع', language: 'اللغة',
    guardian: 'ولي الأمر', guardianName: 'اسم ولي الأمر', relation: 'صلة القرابة', guardianPhone: 'هاتف ولي الأمر', school: 'الصف الدراسي',
    save: 'حفظ', saving: 'جارٍ الحفظ…', saved: 'تم حفظ بياناتك', select: 'اختر…', fixed: 'لتصحيح تاريخ الميلاد أو النوع، اسأل الاستقبال.',
    payers: {
      'Self-pay': 'دفع شخصي', Insurance: 'تأمين', Charity: 'خيري', placeholder: 'اختر طريقة الدفع', typePlaceholder: 'نوع التأمين',
      'Private insurance': 'تأمين خاص', 'Company contract': 'تعاقد شركة', 'Universal Health Insurance': 'التأمين الصحي الشامل', Syndicate: 'نقابة',
    },
  },
}

// Date of birth and sex are changed by reception only (doses depend on them)
const KEYS = ['phone', 'residence', 'occupation', 'payer', 'language', 'guardianName', 'guardianRelation', 'guardianPhone', 'schoolGrade']

export default function PatientProfile({ lang, current, reload }) {
  const t = TEXT[lang]
  const toast = useToast()
  const patient = current.patient
  const [form, setForm] = useState(() => Object.fromEntries(KEYS.map((k) => [k, patient[k] ?? ''])))
  const [saving, setSaving] = useState(false)
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const input = (key, props = {}) => <input className="field" value={form[key] ?? ''} onChange={(e) => set(key)(e.target.value)} {...props} />

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    const body = {}
    for (const key of KEYS) body[key] = form[key] === '' ? null : form[key]
    if (!patient.isChild) for (const key of ['guardianName', 'guardianRelation', 'guardianPhone', 'schoolGrade']) delete body[key]
    try {
      await api.patch(`/me/patients/${patient.id}/profile`, body)
      toast.success(t.saved)
      reload()
    } catch (err) {
      toast.error(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="card col" style={{ maxWidth: 760, gap: 14 }} onSubmit={save}>
      <div>
        <h1>{t.title}</h1>
        <p className="muted" style={{ marginTop: 4 }}>{t.sub}</p>
      </div>
      <div className="row center wrap" style={{ gap: 10 }}>
        <b style={{ fontSize: 18 }}>{patient.fullName}</b>
        <span className="tag soft-blue">{t.fileNo}: {patient.fileNo}</span>
      </div>
      <div className="form-grid">
        <Field label={t.phone}>{input('phone', { dir: 'ltr', placeholder: '+20 10 1234 5678' })}</Field>
        <Field label={t.sex}><div className="field readonly">{patient.sex === 'Female' ? t.female : patient.sex === 'Male' ? t.male : '—'}</div></Field>
        <Field label={t.dob}><div className="field readonly" dir="ltr">{patient.dateOfBirth || '—'}</div></Field>
        <Field label={t.residence}>{input('residence')}</Field>
        <Field label={t.work}>{input('occupation')}</Field>
        <Field label={t.language}><Select options={['Arabic', 'English']} value={form.language} onChange={set('language')} placeholder={t.select} /></Field>
        <div className="form-field wide"><Field label={t.payer}><PayerSelect value={form.payer} onChange={set('payer')} labels={t.payers} /></Field></div>
      </div>
      <p className="small">{t.fixed}</p>
      {patient.isChild && (
        <div className="card amber">
          <h3>{t.guardian}</h3>
          <div className="form-grid mt">
            <Field label={t.guardianName}>{input('guardianName', { required: true })}</Field>
            <Field label={t.relation}>{input('guardianRelation')}</Field>
            <Field label={t.guardianPhone}>{input('guardianPhone', { required: true, dir: 'ltr' })}</Field>
            <Field label={t.school}>{input('schoolGrade')}</Field>
          </div>
        </div>
      )}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" disabled={saving}><Save size={14} /> {saving ? t.saving : t.save}</button>
      </div>
    </form>
  )
}
