// =========================================================
// routes/modules/41-me.js   /api/me/...   (Member 4: patient / parent app)
// A patient account only ever reaches the patient records linked to it
// (itself, or the children of a parent). Every :patientId is checked.
// Clinical summaries are shown only once the doctor has approved them.
// =========================================================
const express = require('express')
const database = require('../../db/database')
const patientService = require('../../services/patientService')
const appointmentService = require('../../services/appointmentService')
const prescriptionService = require('../../services/prescriptionService')
const followupService = require('../../services/followupService')
const clinicService = require('../../services/clinicService')
const documentService = require('../../services/documentService')
const notifications = require('../../services/notificationService')
const pharmacyService = require('../../services/pharmacyService')
const pharmacyOrders = require('../../services/pharmacyOrderService')
const queueService = require('../../services/queueService')
const { requirePermission: need, assertPatientAccess, allowedPatientIds } = require('../../middleware/auth')
const { forbidden, badRequest } = require('../../utils/errors')

const router = express.Router()

router.get('/overview', need('own:read'), (req, res) => {
  const ids = allowedPatientIds(req.user)
  const patients = ids.map((id) => {
    const patient = patientService.getById(id)
    return {
      patient,
      allergies: patientService.listAllergies(id),
      medications: patientService.listMedications(id).filter((m) => m.status === 'Continue'),
      appointments: appointmentService.list({ patientId: id }).filter((a) => a.startsAt >= new Date(Date.now() - 86400000).toISOString() && a.status !== 'Cancelled'),
      prescriptions: prescriptionService.list({ patientId: id }).slice(0, 10),
      followups: followupService.list({ patientId: id }),
      surgeryPreps: clinicService.listPreps({ patientId: id }),
      audiograms: clinicService.listAudiograms(id).slice(0, 1),
      summaries: database.all("SELECT id, kind, content, approved_at AS approvedAt FROM summaries WHERE patient_id = ? AND status = 'Approved' AND kind = 'visit' ORDER BY approved_at DESC LIMIT 5", id),
      documents: documentService.list({ patientId: id }).filter((d) => ['Prescription', 'Referral letter', 'Lab report', 'Audiogram scan', 'Radiology report'].includes(d.docType)),
      intake: clinicService.latestIntake(id),
    }
  })
  res.json({ patients })
})

router.post('/patients/:patientId/checkins/:followupId', need('own:checkin'), (req, res) => {
  assertPatientAccess(req, req.params.patientId)
  const followup = database.one('SELECT patient_id FROM followups WHERE id = ?', req.params.followupId)
  if (!followup || followup.patient_id !== req.params.patientId) throw forbidden('This follow-up belongs to another patient')
  res.status(201).json(followupService.submitCheckin(req, req.params.followupId, req.body))
})

router.post('/patients/:patientId/intake', need('own:intake'), (req, res) => {
  assertPatientAccess(req, req.params.patientId)
  res.status(201).json(clinicService.submitIntake(req, req.params.patientId, req.body))
})

router.post('/patients/:patientId/urgent', need('own:urgent'), (req, res) => {
  assertPatientAccess(req, req.params.patientId)
  res.json(followupService.urgentRequest(req, req.params.patientId, req.body))
})

// ---------- v2.7: "You are number 7, the doctor is with number 3" for today's visits ----------
router.get('/queue', need('own:read'), (req, res) => {
  res.json({ items: allowedPatientIds(req.user).flatMap((id) => queueService.forPatient(id).map((q) => ({ patientId: id, patientName: patientService.getById(id).fullName, ...q }))) })
})

