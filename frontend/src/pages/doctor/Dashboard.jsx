// =========================================================
// Dashboard.jsx  (wireframe D1)
// Doctor home: patients today, the next patient with the pre-visit
// brief, the month calendar and follow-up alerts. All numbers come
// from GET /api/dashboard/doctor.
// =========================================================
import { useState } from 'react'
import SourcesCard from '../../components/SourcesCard.jsx'
import { AlertTriangle, Sparkles, RefreshCw, Newspaper, ChevronRight } from 'lucide-react'
import { Card, Tag, Avatar } from '../../components/ui.jsx'
import { DonutChart } from '../../components/Charts.jsx'
import { Loading, ErrorBox, Empty, useToast } from '../../components/feedback.jsx'
import { AllergyTags, formatTime } from '../../components/clinical.jsx'
import { useClinic } from '../../context/ClinicContext.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

export default function Dashboard({ onNavigate }) {
  const { data, loading, error, reload } = useLoad(() => api.get('/dashboard/doctor'), [])

  if (loading && !data) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const { counts, followups } = data
  const totalFollowups = followups.red + followups.amber + followups.green
  return (
    <div className="dash">
      {/* Main column */}
      <div className="col" style={{ gap: 18 }}>
        <h1>{data.doctorName}</h1>

        <Card>
          <h2>Patients today</h2>
          <div className="grid-3 mt">
            <div className="stat"><span className="small">Booked</span><b>{counts.booked}</b></div>
            <div className={'stat' + (counts.urgent ? ' urgent' : '')}><span className="small">Urgent</span><b>{counts.urgent}</b></div>
            <div className="stat"><span className="small">Seen</span><b>{counts.seen}</b></div>
          </div>
        </Card>

        <NextPatient next={data.nextPatient} onNavigate={onNavigate} onRefreshed={reload} />
      </div>

      {/* Side column */}
      <div className="dash-side">
        <MiniCalendar today={data.today} calendar={data.calendar} onOpenDay={() => onNavigate('schedule')} />
        <Card>
          <div className="row between center">
            <h2 className="row center" style={{ gap: 8 }}><AlertTriangle size={17} color="#dc2626" /> Follow-up</h2>
            {followups.red > 0 && <Tag color="red">{followups.red} act now</Tag>}
          </div>
          <div className="followup-ring mt">
            {totalFollowups > 0 ? (
              <DonutChart
                centerText={totalFollowups}
                parts={[
                  { value: followups.red, color: '#dc2626' },
                  { value: followups.amber, color: '#f59e0b' },
                  { value: followups.green, color: '#22c55e' },
                ]}
              />
            ) : <div className="small">No active programs</div>}
            <div className="col" style={{ gap: 6 }}>
              <span className="legend-row"><span className="dot" style={{ background: '#dc2626' }} /> {followups.red} red, act now</span>
              <span className="legend-row"><span className="dot" style={{ background: '#f59e0b' }} /> {followups.amber} amber</span>
              <span className="legend-row"><span className="dot" style={{ background: '#22c55e' }} /> {followups.green} green</span>
              <button className="btn small outline" onClick={() => onNavigate('followup')}>Open follow-up</button>
            </div>
          </div>
        </Card>
        <button className="card news-teaser" style={{ textAlign: 'start', cursor: 'pointer' }} onClick={() => onNavigate('news')}>
          <div className="row center" style={{ gap: 10 }}>
            <div className="soft-icon"><Newspaper size={17} /></div>
            <div className="grow"><b>ENT news &amp; conferences</b><div className="small">Live PubMed research, conferences and guidelines for your topics</div></div>
          </div>
        </button>
        <SourcesCard />
      </div>
    </div>
  )
}

