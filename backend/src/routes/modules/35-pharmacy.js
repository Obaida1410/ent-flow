// =========================================================
// routes/modules/35-pharmacy.js        (Member 3: consultation & prescriptions)
// v2.6: the partner pharmacist's screen. Prescriptions sent by patients
// from the app, or opened from the QR code, are checked and marked as
// dispensed (once only). The public QR page is in 36-pharmacy-public.js.
// v2.7: a prescription sent to a pharmacy becomes an order with a status
// (pharmacyOrderService.js). The pharmacy also keeps its profile and photos.
// =========================================================
const express = require('express')
const pharmacyService = require('../../services/pharmacyService')
const pharmacyOrders = require('../../services/pharmacyOrderService')
const { requirePermission: need } = require('../../middleware/auth')

const router = express.Router()

router.get('/pharmacy/inbox', need('rx:verify'), (req, res) => res.json(pharmacyService.inbox(req.user.id)))
router.get('/pharmacy/rx/:token', need('rx:verify'), (req, res) => res.json(pharmacyService.publicView(req.params.token)))
router.post('/pharmacy/rx/:token/dispense', need('rx:dispense'), (req, res) => res.json(pharmacyService.dispense(req, req.params.token, req.body, { pharmacistUser: req.user })))

// ---------- v2.7: pharmacy orders, profile and medicine photos (pharmacist) ----------
router.get('/pharmacy/orders', need('rx:dispense'), (req, res) => res.json(pharmacyOrders.listForPharmacy(req.user.id, { status: req.query.status })))
router.patch('/pharmacy/orders/:id', need('rx:dispense'), (req, res) => res.json(pharmacyOrders.update(req, req.params.id, req.body || {})))
router.get('/pharmacy/profile', need('rx:dispense'), (req, res) => res.json(pharmacyService.getProfile(req.user.id)))
router.put('/pharmacy/profile', need('rx:dispense'), (req, res) => res.json(pharmacyService.saveProfile(req, req.body || {})))
router.post('/pharmacy/drug-photos', need('rx:dispense'), (req, res) => res.json(pharmacyOrders.setPhoto(req, req.body || {})))
router.delete('/pharmacy/drug-photos', need('rx:dispense'), (req, res) => res.json(pharmacyOrders.removePhoto(req, String(req.query.drug || ''))))
// Form, strength and picture of medicines (names separated by |)
router.get('/drugs/info', need('options:read'), (req, res) => res.json(pharmacyOrders.infoFor(String(req.query.names || '').split('|').filter(Boolean))))

// ---------- v2.7: the clinic sends a prescription to a pharmacy and follows the order ----------
router.get('/pharmacies', need('prescriptions:read'), (req, res) => res.json(pharmacyService.partnerList()))
router.post('/prescriptions/:id/pharmacy-order', need('prescriptions:write'), (req, res) => res.status(201).json(pharmacyOrders.create(req, req.params.id, req.body || {})))
router.get('/prescriptions/:id/pharmacy-order', need('prescriptions:read'), (req, res) => res.json({ order: pharmacyOrders.latestFor(req.params.id) }))
router.post('/pharmacy-orders/:id/cancel', need('prescriptions:write'), (req, res) => res.json(pharmacyOrders.cancel(req, req.params.id, req.body && req.body.reason)))

module.exports = { router }
