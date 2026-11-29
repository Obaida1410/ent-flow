// =========================================================
// clinical.jsx
// Pieces shared by the doctor and nurse pages:
//   <NeedPatient>   asks the user to pick a patient first
//   <PatientCard>   identity card (child cards show the guardian)
//   <AllergyTags>   allergies, always in red
//   <SummaryText>   shows a summary written with ## headings and - bullets
//   formatDate / formatDateTime / formatTime
// =========================================================
import { AlertTriangle, UserRound } from 'lucide-react'
import { Card, Tag, Avatar } from './ui.jsx'
import PatientPicker from './PatientPicker.jsx'
import { useClinic } from '../context/ClinicContext.jsx'

export const formatDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
export const formatTime = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '')
export const formatDateTime = (iso) => (iso ? `${formatDate(iso)}, ${formatTime(iso)}` : '—')

export function NeedPatient({ title = 'Choose a patient', text = 'Search for the patient to open their record.' }) {
  const clinic = useClinic()
  return (
    <Card style={{ maxWidth: 620 }}>
      <div className="row center"><UserRound size={22} color="#2f74d6" /><h2>{title}</h2></div>
      <p className="muted mt">{text}</p>
      <div className="mt"><PatientPicker autoFocus onPick={(p) => clinic.selectPatient(p.id)} /></div>
    </Card>
  )
}

export function AllergyTags({ allergies }) {
  if (!allergies || allergies.length === 0) return <Tag color="green">No known allergies</Tag>
  return (
    <>
      {allergies.map((a) => (
        <Tag key={a.id} color="red"><AlertTriangle size={12} /> Allergy: {a.substance.toLowerCase()}</Tag>
      ))}
    </>
  )
}

export function PatientCard({ patient, tone = 'green' }) {
  if (!patient) return null
  const rows = [
    ['File no.', patient.fileNo],
    ['Sex', patient.sex || '—'],
    ['Date of birth', patient.dateOfBirth ? `${formatDate(patient.dateOfBirth)} (${patient.age} y)` : '—'],
    ['Phone', patient.phone || '—'],
    ['Payer', patient.payer || '—'],
    ['Language', patient.language || '—'],
    ['Weight', patient.weightKg ? `${patient.weightKg} kg` : '—'],
  ]
  const guardian = patient.isChild ? [
    ['Guardian', `${patient.guardianName || '—'}${patient.guardianRelation ? ` (${patient.guardianRelation})` : ''}`],
    ['Guardian phone', patient.guardianPhone || '—'],
    ['Guardian work', patient.guardianOccupation || '—'],
    ['School', patient.schoolGrade || '—'],
  ] : []
  return (
    <Card tone={tone}>
      <div className="row center">
        <Avatar name={patient.fullName} />
        <div>
          <div style={{ fontSize: 19, fontWeight: 600 }}>{patient.fullName}</div>
          <div className="small">ID {patient.id}{patient.isChild ? ' · Child' : ''}</div>
        </div>
      </div>
      <div className="col mt" style={{ gap: 5 }}>
        {[...rows, ...guardian].map(([label, value]) => (
          <div key={label} className="row between" style={{ fontSize: 12.5 }}>
            <span className="small">{label}</span>
            <span style={{ textAlign: 'end' }}>{value}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

// Renders "## Heading" and "- bullet" lines without a markdown library
export function SummaryText({ text }) {
  const blocks = []
  let list = null
  ;(text || '').split('\n').forEach((raw, i) => {
    const line = raw.trim()
    if (!line) { list = null; return }
    if (/^#{1,4}\s/.test(line)) { list = null; blocks.push(<h4 key={i}>{line.replace(/^#+\s*/, '')}</h4>); return }
    if (/^[-*•]\s/.test(line)) {
      if (!list) { list = []; blocks.push(<ul key={i}>{list}</ul>) }
      list.push(<li key={i}>{line.replace(/^[-*•]\s*/, '').replace(/\*\*/g, '')}</li>)
      return
    }
    list = null
    blocks.push(<p key={i}>{line.replace(/\*\*/g, '')}</p>)
  })
  return <div className="summary-text">{blocks}</div>
}
