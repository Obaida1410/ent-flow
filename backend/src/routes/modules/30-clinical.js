// =========================================================
// routes/modules/30-clinical.js        (Member 3: consultation & decision support)
// Visits (SOAP sheet, note, examination), treatment plans, decision
// support (live rules + AI), summaries, transcription, prescriptions
// with safety checks and the drug search.
// =========================================================
const express = require('express')
const visitService = require('../../services/visitService')
const prescriptionService = require('../../services/prescriptionService')
const summaryService = require('../../services/summaryService')
const decisionSupport = require('../../services/decisionSupportService')
const consentService = require('../../services/consentService')
const transcriptionService = require('../../services/transcriptionService')
const drugService = require('../../services/drugService')
const treatmentTemplates = require('../../reference/treatmentTemplates')
const { REFERENCES, linkFor } = require('../../reference/clinicalReferences')
const { requirePermission: need } = require('../../middleware/auth')
const { asyncRoute } = require('../../utils/errors')

const router = express.Router()

// Documents of a visit come from the front-desk module when it is installed
function visitDocuments(visitId) {
  try { return require('../../services/documentService').list({ visitId }) } catch { return [] }
}

// ---------- Reference data for the clinical screens ----------
router.get('/reference/treatment-templates', need('options:read'), (req, res) => res.json(treatmentTemplates.list()))
router.get('/reference/clinical-references', need('options:read'), (req, res) => {
  res.json(Object.entries(REFERENCES).map(([id, ref]) => ({ id, ...ref, link: linkFor(ref) })))
})
router.get('/drugs/search', need('drugs:search', 'prescriptions:write'), asyncRoute(async (req, res) => res.json(await drugService.search(req.query.q, { external: req.query.external !== 'false', patientId: req.query.patientId || null }))))

// ---------- Visits ----------
router.get('/visits', need('visits:read'), (req, res) => res.json(visitService.list(req.query)))
router.post('/visits', need('visits:write'), (req, res) => res.status(201).json(visitService.create(req, req.body)))
router.get('/visits/:id', need('visits:read'), (req, res) => {
  const visit = visitService.getById(req.params.id)
  res.json({
    visit,
    plans: visitService.listPlans(visit.id),
    suggestions: decisionSupport.list(visit.id),
    transcripts: transcriptionService.listForVisit(visit.id),
    summaries: summaryService.list({ patientId: visit.patientId, visitId: visit.id }),
    prescriptions: prescriptionService.list({ patientId: visit.patientId }).filter((p) => p.visitId === visit.id),
    documents: visitDocuments(visit.id),
  })
})
router.patch('/visits/:id', need('visits:write', 'vitals:write'), (req, res) => res.json(visitService.update(req, req.params.id, req.body)))
router.post('/visits/:id/complete', need('visits:write'), (req, res) => res.json(visitService.complete(req, req.params.id)))
router.get('/visits/:id/plans', need('visits:read'), (req, res) => res.json(visitService.listPlans(req.params.id)))
router.put('/visits/:id/plans', need('visits:write'), (req, res) => res.json(visitService.savePlans(req, req.params.id, req.body)))

// ---------- Decision support (live rules + AI) ----------
router.post('/visits/:id/suggestions/live', need('ai:use'), (req, res) => res.json(decisionSupport.live(req.params.id, req.body || {})))
// v2.7: the doctor agrees before the AI part of decision support is used
router.get('/ai/consent', need('ai:use'), (req, res) => res.json(consentService.status(req.user.id)))
router.post('/ai/consent', need('ai:use'), (req, res) => res.json(consentService.accept(req)))
router.delete('/ai/consent', need('ai:use'), (req, res) => res.json(consentService.withdraw(req)))
router.post('/visits/:id/suggestions', need('ai:use'), asyncRoute(async (req, res) => res.json(await decisionSupport.generate(req, req.params.id))))
router.post('/suggestions/:id/decision', need('ai:use'), (req, res) => res.json(decisionSupport.decide(req, req.params.id, req.body.decision)))

// ---------- Summaries ----------
router.get('/summaries', need('visits:read'), (req, res) => res.json(summaryService.list(req.query)))
router.post('/summaries', need('ai:use'), asyncRoute(async (req, res) => res.status(201).json(await summaryService.generate(req, req.body))))
router.patch('/summaries/:id', need('summaries:approve'), (req, res) => res.json(summaryService.edit(req, req.params.id, req.body)))
router.post('/summaries/:id/approve', need('summaries:approve'), (req, res) => res.json(summaryService.approve(req, req.params.id)))

// ---------- Transcription (browser speech-to-text) ----------
router.post('/transcriptions', need('transcription:run'), (req, res) => res.status(201).json(transcriptionService.create(req, req.body)))
router.patch('/transcriptions/:id', need('transcription:run'), (req, res) => res.json(transcriptionService.edit(req, req.params.id, req.body)))

// ---------- Prescriptions ----------
router.get('/prescriptions', need('prescriptions:read'), (req, res) => res.json(prescriptionService.list(req.query)))
router.post('/prescriptions/check', need('prescriptions:write'), (req, res) => {
  res.json(prescriptionService.check(req.body.patientId, prescriptionService.cleanItems(req.body.items), req.body.weightKg ? Number(req.body.weightKg) : null))
})
router.post('/prescriptions', need('prescriptions:write'), (req, res) => res.status(201).json(prescriptionService.create(req, req.body)))
// v2.6: the prescription as a FHIR R4 Bundle a pharmacy system can import
router.get('/prescriptions/:id/fhir', need('prescriptions:read'), (req, res) => {
  res.set('Content-Disposition', `attachment; filename="prescription-${req.params.id}-fhir.json"`)
  res.json(require('../../services/pharmacyService').fhirById(req.params.id))
})
router.get('/prescriptions/:id', need('prescriptions:read'), (req, res) => res.json(prescriptionService.getById(req.params.id)))
router.put('/prescriptions/:id', need('prescriptions:write'), (req, res) => res.json(prescriptionService.update(req, req.params.id, req.body)))

// ---------- v2.6: the doctor asks the assistant to record vitals ----------
// (vitals are recorded by the assistant only; a child's weight is needed for doses)
router.post('/patients/:id/vitals-request', need('vitals:request'), (req, res) => {
  const patient = require('../../services/patientService').getById(req.params.id)
  const reason = String((req.body && req.body.reason) || 'Weight is needed for the prescription').slice(0, 200)
  require('../../services/notificationService').send({ role: 'nurse', level: 'red', title: `Vitals needed: ${patient.fullName}`, body: `${req.user.fullName}: ${reason}`, linkPage: 'nurse', entityId: patient.id })
  require('../../services/auditService').record(req, { action: 'VITALS_REQUEST', entityType: 'patient', entityId: patient.id, metadata: { reason } })
  res.json({ sent: true })
})

module.exports = { router }
