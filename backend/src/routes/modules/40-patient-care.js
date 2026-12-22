// =========================================================
// routes/modules/40-patient-care.js    (Member 4: patient care & dashboards)
// The full patient record, follow-up programs, the doctor dashboard,
// the clinic overview for the administrator and the help chatbot.
// =========================================================
const express = require('express')
const database = require('../../db/database')
const patientService = require('../../services/patientService')
const visitService = require('../../services/visitService')
const prescriptionService = require('../../services/prescriptionService')
const summaryService = require('../../services/summaryService')
const documentService = require('../../services/documentService')
const clinicService = require('../../services/clinicService')
const followupService = require('../../services/followupService')
const dashboardService = require('../../services/dashboardService')
const chatService = require('../../services/chatService')
const newsService = require('../../services/newsService')
const labService = require('../../services/labService')
const audit = require('../../services/auditService')
const { can } = require('../../auth/permissions')
const { requirePermission: need } = require('../../middleware/auth')
const { asyncRoute } = require('../../utils/errors')

const router = express.Router()

// ---------- The full record (doctor / nurse). Opening it is audited. ----------
router.get('/patients/:id/record', need('history:read'), (req, res) => {
  const id = req.params.id
  const record = {
    patient: patientService.getById(id),
    allergies: patientService.listAllergies(id),
    medications: patientService.listMedications(id),
    history: patientService.getHistory(id),
    visits: visitService.listForPatient(id),
    prescriptions: prescriptionService.list({ patientId: id }),
    audiograms: clinicService.listAudiograms(id),
    labs: can(req.user.role, 'labs:read') ? labService.list(id) : [],
    documents: documentService.list({ patientId: id }),
    followups: followupService.list({ patientId: id }),
    referrals: clinicService.listReferrals({ patientId: id }),
    intake: clinicService.latestIntake(id),
    summaries: summaryService.list({ patientId: id }),
  }
  audit.record(req, { action: 'PATIENT_VIEW', entityType: 'patient', entityId: id })
  res.json(record)
})

// v2.7: the full record went out with a referral (FHIR export); logged so the export is traceable
router.post('/patients/:id/record-export', need('history:read'), (req, res) => {
  patientService.getRow(req.params.id)
  const body = req.body || {}
  audit.record(req, { action: 'RECORD_EXPORT', entityType: 'patient', entityId: req.params.id, metadata: { referralId: String(body.referralId || '').slice(0, 20) || null, format: 'FHIR R4', scope: body.scope === 'full' ? 'full' : 'referral' } })
  res.json({ ok: true })
})

// ---------- Follow-up programs ----------
router.get('/followups', need('followups:read'), (req, res) => res.json(followupService.list(req.query)))
router.post('/followups', need('followups:create'), (req, res) => res.status(201).json(followupService.create(req, req.body)))
router.post('/followups/:id/acknowledge', need('followups:write'), (req, res) => res.json(followupService.acknowledge(req, req.params.id)))
router.get('/followups/:id/checkins', need('followups:read'), (req, res) => {
  res.json(database.all('SELECT * FROM checkins WHERE followup_id = ? ORDER BY created_at DESC LIMIT 30', req.params.id).map((c) => ({ ...c, reasons: database.parseJson(c.reasons, []) })))
})

// ---------- Dashboards ----------
router.get('/dashboard/doctor', need('visits:read'), (req, res) => res.json(dashboardService.doctor(req.user)))
router.get('/admin/overview', need('reports:read'), (req, res) => res.json(dashboardService.overview()))

// ---------- v2.7: live ENT news from PubMed, filtered by the doctor's topics ----------
router.get('/news/live', need('options:read'), asyncRoute(async (req, res) => res.json(await newsService.live(req.user.id, req.query.topics))))
router.get('/news/topics', need('options:read'), (req, res) => res.json({ topics: newsService.topicList(), chosen: newsService.getTopics(req.user.id) }))
router.put('/news/topics', need('options:read'), (req, res) => res.json(newsService.setTopics(req, req.body)))

// ---------- Help chatbot ----------
router.post('/help/chat', need('help:chat'), asyncRoute(async (req, res) => res.json(await chatService.ask(req.user, req.body))))

module.exports = { router }
