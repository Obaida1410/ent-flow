// =========================================================
// settingsService.js   (v2.6)
// Clinic settings the administrator can change, kept as JSON in the
// clinic_settings table:
//   hours     { start: '09:00', end: '17:00', eveningEnd: '20:00', slotMin: 20, closedDays: [5] }
//             closedDays use JavaScript day numbers: 0 Sunday ... 5 Friday, 6 Saturday
//   supplier  { name, phone, email }  (purchase orders from the stock alerts)
// The booking screens read the hours, and patient self-booking is checked
// against them on the server.
// =========================================================
const config = require('../config')
const database = require('../db/database')
const audit = require('./auditService')
const { now } = require('../utils/dates')
const { badRequest } = require('../utils/errors')

const DEFAULTS = {
  hours: { start: '09:00', end: '17:00', eveningEnd: '20:00', slotMin: 20, closedDays: [5] },
  supplier: { name: '', phone: '', email: '' },
}

function get(key) {
  const row = database.one('SELECT value FROM clinic_settings WHERE key = ?', key)
  return { ...DEFAULTS[key], ...(row ? database.parseJson(row.value, {}) : {}) }
}

function save(req, key, value) {
  database.run(
    'INSERT INTO clinic_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by',
    key, JSON.stringify(value), now(), req.user.id,
  )
  audit.record(req, { action: 'SETTINGS_UPDATE', entityType: 'settings', entityId: key, metadata: value })
  return get(key)
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

function setHours(req, body) {
  const start = String(body.start || '')
  const end = String(body.end || '')
  const eveningEnd = String(body.eveningEnd || end)
  if (![start, end, eveningEnd].every((t) => HHMM.test(t))) throw badRequest('Times must look like 09:00')
  if (toMin(end) <= toMin(start)) throw badRequest('Closing time must be after opening time')
  if (toMin(eveningEnd) < toMin(end)) throw badRequest('Evening end cannot be before closing time')
  const slotMin = Number(body.slotMin)
  if (![10, 15, 20, 30].includes(slotMin)) throw badRequest('Slot length must be 10, 15, 20 or 30 minutes')
  const closedDays = [...new Set((Array.isArray(body.closedDays) ? body.closedDays : []).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort()
  if (closedDays.length === 7) throw badRequest('The clinic must be open at least one day')
  return save(req, 'hours', { start, end, eveningEnd, slotMin, closedDays })
}

function setSupplier(req, body) {
  const clean = (value, max) => String(value || '').trim().slice(0, max)
  const email = clean(body.email, 120)
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest('Supplier email is not valid')
  return save(req, 'supplier', { name: clean(body.name, 120), phone: clean(body.phone, 30), email })
}

// Day of week and minutes after midnight of an ISO time in the clinic's time zone
function clinicClock(iso) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: config.clinic.timezone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso))
  const pick = (type) => (parts.find((p) => p.type === type) || {}).value
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(pick('weekday'))
  return { day, minutes: Number(pick('hour')) * 60 + Number(pick('minute')) }
}

// Throws when a patient tries to book outside the opening hours
function assertOpen(iso, durationMin = 20) {
  const hours = get('hours')
  const { day, minutes } = clinicClock(iso)
  if (hours.closedDays.includes(day)) throw badRequest('The clinic is closed on this day')
  if (minutes < toMin(hours.start) || minutes + durationMin > toMin(hours.end)) throw badRequest(`Choose a time between ${hours.start} and ${hours.end}`)
}

module.exports = { get, setHours, setSupplier, assertOpen, clinicClock, DEFAULTS }
