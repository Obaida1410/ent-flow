// =========================================================
// Schedule.jsx  (wireframe D2)
// Day and week views of the clinic week (Saturday to Friday). Each
// appointment shows the patient name and the time; clicking it opens
// the appointment to reschedule, change its status or cancel it.
// =========================================================
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Segmented, statusColor } from '../../components/ui.jsx'
import { Loading, ErrorBox } from '../../components/feedback.jsx'
import { formatTime } from '../../components/clinical.jsx'
import AppointmentForm from '../../components/AppointmentForm.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

const pad = (n) => String(n).padStart(2, '0')
const localKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// The Saturday that starts the clinic week containing "date"
function weekStart(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 1) % 7))
  return d
}

const STATUS_STYLE = {
  Completed: { background: '#e3f5ea', borderColor: '#c7ead4' },
  Cancelled: { opacity: 0.5, textDecoration: 'line-through' },
  'No-show': { opacity: 0.5 },
  'In visit': { background: 'var(--blue-tint)', borderColor: 'var(--blue)' },
  Waiting: { background: '#fff4e0', borderColor: '#fbe3b8' },
  'Checked in': { background: '#fff4e0', borderColor: '#fbe3b8' },
}

export default function Schedule({ user }) {
  const [view, setView] = useState('Week')
  const [start, setStart] = useState(() => weekStart(new Date()))
  const [editing, setEditing] = useState(null)   // appointment being edited, {} for a new one

  const end = new Date(start)
  end.setDate(end.getDate() + 7)
  const { data, loading, error, reload } = useLoad(
    () => api.get('/appointments', { from: start.toISOString(), to: end.toISOString() }),
    [start.getTime()],
  )

  const todayKey = localKey(new Date())
  const days = []
  for (let i = 0; i < 7; i++) {
    const d = new Date(start)
    d.setDate(d.getDate() + i)
    const key = localKey(d)
    const slots = (data || []).filter((a) => localKey(new Date(a.startsAt)) === key)
    days.push({
      key, date: d, slots, today: key === todayKey,
      name: d.toLocaleDateString('en-GB', { weekday: 'long' }),
      label: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`,
      closed: d.getDay() === 5 && slots.length === 0,
    })
  }
  const daysToShow = view === 'Day' ? days.filter((d) => d.today).concat(days.some((d) => d.today) ? [] : [days[0]]) : days

  function moveWeek(weeks) {
    const next = new Date(start)
    next.setDate(next.getDate() + weeks * 7)
    setStart(next)
  }

  return (
    <div className="col">
      <div className="row between center">
        <h1>Stay up to date, {user.fullName}</h1>
        <button className="btn" onClick={() => setEditing({})}>+ Add appointment</button>
      </div>

      <div className="row between center">
        <div className="row center" style={{ gap: 8 }}>
          <div className="nav-arrows">
            <button title="Previous week" onClick={() => moveWeek(-1)}><ChevronLeft size={17} /></button>
            <button title="Next week" onClick={() => moveWeek(1)}><ChevronRight size={17} /></button>
          </div>
          <span className="muted">{days[0].name} {days[0].label} to {days[6].name} {days[6].label}</span>
          <button className="btn small outline" onClick={() => setStart(weekStart(new Date()))}>This week</button>
        </div>
        <Segmented options={['Day', 'Week']} value={view} onChange={setView} />
      </div>

      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data ? <Loading /> : (
        <div className="row" style={{ alignItems: 'flex-start' }}>
          {daysToShow.map((day) => (
            <div key={day.key} className="col grow" style={{ gap: 8 }}>
              <div className={'day-head' + (day.today ? ' today' : '')}>
                <div style={{ fontSize: 11 }}>{day.name}</div>
                <b>{day.label}</b>
              </div>

              {day.closed && <div className="small" style={{ textAlign: 'center', padding: 20 }}>Clinic closed</div>}
              {!day.closed && day.slots.length === 0 && <div className="small" style={{ textAlign: 'center', padding: 20 }}>No appointments</div>}

              {day.slots.map((slot) => (
                <button
                  key={slot.id}
                  className={'slot' + (slot.status === 'In visit' ? ' current' : '')}
                  style={{ textAlign: 'start', cursor: 'pointer', ...STATUS_STYLE[slot.status] }}
                  title={`${slot.status}${slot.reason ? `, ${slot.reason}` : ''}`}
                  onClick={() => setEditing(slot)}
                >
                  <b style={{ fontSize: 13 }}>{slot.patientName}</b>
                  <div className="row between center">
                    <span className="small">{formatTime(slot.startsAt)}</span>
                    {slot.flag === 'Urgent' && <span className="tag red">Urgent</span>}
                    {slot.status !== 'Booked' && slot.flag !== 'Urgent' && <span className={'tag ' + statusColor(slot.status)} style={{ fontSize: 10 }}>{slot.status}</span>}
                  </div>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      {editing && (
        <AppointmentForm
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload() }}
        />
      )}
    </div>
  )
}
