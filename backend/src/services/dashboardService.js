// =========================================================
// dashboardService.js
// Numbers and lists for the doctor dashboard and the clinic overview.
// Everything is computed from the database on each request.
// =========================================================
const database = require('../db/database')
const appointmentService = require('./appointmentService')
const followupService = require('./followupService')
const summaryService = require('./summaryService')
const clinicalContext = require('./clinicalContext')
const clinicService = require('./clinicService')
const patientService = require('./patientService')
const { dayKey } = require('../utils/dates')

function doctor(user) {
  const today = dayKey()
  const queue = appointmentService.queue(today)
  const active = queue.items.filter((a) => !['Completed', 'No-show'].includes(a.status))
  const next = active.find((a) => a.status === 'In visit') || active.find((a) => ['Waiting', 'Checked in'].includes(a.status)) || active.find((a) => a.status === 'Booked') || null

  let nextPatient = null
  if (next) {
    const allergies = patientService.listAllergies(next.patientId)
    // Latest brief: an approved / draft AI brief if one exists, else a template brief
    const saved = database.one("SELECT * FROM summaries WHERE patient_id = ? AND kind = 'brief' ORDER BY created_at DESC LIMIT 1", next.patientId)
    const brief = saved ? { content: saved.content, source: saved.source, status: saved.status } : { content: summaryService.templateSummary('brief', clinicalContext.build(next.patientId)), source: 'Template', status: 'Draft' }
    nextPatient = { appointment: next, patient: patientService.getById(next.patientId), allergies, brief }
  }

  // Appointments per day for the month calendar
  const monthStart = today.slice(0, 8) + '01'
  const perDay = database.all(
    "SELECT substr(starts_at, 1, 10) AS day, COUNT(*) AS n FROM appointments WHERE starts_at >= ? AND starts_at < date(?, '+1 month') AND status != 'Cancelled' GROUP BY day",
    monthStart, monthStart,
  )
  return {
    doctorName: user.fullName,
    today,
    counts: {
      booked: queue.items.length,
      urgent: queue.items.filter((a) => a.flag === 'Urgent').length,
      seen: queue.items.filter((a) => a.status === 'Completed').length,
    },
    nextPatient,
    followups: followupService.counts(),
    calendar: Object.fromEntries(perDay.map((d) => [d.day, d.n])),
  }
}

function overview() {
  const months = database.all(
    `SELECT substr(created_at, 1, 7) AS month, SUM(amount) AS revenue, COUNT(*) AS invoices FROM invoices
      WHERE created_at >= date('now', 'start of month', '-7 months') GROUP BY month ORDER BY month`,
  )
  const visits = database.all(
    `SELECT substr(visit_date, 1, 7) AS month, COUNT(*) AS n FROM visits
      WHERE visit_date >= date('now', 'start of month', '-1 months') GROUP BY month ORDER BY month`,
  )
  const thisMonth = dayKey().slice(0, 7)
  const visitsNow = (visits.find((m) => m.month === thisMonth) || { n: 0 }).n
  const visitsBefore = (visits.find((m) => m.month !== thisMonth) || { n: 0 }).n
  const revenueNow = (months.find((m) => m.month === thisMonth) || { revenue: 0 }).revenue || 0
  const revenueBefore = (months.filter((m) => m.month !== thisMonth).slice(-1)[0] || { revenue: 0 }).revenue || 0
  const change = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null)
  return {
    month: thisMonth,
    visits: { value: visitsNow, changePct: change(visitsNow, visitsBefore) },
    revenue: { value: revenueNow, changePct: change(revenueNow, revenueBefore), currency: 'EGP' },
    revenueByMonth: months.map((m) => ({ month: m.month, value: Math.round(m.revenue || 0) })),
    stockAlerts: clinicService.stockAlerts(),
    users: database.all('SELECT role, COUNT(*) AS n, SUM(is_active) AS active FROM users GROUP BY role'),
    patients: database.one('SELECT COUNT(*) AS n FROM patients WHERE archived_at IS NULL').n,
  }
}

module.exports = { doctor, overview }
