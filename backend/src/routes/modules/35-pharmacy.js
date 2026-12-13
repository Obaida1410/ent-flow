// =========================================================
// routes/modules/35-pharmacy.js        (Member 3: consultation & prescriptions)
// v2.6: the partner pharmacist's screen. Prescriptions sent by patients
// from the app, or opened from the QR code, are checked and marked as
// dispensed (once only). The public QR page is in 36-pharmacy-public.js.
// =========================================================
const express = require('express')
const pharmacyService = require('../../services/pharmacyService')
const { requirePermission: need } = require('../../middleware/auth')

const router = express.Router()

router.get('/pharmacy/inbox', need('rx:verify'), (req, res) => res.json(pharmacyService.inbox(req.user.id)))
router.get('/pharmacy/rx/:token', need('rx:verify'), (req, res) => res.json(pharmacyService.publicView(req.params.token)))
router.post('/pharmacy/rx/:token/dispense', need('rx:dispense'), (req, res) => res.json(pharmacyService.dispense(req, req.params.token, req.body, { pharmacistUser: req.user })))

module.exports = { router }
