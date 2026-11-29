// =========================================================
// routes/admin.js   /api/admin/...   (Clinic Administrator only)
// User management and audit logs (the clinic overview is in modules/40-patient-care.js).
// =========================================================
const express = require('express')
const userService = require('../services/userService')
const audit = require('../services/auditService')
const { requirePermission } = require('../middleware/auth')
const { ROLES, ROLE_LABELS, PERMISSIONS } = require('../auth/permissions')
const { notFound } = require('../utils/errors')

const router = express.Router()

// ---------- Users ----------
router.get('/users', requirePermission('users:read'), (req, res) => res.json(userService.list(req.query)))
router.post('/users', requirePermission('users:write'), (req, res) => res.status(201).json(userService.create(req, req.body)))
router.patch('/users/:id', requirePermission('users:write'), (req, res) => res.json(userService.update(req, req.params.id, req.body)))
router.post('/users/:id/reset-password', requirePermission('users:write'), (req, res) => res.json(userService.resetPassword(req, req.params.id)))
router.get('/roles', requirePermission('users:read'), (req, res) => {
  res.json(ROLES.map((role) => ({ role, label: ROLE_LABELS[role], permissions: PERMISSIONS[role] })))
})

// ---------- Audit logs (read-only: there are no update or delete routes) ----------
router.get('/audit', requirePermission('audit:read'), (req, res) => res.json(audit.list(req.query)))
router.get('/audit/actions', requirePermission('audit:read'), (req, res) => res.json({ actions: audit.actionList(), categories: Object.keys(audit.CATEGORIES) }))
router.get('/audit/export', requirePermission('audit:read'), (req, res) => {
  const csv = audit.toCsv(req.query)
  audit.record(req, { action: 'AUDIT_EXPORT', metadata: { filters: req.query, rows: csv.split('\n').length - 1 } })
  res.set('Content-Type', 'text/csv; charset=utf-8')
  res.set('Content-Disposition', `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`)
  res.send('﻿' + csv)
})
router.get('/audit/:eventId', requirePermission('audit:read'), (req, res) => {
  const event = audit.getById(req.params.eventId)
  if (!event) throw notFound('Audit event')
  res.json(event)
})

// ---------- Overview ----------

module.exports = router