// ---------- v2.6: the patient books their own appointment ----------
// Busy times of the clinic doctor on one day (no names: only start and length)
router.get('/slots', need('own:book'), (req, res) => {
  const date = String(req.query.date || '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw badRequest('date must be YYYY-MM-DD')
  const from = new Date(`${date}T00:00:00`)
  const to = new Date(from.getTime() + 2 * 86400000)
  from.setTime(from.getTime() - 86400000)
  const busy = appointmentService.list({ from: from.toISOString(), to: to.toISOString(), doctorId: appointmentService.defaultDoctorId() })
    .filter((a) => !['Cancelled', 'No-show'].includes(a.status))
    .map((a) => ({ id: `busy-${a.startsAt}`, startsAt: a.startsAt, durationMin: a.durationMin, status: 'Booked' }))
  res.json(busy)
})

// The request waits as "Requested" until reception confirms it
router.post('/patients/:patientId/appointments', need('own:book'), (req, res) => {
  assertPatientAccess(req, req.params.patientId)
  const startsAt = String(req.body.startsAt || '')
  if (!startsAt || Number.isNaN(Date.parse(startsAt))) throw badRequest('Choose a day and time')
  if (Date.parse(startsAt) < Date.now()) throw badRequest('Choose a time in the future')
  require('../../services/settingsService').assertOpen(startsAt, 20)
  // At most two open bookings from the app keeps the schedule fair
  const open = appointmentService.list({ patientId: req.params.patientId })
    .filter((a) => ['Booked', 'Requested'].includes(a.status) && a.startsAt >= new Date().toISOString())
  if (open.length >= 2) throw badRequest('You already have upcoming appointments. Cancel one or call the clinic.')
  const appointment = appointmentService.create(req, {
    patientId: req.params.patientId, startsAt, durationMin: 20,
    reason: String(req.body.reason || '').slice(0, 120) || null, visitType: req.body.visitType === 'Follow-up' ? 'Follow-up' : 'New consultation',
    notes: 'Booked by the patient in the app',
  }, { status: 'Requested' })
  notifications.send({ role: 'receptionist', level: 'info', title: 'Booking request from the patient app', body: `${appointment.patientName}: ${new Date(appointment.startsAt).toLocaleString('en-GB')}`, linkPage: 'schedule', entityId: appointment.id })
  res.status(201).json(appointment)
})

router.post('/patients/:patientId/appointments/:id/cancel', need('own:book'), (req, res) => {
  assertPatientAccess(req, req.params.patientId)
  const appointment = appointmentService.getById(req.params.id)
  if (appointment.patientId !== req.params.patientId) throw forbidden('This appointment belongs to another patient')
  if (!['Booked', 'Requested'].includes(appointment.status)) throw badRequest('Only a booked or requested appointment can be cancelled here')
  res.json(appointmentService.update(req, req.params.id, { status: 'Cancelled', cancelReason: 'Cancelled by the patient in the app' }))
})

// ---------- v2.6: the patient keeps their own details up to date ----------
// Date of birth and sex are not here: doses depend on them, so reception changes them
const PROFILE_FIELDS = ['phone', 'residence', 'maritalStatus', 'occupation', 'payer', 'language', 'bloodGroup',
  'guardianName', 'guardianRelation', 'guardianPhone', 'guardianOccupation', 'guardianEducation', 'schoolGrade', 'vaccinationStatus']
router.patch('/patients/:patientId/profile', need('own:profile'), (req, res) => {
  assertPatientAccess(req, req.params.patientId)
  const body = {}
  for (const key of PROFILE_FIELDS) if (Object.prototype.hasOwnProperty.call(req.body, key)) body[key] = req.body[key]
  res.json(patientService.update(req, req.params.patientId, body))
})

// ---------- Send a prescription to a partner pharmacy (v2.7: it becomes an order, pickup or delivery) ----------
router.get('/pharmacies', need('own:read'), (req, res) => res.json(pharmacyService.partnerList()))
router.post('/prescriptions/:id/send', need('own:read'), (req, res) => {
  assertPatientAccess(req, prescriptionService.getById(req.params.id).patientId)
  res.status(201).json(pharmacyOrders.create(req, req.params.id, req.body || {}))
})
router.get('/prescriptions/:id/pharmacy-order', need('own:read'), (req, res) => {
  assertPatientAccess(req, prescriptionService.getById(req.params.id).patientId)
  res.json({ order: pharmacyOrders.latestFor(req.params.id) })
})
router.post('/pharmacy-orders/:id/cancel', need('own:read'), (req, res) => {
  assertPatientAccess(req, pharmacyOrders.orderPatientId(req.params.id))
  res.json(pharmacyOrders.cancel(req, req.params.id, req.body && req.body.reason))
})

router.patch('/surgery-preps/:id', need('own:read'), (req, res) => {
  const prep = clinicService.getPrep(req.params.id)
  assertPatientAccess(req, prep.patientId)
  res.json(clinicService.updatePrep(req, req.params.id, { checklist: req.body.checklist }))
})

router.get('/documents/:id/file', need('own:read'), (req, res) => {
  const row = documentService.getRow(req.params.id)
  assertPatientAccess(req, row.patient_id)
  res.set('Content-Type', row.mime_type)
  res.set('X-Content-Type-Options', 'nosniff')
  res.sendFile(documentService.filePath(row))
})

router.get('/prescriptions/:id', need('own:read'), (req, res) => {
  const prescription = prescriptionService.getById(req.params.id)
  assertPatientAccess(req, prescription.patientId)
  res.json(prescription)
})

module.exports = { router, mount: '/me' }
