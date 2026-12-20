// =========================================================
// SlotPicker.jsx
// Pick an appointment time as a grid of slot buttons (instead of a
// long dropdown). Booked and past times are greyed out, so double
// bookings are avoided before saving. Grouped Morning / Afternoon /
// Evening. The doctor's appointments for that day are loaded here.
//   <SlotPicker date="2026-11-28" doctorId="U-000002" durationMin={20} value="09:40" onChange={setTime} exceptId={appointmentId} />
// =========================================================
import { useEffect, useState } from 'react'
import { daySlots, isClosedDay, DAY_END } from './slots.js'
import { api } from '../../services/api.js'

const GROUPS = [
  ['Morning', (m) => m < 12 * 60],
  ['Afternoon', (m) => m >= 12 * 60 && m < DAY_END],
  ['Evening', (m) => m >= DAY_END],
]

export default function SlotPicker({ date, doctorId, durationMin = 20, value, onChange, exceptId }) {
  const [appointments, setAppointments] = useState(null)
  const [showEvening, setShowEvening] = useState(false)

  useEffect(() => {
    if (!date) return undefined
    let alive = true
    setAppointments(null)
    const from = new Date(`${date}T00:00:00`)
    const to = new Date(from)
    to.setDate(to.getDate() + 1)
    api.get('/appointments', { from: from.toISOString(), to: to.toISOString(), ...(doctorId ? { doctorId } : {}) })
      .then((list) => { if (alive) setAppointments(list) })
      .catch(() => { if (alive) setAppointments([]) })
    return () => { alive = false }
  }, [date, doctorId])

  if (!date) return <div className="small">Choose a date first.</div>
  const closedDay = isClosedDay(`${date}T12:00:00`)
  const slots = daySlots(appointments || [], `${date}T12:00:00`, { durationMin: Number(durationMin) || 20, exceptId })
  const free = slots.filter((s) => s.state === 'free' && !s.evening).length
  // The current value stays visible even if it is outside the normal slots
  const eveningOpen = showEvening || (value && Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5)) >= DAY_END)

  return (
    <div className="slot-picker">
      <div className="row between center small">
        <span>{appointments === null ? 'Checking free times…' : closedDay ? 'The clinic is normally closed on this day' : `${free} free slot${free === 1 ? '' : 's'} (${durationMin} min)`}</span>
        <span className="slot-key"><i className="free" /> free <i className="busy" /> booked</span>
      </div>
      {GROUPS.map(([label, test]) => {
        const list = slots.filter((s) => test(s.minutes))
        if (!list.length) return null
        if (label === 'Evening' && !eveningOpen) {
          return <button key={label} type="button" className="link-btn small mt" onClick={() => setShowEvening(true)}>Show evening times</button>
        }
        return (
          <div key={label} className="mt">
            <div className="slot-group-label">{label}</div>
            <div className="slot-chips">
              {list.map((s) => (
                <button key={s.time} type="button"
                  className={'slot-chip ' + s.state + (value === s.time ? ' on' : '')}
                  disabled={s.state !== 'free' && value !== s.time}
                  title={s.state === 'busy' ? 'Already booked' : s.state === 'past' ? 'This time has passed' : 'Free'}
                  onClick={() => onChange(s.time)}>
                  {s.time}
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
