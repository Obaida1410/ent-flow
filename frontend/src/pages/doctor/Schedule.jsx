// =========================================================
// Schedule.jsx  (wireframe D2)
// A calendar of the clinic week (Saturday to Friday) laid out on a
// time grid, like a modern calendar app:
// - each appointment is a block placed at its time, as tall as its
//   duration, coloured by status; side-by-side when two overlap
// - a red line marks the current time on today's column
// - click an empty part of the grid to book that slot
// - Day view adds the list of free slots for that day
// Clicking an appointment opens it to reschedule, change status or cancel.
// =========================================================
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, CalendarDays, Clock, CheckCircle2, UserCheck } from 'lucide-react'
import { Segmented } from '../../components/ui.jsx'
import { Loading, ErrorBox } from '../../components/feedback.jsx'
import { formatTime } from '../../components/clinical.jsx'
import AppointmentForm from '../../components/AppointmentForm.jsx'
import { freeSlots, SLOT_MIN, toHHMM, isClosedDay, DAY_START, DAY_END } from '../../components/schedule/slots.js'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

const pad = (n) => String(n).padStart(2, '0')
const localKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const HOUR_PX = 64 // height of one hour on the grid

// The Saturday that starts the clinic week containing "date"
function weekStart(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 1) % 7))
  return d
}

const minutesOf = (iso) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes() }

// Status -> colour family used by the blocks and the legend
const STATUS_TONE = {
  Booked: 'blue', 'Checked in': 'amber', Waiting: 'amber', 'In visit': 'violet',
  Completed: 'green', Cancelled: 'grey', 'No-show': 'grey',
}
const LEGEND = [['Booked', 'blue'], ['Arrived / waiting', 'amber'], ['In visit', 'violet'], ['Completed', 'green'], ['Cancelled / no-show', 'grey']]

// Places overlapping appointments side by side: each gets a lane and the lane count
function layoutDay(slots) {
  const items = slots
    .map((s) => ({ ...s, start: minutesOf(s.startsAt), end: minutesOf(s.startsAt) + (s.durationMin || SLOT_MIN) }))
    .sort((a, b) => a.start - b.start || b.end - a.end)
  const groups = []
  for (const item of items) {
    const group = groups[groups.length - 1]
    if (group && item.start < group.end) { group.items.push(item); group.end = Math.max(group.end, item.end) } else groups.push({ items: [item], end: item.end })
  }
  for (const group of groups) {
    const laneEnds = []
    for (const item of group.items) {
      let lane = laneEnds.findIndex((end) => end <= item.start)
      if (lane === -1) { lane = laneEnds.length; laneEnds.push(item.end) } else laneEnds[lane] = item.end
      item.lane = lane
    }
    for (const item of group.items) item.lanes = laneEnds.length
  }
  return items
}

