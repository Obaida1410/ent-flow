// =========================================================
// slots.js
// Clinic time slots, shared by the Schedule, the booking form and the
// patient's booking page. v2.6: the hours come from the clinic settings
// (admin > Overview > Clinic hours). App.jsx loads them after sign-in
// and calls setClinicHours(); until then the defaults below are used.
// A slot is free when no active appointment of the doctor overlaps it.
// =========================================================
// ES module "live bindings": pages that import these see the new values
export let SLOT_MIN = 20
export let DAY_START = 9 * 60
export let DAY_END = 17 * 60
export let EXTENDED_END = 20 * 60 // evening slots can still be chosen by reception
export let CLOSED_DAYS = [5]      // 0 Sunday ... 5 Friday, 6 Saturday

const toMinutes = (hhmm) => Number(String(hhmm).slice(0, 2)) * 60 + Number(String(hhmm).slice(3, 5))

export function setClinicHours(hours) {
  if (!hours) return
  if (hours.start) DAY_START = toMinutes(hours.start)
  if (hours.end) DAY_END = toMinutes(hours.end)
  EXTENDED_END = hours.eveningEnd ? Math.max(toMinutes(hours.eveningEnd), DAY_END) : Math.max(EXTENDED_END, DAY_END)
  if (hours.slotMin) SLOT_MIN = Number(hours.slotMin)
  if (Array.isArray(hours.closedDays)) CLOSED_DAYS = hours.closedDays.map(Number)
}

export const isClosedDay = (date) => CLOSED_DAYS.includes(new Date(date).getDay())

const pad = (n) => String(n).padStart(2, '0')
export const toHHMM = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
const minutesOf = (iso) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes() }

// Busy ranges [start, end) in minutes for active appointments (optionally ignoring one id)
export function busyRanges(appointments, exceptId) {
  return (appointments || [])
    .filter((a) => a.id !== exceptId && !['Cancelled', 'No-show'].includes(a.status))
    .map((a) => [minutesOf(a.startsAt), minutesOf(a.startsAt) + (a.durationMin || SLOT_MIN)])
}

const overlaps = (start, end, ranges) => ranges.some(([s, e]) => start < e && end > s)

// Every slot start of the day with its state: free, busy or past
export function daySlots(appointments, date, { durationMin = SLOT_MIN, exceptId, until = EXTENDED_END } = {}) {
  const ranges = busyRanges(appointments, exceptId)
  const d = new Date(date)
  const isToday = d.toDateString() === new Date().toDateString()
  const now = new Date().getHours() * 60 + new Date().getMinutes()
  const out = []
  for (let m = DAY_START; m + durationMin <= until; m += SLOT_MIN) {
    const state = isToday && m < now ? 'past' : overlaps(m, m + durationMin, ranges) ? 'busy' : 'free'
    out.push({ minutes: m, time: toHHMM(m), state, evening: m >= DAY_END })
  }
  return out
}

// Free slot starts (minutes) inside normal clinic hours
export function freeSlots(appointments, date, options = {}) {
  return daySlots(appointments, date, { ...options, until: DAY_END }).filter((s) => s.state === 'free').map((s) => s.minutes)
}
