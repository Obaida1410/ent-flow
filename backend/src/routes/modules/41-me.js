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
const { requirePermission: need, assertPatientAccess, allowedPatientIds } = require('../../middleware/auth')
const { forbidden } = require('../../utils/errors')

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
