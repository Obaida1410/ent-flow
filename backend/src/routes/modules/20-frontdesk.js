// =========================================================
// routes/modules/20-frontdesk.js       (Member 2: front desk, nurse & hearing)
// Appointments and the live queue, billing, documents (OCR / OSR),
// audiograms, referrals, "before your surgery" checklists and the
// patient intake answers.
// =========================================================
const express = require('express')
const multer = require('multer')
const config = require('../../config')
const database = require('../../db/database')
const appointmentService = require('../../services/appointmentService')
const clinicService = require('../../services/clinicService')
const documentService = require('../../services/documentService')
const stockService = require('../../services/stockService')
const frontDesk = require('../../services/frontDeskService')
const queueService = require('../../services/queueService')
const labService = require('../../services/labService')
const { LAB_TESTS } = require('../../reference/labTests')
const surgeryPrep = require('../../reference/surgeryPrep')
const { requirePermission: need } = require('../../middleware/auth')
const { asyncRoute } = require('../../utils/errors')

const router = express.Router()
const uploadFile = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.uploads.maxFileMb * 1048576, files: 1 } })

// ---------- Appointments and queue ----------
router.get('/appointments', need('appointments:read'), (req, res) => res.json(appointmentService.list(req.query)))
router.post('/appointments', need('appointments:write'), (req, res) => res.status(201).json(appointmentService.create(req, req.body)))
// v2.6: booking requests from the patient app (must stay before /appointments/:id)
router.get('/appointments/requests', need('appointments:write'), (req, res) => res.json(frontDesk.bookingRequests()))
router.get('/appointments/:id', need('appointments:read'), (req, res) => res.json(appointmentService.getById(req.params.id)))
router.patch('/appointments/:id', need('appointments:write'), (req, res) => res.json(appointmentService.update(req, req.params.id, req.body)))
router.get('/queue', need('appointments:read'), (req, res) => res.json(appointmentService.queue(req.query.date)))
// v2.6: reception marks the intake as complete at the desk (the queue count goes up)
router.post('/patients/:id/intake/desk', need('appointments:write'), (req, res) => res.status(201).json(clinicService.markIntakeAtDesk(req, req.params.id, req.body)))

// v2.7: the queue QR code of an appointment (printed slip / shown at the desk)
router.get('/appointments/:id/queue-code', need('appointments:read'), (req, res) => {
  appointmentService.getById(req.params.id)
  res.json({ code: queueService.codeFor(req.params.id) })
})

// ---------- v2.6: reception work lists ----------
router.get('/urgent-requests', need('urgent:read'), (req, res) => res.json(frontDesk.listUrgent({ status: req.query.status || 'Open' })))
router.post('/urgent-requests/:id/handle', need('urgent:write'), (req, res) => res.json(frontDesk.handleUrgent(req, req.params.id, req.body)))
router.get('/reminders', need('reminders:write'), (req, res) => res.json(frontDesk.reminderList()))
router.post('/appointments/:id/reminded', need('reminders:write'), (req, res) => res.json(frontDesk.markReminded(req, req.params.id)))
router.post('/appointments/:id/insurance', need('billing:write'), (req, res) => res.json(frontDesk.setInsurance(req, req.params.id, req.body)))

// ---------- Stock (assistant keeps it, admin sees prices and orders) ----------
router.get('/stock', need('stock:read'), (req, res) => res.json(stockService.list(req.query)))
router.get('/stock/alerts', need('stock:read'), (req, res) => res.json(stockService.alerts()))
router.get('/stock/choices', need('stock:read'), (req, res) => res.json(stockService.choices()))
router.post('/stock', need('stock:write'), (req, res) => res.status(201).json(stockService.create(req, req.body)))
router.patch('/stock/:id', need('stock:write'), (req, res) => res.json(stockService.update(req, req.params.id, req.body)))
router.post('/stock/purchase-orders', need('stock:order'), (req, res) => res.status(201).json(stockService.createPurchaseOrder(req, req.body)))
router.get('/stock/purchase-orders', need('stock:read'), (req, res) => res.json(stockService.listPurchaseOrders()))
router.patch('/stock/:id/price', need('stock:price'), (req, res) => res.json(stockService.setPrice(req, req.params.id, req.body)))
router.get('/stock/:id/movements', need('stock:read'), (req, res) => res.json(stockService.movements(req.params.id)))
router.post('/stock/:id/movements', need('stock:write'), (req, res) => res.json(stockService.move(req, req.params.id, req.body)))

