// =========================================================
// routes/modules/36-pharmacy-public.js   /api/public/...   (Member 3)
// v2.6, no sign-in: the pharmacy side of the prescription QR code. Only
// someone holding the printed prescription (its 128-bit token) can open
// it. Rate limited so tokens cannot be guessed.
//   GET  /api/public/rx/:token           read-only prescription
//   GET  /api/public/rx/:token/fhir      the same as a FHIR R4 Bundle
//   POST /api/public/rx/:token/dispense  { pharmacy, pharmacist }
// "public: true" makes app.js mount it before the sign-in check.
// =========================================================
const express = require('express')
const rateLimit = require('express-rate-limit')
const pharmacyService = require('../../services/pharmacyService')

const router = express.Router()
const limiter = rateLimit({ windowMs: 15 * 60000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests. Try again later.' } })
router.use(limiter)

router.get('/rx/:token', (req, res) => res.json(pharmacyService.publicView(req.params.token)))
router.get('/rx/:token/fhir', (req, res) => {
  res.set('Content-Disposition', `attachment; filename="prescription-${req.params.token.slice(0, 8)}-fhir.json"`)
  res.json(pharmacyService.fhirByToken(req.params.token))
})
router.post('/rx/:token/dispense', (req, res) => res.json(pharmacyService.dispense(req, req.params.token, req.body)))

// v2.7: a pharmacy's photo of a medicine box (not patient data)
router.get('/drug-photo/:key', (req, res) => {
  const p = require('../../services/pharmacyOrderService').photo(req.params.key)
  res.set('Content-Type', p.mime)
  res.set('Cache-Control', 'public, max-age=300')
  res.set('X-Content-Type-Options', 'nosniff')
  res.send(p.buffer)
})
// v2.7: queue status from the QR code (numbers and doctor only, no names)
router.get('/queue/:code', (req, res) => {
  res.set('Cache-Control', 'no-store')
  res.json(require('../../services/queueService').publicStatus(req.params.code))
})

module.exports = { router, mount: '/public', public: true }
