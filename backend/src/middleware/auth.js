// =========================================================
// middleware/auth.js
// authenticate      reads "Authorization: Bearer <token>", checks the
//                   token, that the session is still open and that the
//                   account is still active. Sets req.user.
// requirePermission refuses (403) when the role lacks a permission,
//                   and writes an ACCESS_DENIED audit event.
// assertPatientAccess makes sure a patient account only reaches the
//                   records it is linked to.
// =========================================================
const database = require('../db/database')
const authService = require('../services/authService')
const audit = require('../services/auditService')
const { can } = require('../auth/permissions')
const { unauthorized, forbidden } = require('../utils/errors')

function authenticate(req, res, next) {
  const header = req.get('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return next(unauthorized())

  let payload
  try {
    payload = authService.verifyAccessToken(token)
  } catch (error) {
    return next(unauthorized(error.name === 'TokenExpiredError' ? 'Session expired' : 'Invalid session'))
  }

  if (!authService.isSessionActive(payload.sid)) return next(unauthorized('Session ended. Please sign in again.'))

  const user = database.one('SELECT id, username, full_name, role, is_active FROM users WHERE id = ?', payload.sub)
  if (!user || !user.is_active) return next(unauthorized('Account is not active'))

  req.user = { id: user.id, username: user.username, fullName: user.full_name, role: user.role, sessionId: payload.sid }
  next()
}

function requirePermission(...permissions) {
  return (req, res, next) => {
    if (!req.user) return next(unauthorized())
    if (permissions.some((p) => can(req.user.role, p))) return next()
    audit.record(req, {
      action: 'ACCESS_DENIED',
      result: 'Failure',
      description: `${req.method} ${req.baseUrl}${req.path}`,
      metadata: { needed: permissions },
    })
    next(forbidden())
  }
}

// Patient ids a patient account may open (itself and linked children)
function allowedPatientIds(user) {
  return database.all('SELECT patient_id FROM patient_access WHERE user_id = ?', user.id).map((r) => r.patient_id)
}

// Throws 403 when a patient account tries to reach another patient's record
function assertPatientAccess(req, patientId) {
  if (req.user.role !== 'patient') return
  if (!allowedPatientIds(req.user).includes(patientId)) {
    audit.record(req, { action: 'ACCESS_DENIED', result: 'Failure', entityType: 'patient', entityId: patientId, description: 'Patient account tried to open another record' })
    throw forbidden('You can only open your own records')
  }
}

module.exports = { authenticate, requirePermission, assertPatientAccess, allowedPatientIds }