// The one next patient, with the pre-visit brief underneath
function NextPatient({ next, onNavigate, onRefreshed }) {
  const clinic = useClinic()
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  if (!next) {
    return <Card><h2>Next patient</h2><Empty text="No more patients waiting today." action={<button className="btn small" onClick={() => onNavigate('schedule')}>Open schedule</button>} /></Card>
  }
  const { appointment, patient, allergies, brief } = next

  async function start() {
    setBusy(true)
    try {
      const visit = await api.post('/visits', { patientId: patient.id, appointmentId: appointment.id })
      clinic.selectVisit(patient.id, visit.id, appointment.id)
      onNavigate('consultation')
    } catch (error) {
      toast.error(error)
      setBusy(false)
    }
  }

  async function refreshBrief() {
    setBusy(true)
    try {
      await api.post('/summaries', { kind: 'brief', patientId: patient.id })
      toast.success('Brief updated')
      onRefreshed()
    } catch (error) {
      toast.error(error)
    } finally {
      setBusy(false)
    }
  }

  // The brief is four lines: "Complaint: ...", "Last visit: ...", ...
  const tiles = ['Complaint', 'Last visit', 'Medicines', 'Watch'].map((title) => {
    const line = brief.content.split('\n').find((l) => l.replace(/^[-*\s]+/, '').toLowerCase().startsWith(title.toLowerCase()))
    return [title, line ? line.replace(/^[-*\s]+/, '').slice(title.length + 1).trim() : 'Not recorded']
  })
  const isAi = brief.source && brief.source.startsWith('AI')

  return (
    <Card>
      <div className="row between center">
        <h2>Next patient</h2>
        <Tag color="blue">{formatTime(appointment.startsAt)}{appointment.room ? `, ${appointment.room}` : ''}</Tag>
      </div>

      <div className="row center mt" style={{ gap: 16, flexWrap: 'wrap' }}>
        <Avatar name={patient.fullName} />
        <div className="grow">
          <div style={{ fontSize: 20, fontWeight: 600 }}>{patient.fullName}</div>
          <div className="muted">{patient.sex || 'Sex not recorded'}, {patient.age ?? '?'} y. {appointment.visitType}{appointment.reason ? `: ${appointment.reason}` : ''}</div>
        </div>
        <AllergyTags allergies={allergies} />
        <button className="btn" disabled={busy} onClick={start}>Start consultation</button>
      </div>

      <div className="row between center" style={{ marginTop: 18 }}>
        <h3>Pre-visit brief</h3>
        <div className="row center" style={{ gap: 8 }}>
          <Tag color="ai"><Sparkles size={11} /> {isAi ? 'AI summary' : 'Template summary'}{brief.status === 'Draft' ? ', draft' : ''}</Tag>
          <button className="btn small outline" disabled={busy} onClick={refreshBrief}><RefreshCw size={12} /> Refresh brief</button>
        </div>
      </div>
      <div className="grid-4 mt">
        {tiles.map(([title, text]) => (
          <div key={title} className="card inner">
            <div className="small">{title}</div>
            <div style={{ marginTop: 4, fontSize: 13 }}>{text}</div>
          </div>
        ))}
      </div>
    </Card>
  )
}

// A month view of the current month, Monday first
// v2.7: modern month card. Heat-tinted days (more appointments = deeper
// blue), today highlighted, weekend (Fri/Sat) shaded, past days faded,
// and a short summary of today / the rest of the month.
function MiniCalendar({ today, calendar, onOpenDay }) {
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const [year, month, todayNumber] = today.split('-').map(Number)
  const first = new Date(year, month - 1, 1)
  const daysInMonth = new Date(year, month, 0).getDate()
  const emptyCells = (first.getDay() + 6) % 7   // Monday = 0
  const monthName = first.toLocaleDateString('en-GB', { month: 'long' })
  const weekday = new Date(year, month - 1, todayNumber).toLocaleDateString('en-GB', { weekday: 'long' })

  const cells = []
  for (let i = 0; i < emptyCells; i++) cells.push(null)
  for (let day = 1; day <= daysInMonth; day++) cells.push(day)
  while (cells.length % 7) cells.push(null)
  const key = (day) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const counts = Object.values(calendar || {})
  const max = Math.max(1, ...counts)
  const todayCount = calendar[key(todayNumber)] || 0
  let upcoming = 0
  for (let d = todayNumber + 1; d <= daysInMonth; d++) upcoming += calendar[key(d)] || 0
  const level = (n) => (n ? Math.min(4, Math.ceil((n / max) * 4)) : 0)

  return (
    <div className="card cal-card">
      <div className="cal-head">
        <div>
          <div className="cal-month">{monthName} <span>{year}</span></div>
          <div className="cal-today">{weekday}, {todayNumber} {monthName}</div>
        </div>
        <button className="cal-open" onClick={onOpenDay}>Open schedule <ChevronRight size={14} /></button>
      </div>
      <div className="cal-stats">
        <div><b>{todayCount}</b><span>today</span></div>
        <div><b>{upcoming}</b><span>rest of month</span></div>
        <div><b>{counts.reduce((a, b) => a + b, 0)}</b><span>this month</span></div>
      </div>
      <div className="cal-grid">
        {dayNames.map((d, i) => <div key={d} className={'cal-dow' + (i === 4 || i === 5 ? ' wknd' : '')}>{d.slice(0, 2)}</div>)}
        {cells.map((day, index) => {
          if (!day) return <div key={index} className="cal-cell empty" />
          const count = calendar[key(day)] || 0
          const col = index % 7
          const cls = ['cal-cell', `lv${level(count)}`]
          if (day === todayNumber) cls.push('today')
          if (day < todayNumber) cls.push('past')
          if (col === 4 || col === 5) cls.push('wknd')
          return (
            <button key={index} className={cls.join(' ')} onClick={onOpenDay} title={count ? `${count} appointment${count > 1 ? 's' : ''}` : 'No appointments'}>
              <span className="cal-num">{day}</span>
              {count > 0 && <span className="cal-count">{count}</span>}
            </button>
          )
        })}
      </div>
      <div className="cal-legend">
        <span>Fewer</span>{[1, 2, 3, 4].map((l) => <i key={l} className={`lv${l}`} />)}<span>More appointments</span>
      </div>
    </div>
  )
}