export default function Schedule({ user }) {
  const [view, setView] = useState('Week')
  const [start, setStart] = useState(() => weekStart(new Date()))
  const [dayKey, setDayKey] = useState(() => localKey(new Date()))
  const [editing, setEditing] = useState(null)   // appointment being edited, or { startsAt } for a new one
  // v2.6: only reception books and changes appointments; the doctor views the schedule
  const canBook = user && user.role === 'receptionist'
  const [nowMin, setNowMin] = useState(() => minutesOf(new Date().toISOString()))
  useEffect(() => {
    const t = setInterval(() => setNowMin(minutesOf(new Date().toISOString())), 60000)
    return () => clearInterval(t)
  }, [])

  const end = new Date(start)
  end.setDate(end.getDate() + 7)
  const { data, loading, error, reload } = useLoad(
    () => api.get('/appointments', { from: start.toISOString(), to: end.toISOString() }),
    [start.getTime()],
  )

  const todayKey = localKey(new Date())
  const days = useMemo(() => {
    const list = []
    for (let i = 0; i < 7; i++) {
      const d = new Date(start)
      d.setDate(d.getDate() + i)
      const key = localKey(d)
      const slots = (data || []).filter((a) => localKey(new Date(a.startsAt)) === key)
      list.push({
        key, date: d, slots, today: key === todayKey,
        name: d.toLocaleDateString('en-GB', { weekday: 'short' }),
        long: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
        num: d.getDate(),
        closed: isClosedDay(d) && slots.length === 0, // closed day (clinic settings)
      })
    }
    return list
  }, [data, start, todayKey])

  const selectedDay = days.find((d) => d.key === dayKey) || days.find((d) => d.today) || days[0]
  const shown = view === 'Day' ? [selectedDay] : days

  // Grid hours: clinic day 09:00-17:00, stretched to fit any appointment outside it
  const active = (data || []).filter((a) => !['Cancelled'].includes(a.status))
  const firstHour = Math.min(Math.floor(DAY_START / 60), ...active.map((a) => Math.floor(minutesOf(a.startsAt) / 60)))
  const lastHour = Math.max(Math.ceil(DAY_END / 60), ...active.map((a) => Math.ceil((minutesOf(a.startsAt) + (a.durationMin || SLOT_MIN)) / 60)))
  const hours = []
  for (let h = firstHour; h < lastHour; h++) hours.push(h)
  const gridTop = firstHour * 60
  const gridHeight = (lastHour - firstHour) * HOUR_PX

  const todays = (data || []).filter((a) => localKey(new Date(a.startsAt)) === todayKey && !['Cancelled', 'No-show'].includes(a.status))
  const stats = {
    week: (data || []).filter((a) => !['Cancelled', 'No-show'].includes(a.status)).length,
    today: todays.length,
    // Everyone who came today: checked in, waiting, in the visit or already seen
    arrived: todays.filter((a) => ['Checked in', 'Waiting', 'In visit', 'Completed'].includes(a.status)).length,
    done: todays.filter((a) => a.status === 'Completed').length,
  }

  function move(step) {
    if (view === 'Day') {
      const d = new Date(selectedDay.date)
      d.setDate(d.getDate() + step)
      setDayKey(localKey(d))
      if (d < start || d >= end) setStart(weekStart(d))
    } else {
      const next = new Date(start)
      next.setDate(next.getDate() + step * 7)
      setStart(next)
    }
  }
  function goToday() {
    setStart(weekStart(new Date()))
    setDayKey(localKey(new Date()))
  }
  function openDay(day) {
    setDayKey(day.key)
    setView('Day')
  }

  // Click on an empty part of a day column -> new appointment at that time (rounded to the slot size)
  function bookAt(day, e) {
    if (day.closed || !canBook) return
    const rect = e.currentTarget.getBoundingClientRect()
    const minutes = gridTop + Math.floor(((e.clientY - rect.top) / HOUR_PX) * 60 / SLOT_MIN) * SLOT_MIN
    const d = new Date(day.date)
    d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0)
    setEditing({ startsAt: d.toISOString() })
  }

  const rangeLabel = view === 'Day'
    ? selectedDay.long
    : `${days[0].date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${days[6].date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`

  return (
    <div className="col schedule-page">
      <div className="row between center wrap">
        <div>
          <h1>Schedule</h1>
          <p className="muted">{canBook ? 'Click an empty time to book it. Click an appointment to move, check in or cancel it.' : 'Your appointments. Reception books and changes them.'}</p>
        </div>
        {canBook && <button className="btn" onClick={() => setEditing({})}><Plus size={15} /> New appointment</button>}
      </div>

      <div className="sched-stats">
        <div className="sched-stat"><CalendarDays size={17} /><span><b>{stats.week}</b> this week</span></div>
        <div className="sched-stat"><Clock size={17} /><span><b>{stats.today}</b> today</span></div>
        <div className="sched-stat amber"><UserCheck size={17} /><span><b>{stats.arrived}</b> arrived</span></div>
        <div className="sched-stat green"><CheckCircle2 size={17} /><span><b>{stats.done}</b> completed</span></div>
      </div>

      <div className="sched-toolbar">
        <div className="row center" style={{ gap: 8 }}>
          <button className="btn small outline" onClick={goToday}>Today</button>
          <div className="nav-arrows">
            <button title={view === 'Day' ? 'Previous day' : 'Previous week'} onClick={() => move(-1)}><ChevronLeft size={17} /></button>
            <button title={view === 'Day' ? 'Next day' : 'Next week'} onClick={() => move(1)}><ChevronRight size={17} /></button>
          </div>
          <b className="sched-range">{rangeLabel}</b>
        </div>
        <div className="row center wrap" style={{ gap: 12 }}>
          <div className="sched-legend">{LEGEND.map(([label, tone]) => <span key={label}><i className={'dot ' + tone} />{label}</span>)}</div>
          <Segmented options={['Day', 'Week']} value={view} onChange={setView} />
        </div>
      </div>

      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data ? <Loading /> : (
        <div className={'sched-wrap' + (view === 'Day' ? ' day' : '')}>
          <div className="sched-cal">
            {/* Day headers */}
            <div className="sched-head" style={{ gridTemplateColumns: `56px repeat(${shown.length}, minmax(${view === 'Day' ? 260 : 118}px, 1fr))` }}>
              <div />
              {shown.map((day) => (
                <button key={day.key} type="button" className={'sched-day-head' + (day.today ? ' today' : '') + (day.closed ? ' closed' : '')} onClick={() => openDay(day)} title="Open this day">
                  <span>{day.name}</span>
                  <b>{day.num}</b>
                  <small>{day.closed ? 'Closed' : `${day.slots.filter((s) => !['Cancelled', 'No-show'].includes(s.status)).length} appt.`}</small>
                </button>
              ))}
            </div>

            {/* Time grid */}
            <div className="sched-body" style={{ gridTemplateColumns: `56px repeat(${shown.length}, minmax(${view === 'Day' ? 260 : 118}px, 1fr))` }}>
              <div className="sched-times" style={{ height: gridHeight }}>
                {hours.map((h) => <span key={h} style={{ top: (h - firstHour) * HOUR_PX }}>{pad(h)}:00</span>)}
              </div>
              {shown.map((day) => (
                <div key={day.key} className={'sched-col' + (day.today ? ' today' : '') + (day.closed ? ' closed' : '')}
                  style={{ height: gridHeight, backgroundSize: `100% ${HOUR_PX}px` }}
                  onClick={(e) => { if (e.target === e.currentTarget) bookAt(day, e) }}
                  title={day.closed ? 'Clinic closed' : canBook ? 'Click to book this time' : ''}>
                  {day.closed && <div className="sched-closed">Clinic closed</div>}
                  {day.today && nowMin >= gridTop && nowMin <= lastHour * 60 && (
                    <div className="sched-now" style={{ top: ((nowMin - gridTop) / 60) * HOUR_PX }}><i /></div>
                  )}
                  {layoutDay(day.slots).map((slot) => {
                    const top = ((slot.start - gridTop) / 60) * HOUR_PX
                    const height = Math.max(26, ((slot.end - slot.start) / 60) * HOUR_PX - 3)
                    const width = 100 / slot.lanes
                    return (
                      <button key={slot.id} type="button"
                        className={'appt ' + (STATUS_TONE[slot.status] || 'blue') + (slot.flag === 'Urgent' ? ' urgent' : '') + (height < 44 ? ' compact' : '')}
                        style={{ top, height, left: `calc(${slot.lane * width}% + 3px)`, width: `calc(${width}% - 6px)` }}
                        title={`${formatTime(slot.startsAt)} ${slot.patientName}\n${slot.status}${slot.reason ? ' · ' + slot.reason : ''}${slot.room ? ' · ' + slot.room : ''}`}
                        onClick={() => { if (canBook) setEditing(slot) }}>
                        <span className="appt-time">{formatTime(slot.startsAt)}{slot.flag === 'Urgent' && <em>Urgent</em>}</span>
                        <b>{slot.patientName}</b>
                        {height >= 44 && <span className="appt-meta">{[slot.reason || slot.visitType, slot.room].filter(Boolean).join(' · ')}</span>}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>

          {view === 'Day' && (
            <aside className="sched-side">
              <h3>Free slots</h3>
              <p className="small">{selectedDay.long}</p>
              <FreeSlotList day={selectedDay} onPick={(hhmm) => {
                if (!canBook) return
                const d = new Date(selectedDay.date)
                const [h, m] = hhmm.split(':').map(Number)
                d.setHours(h, m, 0, 0)
                setEditing({ startsAt: d.toISOString() })
              }} />
            </aside>
          )}
        </div>
      )}

      {editing && canBook && (
        <AppointmentForm
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload() }}
        />
      )}
    </div>
  )
}

function FreeSlotList({ day, onPick }) {
  if (day.closed) return <div className="state">The clinic is closed on this day.</div>
  const free = freeSlots(day.slots, day.date)
  if (!free.length) return <div className="state">No free slots left on this day.</div>
  const parts = [['Morning', (m) => m < 12 * 60], ['Afternoon', (m) => m >= 12 * 60]]
  return parts.map(([label, test]) => {
    const list = free.filter((m) => test(m))
    if (!list.length) return null
    return (
      <div key={label} className="mt">
        <div className="slot-group-label">{label} <span>{list.length}</span></div>
        <div className="slot-chips">
          {list.map((m) => <button key={m} type="button" className="slot-chip" onClick={() => onPick(toHHMM(m))}>{toHHMM(m)}</button>)}
        </div>
      </div>
    )
  })
}
