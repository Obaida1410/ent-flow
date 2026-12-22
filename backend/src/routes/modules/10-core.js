// =========================================================
// routes/modules/10-core.js            (Member 1: platform & core data)
// Shared routes every part of the system needs: dropdown options,
// reference lists, doctors list, notifications, service status and the
// patient core (demographics, medical history, allergies, medicines).
// =========================================================
const express = require('express')
const rateLimit = require('express-rate-limit')
const optionService = require('../../services/optionService')
const notifications = require('../../services/notificationService')
const patientService = require('../../services/patientService')
const aiService = require('../../services/aiService')
const database = require('../../db/database')
const { requirePermission: need } = require('../../middleware/auth')
const { SHEET_SECTIONS } = require('../../reference/sheetSchema')
const { OPTIONS } = require('../../reference/options')
const { DIAGNOSES } = require('../../reference/catalog')
const settingsService = require('../../services/settingsService')
const suggestService = require('../../services/suggestService')
const { can } = require('../../auth/permissions')
const { asyncRoute } = require('../../utils/errors')

const router = express.Router()

// ---------- Dropdown options and reference data ----------
router.get('/options/:field', need('options:read'), (req, res) => res.json(optionService.suggestions(req.params.field, req.query.q, Number(req.query.limit) || 30)))
router.post('/options/:field', need('options:read'), (req, res) => {
  optionService.remember(req.params.field, req.body.value)
  res.json({ ok: true })
})
// AI autocomplete while typing (per user: at most 90 requests a minute)
const suggestLimiter = rateLimit({ windowMs: 60000, limit: 90, keyGenerator: (req) => req.user.id, standardHeaders: 'draft-7', legacyHeaders: false, message: { suggestions: [], error: 'Too many suggestions requested' } })
router.post('/ai/suggest', need('options:read'), suggestLimiter, asyncRoute(async (req, res) => res.json(await suggestService.suggest(req.body))))

router.get('/reference/sheet', need('options:read'), (req, res) => res.json({ sections: SHEET_SECTIONS }))
router.get('/reference/lists', need('options:read'), (req, res) => res.json({ options: OPTIONS, diagnoses: DIAGNOSES }))
// v2.7: version and date of every reference source
router.get('/reference/sources', need('options:read'), (req, res) => res.json(require('../../reference/sources').list({ ai: aiService.status(), consentVersion: require('../../services/consentService').VERSION })))
router.get('/doctors', need('appointments:read'), (req, res) => res.json(database.all("SELECT id, full_name AS fullName, title FROM users WHERE role = 'doctor' AND is_active = 1 ORDER BY full_name")))

// ---------- Notifications ----------
router.get('/notifications', need('notifications:read'), (req, res) => res.json(notifications.listFor(req.user, { unreadOnly: req.query.unread === 'true' })))
router.post('/notifications/read', need('notifications:read'), (req, res) => {
  notifications.markRead(req.user, Array.isArray(req.body.ids) ? req.body.ids.slice(0, 500) : [])
  res.json({ ok: true })
})

// ---------- Which external services are configured (no secrets) ----------
router.get('/status/services', (req, res) => {
  let drugs = null
  try { drugs = require('../../services/drugService').status() } catch { /* the prescriptions module is not installed yet */ }
  res.json({ ai: aiService.status(), transcription: { engine: 'Browser speech recognition (Web Speech API)' }, drugs, ocr: { engine: 'Tesseract.js 5 (local)', handwriting: aiService.isEnabled() ? 'Gemma 4 vision' : 'Tesseract fallback' } })
})

// ---------- Patients (core) ----------
router.get('/patients', need('patients:read'), (req, res) => {
  // v2.6: only roles that may archive (reception) can list archived patients
  if (req.query.archived === 'only' && !can(req.user.role, 'patients:archive')) return res.status(403).json({ error: 'You do not have permission to do this' })
  res.json(patientService.search(req.query))
})
router.post('/patients', need('patients:write'), (req, res) => res.status(201).json(patientService.create(req, req.body)))
router.get('/patients/:id', need('patients:read'), (req, res) => res.json(patientService.getById(req.params.id)))
router.patch('/patients/:id', need('patients:write'), (req, res) => res.json(patientService.update(req, req.params.id, req.body)))
router.post('/patients/:id/archive', need('patients:archive'), (req, res) => res.json(patientService.archive(req, req.params.id)))
router.post('/patients/:id/restore', need('patients:archive'), (req, res) => res.json(patientService.restore(req, req.params.id)))
router.get('/patients/:id/history', need('history:read'), (req, res) => res.json(patientService.getHistory(req.params.id)))
router.put('/patients/:id/history', need('history:write'), (req, res) => res.json(patientService.saveHistory(req, req.params.id, req.body.data || {})))
router.post('/patients/:id/allergies', need('history:write'), (req, res) => res.status(201).json(patientService.addAllergy(req, req.params.id, req.body)))
router.delete('/patients/:id/allergies/:allergyId', need('history:write'), (req, res) => res.json(patientService.removeAllergy(req, req.params.id, req.params.allergyId)))
router.post('/patients/:id/medications', need('history:write'), (req, res) => res.status(201).json(patientService.addMedication(req, req.params.id, req.body)))
router.patch('/patients/:id/medications/:medicationId', need('history:write'), (req, res) => res.json(patientService.updateMedication(req, req.params.id, req.params.medicationId, req.body)))

// ---------- v2.6: clinic settings (hours and supplier) ----------
// Everyone signed in reads the hours (booking screens use them); the admin changes them.
router.get('/settings/clinic', need('options:read'), (req, res) => res.json({ hours: settingsService.get('hours'), supplier: req.user.role === 'admin' ? settingsService.get('supplier') : undefined }))
router.put('/settings/hours', need('settings:write'), (req, res) => res.json(settingsService.setHours(req, req.body)))
router.put('/settings/supplier', need('settings:write'), (req, res) => res.json(settingsService.setSupplier(req, req.body)))

// ---------- v2.6: alerts the user has seen / acknowledged (on every device) ----------
router.get('/alerts/state', need('notifications:read'), (req, res) => res.json(notifications.alertStates(req.user.id)))
router.post('/alerts/state', need('notifications:read'), (req, res) => res.json(notifications.setAlertStates(req, req.body)))

module.exports = { router }
