// =========================================================
// queueService.js  (v2.7, doctor's request)
// "You are number 7, the doctor is with number 3, about 15 min."
// Numbers follow today's order of each doctor's appointments.
// The QR code carries the appointment id + an HMAC signature, so only
// the holder of the slip/QR can open it; the public view shows numbers
// and the doctor only, never other patients' names.
// =========================================================
const crypto = require('crypto')
const config = require('../config')
const database = require('../db/database')
const appointmentService = require('./appointmentService')
const { notFound } = require('../utils/errors')
const { dayKey } = require('../utils/dates')

const SKIP = ['Cancelled', 'Requested', 'No-show']
const DONE = ['Completed']
const DEFAULT_MIN = 15

const sign = (id) => crypto.createHmac('sha256', config.auth.jwtSecret).update('queue:' + id).digest('hex').slice(0, 20)
const codeFor = (appointmentId) => `${appointmentId}.${sign(appointmentId)}`

function verify(code) {
  const [id, sig] = String(code || '').split('.')
  if (!id || !sig || sig.length !== 20) throw notFound('Queue ticket')
  const a = Buffer.from(sig), b = Buffer.from(sign(id))
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw notFound('Queue ticket')
  return id
}

// Average minutes per visit for this doctor today (finished visits), else the booked length
function avgMinutes(items) {
  const done = items.filter((a) => DONE.includes(a.status) && a.durationMin)
  const all = done.length ? done : items
  const total = all.reduce((s, a) => s + (Number(a.durationMin) || DEFAULT_MIN), 0)
  return Math.max(5, Math.round(total / Math.max(1, all.length))) || DEFAULT_MIN
}

function statusFor(appointmentId) {
  const appt = appointmentService.getById(appointmentId)
  const day = appt.startsAt.slice(0, 10)
  const items = appointmentService.list({ date: day })
    .filter((a) => a.doctorId === appt.doctorId && !SKIP.includes(a.status))
    .sort((x, y) => x.startsAt.localeCompare(y.startsAt))
  const index = items.findIndex((a) => a.id === appt.id)
  const number = index + 1
  const inVisit = items.findIndex((a) => a.status === 'In visit')
  let lastDone = -1
  items.forEach((a, i) => { if (DONE.includes(a.status)) lastDone = i })
  const nowServing = inVisit >= 0 ? inVisit + 1 : (lastDone >= 0 ? lastDone + 1 : 0)
  const per = avgMinutes(items)
  const ahead = index < 0 ? 0 : items.slice(0, index).filter((a) => !DONE.includes(a.status) && a.status !== 'In visit').length
  const mine = appt.status
  const waitMin = ['Completed', 'In visit'].includes(mine) || SKIP.includes(mine) ? 0 : ahead * per + (inVisit >= 0 && inVisit < index ? Math.round(per / 2) : 0)
  return {
    date: day, number: number > 0 ? number : null, total: items.length, nowServing, ahead, waitMin, minutesPerVisit: per,
    status: mine, doctorName: appt.doctorName, startsAt: appt.startsAt, updatedAt: new Date().toISOString(),
  }
}

// Patient app: today's/next appointments of the signed-in patient with their QR code
function forPatient(patientId) {
  const today = dayKey()
  return appointmentService.list({ patientId })
    .filter((a) => a.startsAt.slice(0, 10) === today && !SKIP.includes(a.status))
    .map((a) => ({ appointmentId: a.id, code: codeFor(a.id), ...statusFor(a.id) }))
}

const publicStatus = (code) => statusFor(verify(code))

module.exports = { codeFor, verify, statusFor, forPatient, publicStatus }