// ---------- Billing ----------
router.get('/billing/ready', need('billing:write'), (req, res) => res.json(clinicService.readyForBilling()))
router.post('/billing/invoices', need('billing:write'), (req, res) => res.status(201).json(clinicService.createInvoice(req, req.body)))

// ---------- Documents, OCR and OSR ----------
router.get('/documents', need('documents:read'), (req, res) => res.json(documentService.list(req.query)))
router.post('/documents', need('documents:write'), uploadFile.single('file'), (req, res) => res.status(201).json(documentService.save(req, req.file, req.body)))
router.get('/documents/:id', need('documents:read'), (req, res) => res.json(documentService.getById(req.params.id)))
router.get('/documents/:id/file', need('documents:read'), (req, res) => {
  const row = documentService.getRow(req.params.id)
  res.set('Content-Type', row.mime_type)
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('Content-Disposition', `inline; filename="${row.original_name.replace(/[^\w.\- ]/g, '_')}"`)
  res.sendFile(documentService.filePath(row))
})
router.post('/documents/:id/process', need('ocr:run'), asyncRoute(async (req, res) => res.json(await documentService.processDocument(req, req.params.id, req.body.mode || 'ocr'))))
router.post('/documents/:id/review', need('ocr:run'), (req, res) => res.json(documentService.review(req, req.params.id, req.body)))
router.delete('/documents/:id', need('documents:delete'), (req, res) => {
  documentService.remove(req, req.params.id)
  res.json({ ok: true })
})

// ---------- Audiograms ----------
router.get('/patients/:id/audiograms', need('audiograms:read'), (req, res) => res.json(clinicService.listAudiograms(req.params.id)))
router.post('/audiograms', need('audiograms:write'), (req, res) => res.status(201).json(clinicService.createAudiogram(req, req.body)))

// ---------- v2.7: lab results (date, fixed unit, who entered them) ----------
router.get('/reference/lab-tests', need('labs:read'), (req, res) => res.json(LAB_TESTS))
router.get('/patients/:id/labs', need('labs:read'), (req, res) => res.json(labService.list(req.params.id)))
router.post('/labs', need('labs:write'), (req, res) => res.status(201).json(labService.add(req, req.body)))
router.delete('/labs/:id', need('labs:write'), (req, res) => res.json(labService.remove(req, req.params.id)))

// ---------- Referrals ----------
router.get('/referrals', need('referrals:read'), (req, res) => res.json(clinicService.listReferrals(req.query)))
router.post('/referrals', need('referrals:write'), (req, res) => res.status(201).json(clinicService.saveReferral(req, null, req.body)))
router.patch('/referrals/:id', need('referrals:write'), (req, res) => res.json(clinicService.saveReferral(req, req.params.id, req.body)))

// ---------- Before your surgery ----------
router.get('/reference/surgery-procedures', need('options:read'), (req, res) => res.json({ procedures: Object.keys(surgeryPrep.PROCEDURES), general: surgeryPrep.GENERAL }))
router.get('/surgery-preps', need('surgery:read'), (req, res) => res.json(clinicService.listPreps(req.query)))
router.post('/surgery-preps', need('surgery:write'), (req, res) => res.status(201).json(clinicService.createPrep(req, req.body)))
router.patch('/surgery-preps/:id', need('surgery:write'), (req, res) => res.json(clinicService.updatePrep(req, req.params.id, req.body)))

// ---------- Intake answers ("Before your visit") ----------
router.get('/intakes/pending', need('intake:read'), (req, res) => {
  res.json(database.all("SELECT i.id, i.patient_id AS patientId, p.full_name AS patientName, i.created_at AS createdAt FROM intakes i JOIN patients p ON p.id = i.patient_id WHERE i.status = 'Submitted' ORDER BY i.created_at DESC"))
})
router.post('/intakes/:id/confirm', need('history:write'), (req, res) => res.json(clinicService.confirmIntake(req, req.params.id)))

module.exports = { router }
