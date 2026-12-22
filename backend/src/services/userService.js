// =========================================================
// userService.js
// User management for administrators, and patient self-registration.
// Guard rails:
// - An administrator cannot change their own role or deactivate
//   their own account (no self-elevation, no lock-out by accident).
// - Only administrators reach these functions (checked in the routes).
// - Password resets create a one-time temporary password that must be
//   changed at next sign-in; all sessions of that user are ended.
// =========================================================
const crypto = require('crypto')
const database = require('../db/database')
const audit = require('./auditService')
const authService = require('./authService')
const { ROLES } = require('../auth/permissions')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, conflict, forbidden, notFound } = require('../utils/errors')

const USERNAME_PATTERN = /^[a-z0-9._-]{3,40}$/i
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function list(query = {}) {
  const clauses = []
  const params = []
  if (query.search) {
    clauses.push('(username LIKE ? OR full_name LIKE ? OR email LIKE ? OR phone LIKE ?)')
    const like = `%${query.search}%`
    params.push(like, like, like, like)
  }
  if (query.role) { clauses.push('role = ?'); params.push(query.role) }
  if (query.status === 'active') clauses.push('is_active = 1')
  if (query.status === 'inactive') clauses.push('is_active = 0')
  const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : ''
  return database.all(`SELECT * FROM users ${where} ORDER BY created_at DESC`, ...params).map(authService.publicUser)
}

function getById(id) {
  const user = database.one('SELECT * FROM users WHERE id = ?', id)
  if (!user) throw notFound('User')
  return user
}

function assertUnique({ username, email, phone }, exceptId = '') {
  if (username && database.one('SELECT id FROM users WHERE username = ? COLLATE NOCASE AND id != ?', username, exceptId)) throw conflict('Username is already taken')
  if (email && database.one('SELECT id FROM users WHERE email = ? COLLATE NOCASE AND id != ?', email, exceptId)) throw conflict('Email is already registered')
  if (phone && database.one('SELECT id FROM users WHERE phone = ? AND id != ?', phone, exceptId)) throw conflict('Phone number is already registered')
}

function cleanAccountFields(body, { requireAll }) {
  const username = v.text(body, 'username', { required: requireAll, max: 40 })
  if (username && !USERNAME_PATTERN.test(username)) throw badRequest('Username may use letters, numbers, dot, dash and underscore (3 to 40)')
  const email = v.text(body, 'email', { max: 120 })
  if (email && !EMAIL_PATTERN.test(email)) throw badRequest('Email address is not valid')
  return {
    username,
    email: email ? email.toLowerCase() : null,
    phone: v.text(body, 'phone', { max: 30 }),
    full_name: v.text(body, 'fullName', { required: requireAll, max: 120 }),
    title: v.text(body, 'title', { max: 80 }),
    role: v.oneOf(body, 'role', ROLES, { required: requireAll }),
  }
}

function create(req, body) {
  const fields = cleanAccountFields(body, { requireAll: true })
  authService.checkPasswordStrength(body.password)
  assertUnique(fields)
  const user = {
    id: nextId('users'),
    ...fields,
    password_hash: authService.hashPassword(body.password),
    is_active: body.isActive === false ? 0 : 1,
    must_change_password: body.mustChangePassword === false ? 0 : 1,
    created_at: now(),
    updated_at: now(),
    created_by: req.user.id,
  }
  database.transaction(() => {
    database.insert('users', user)
    // A patient account can be linked to the patient record(s) it may see
    for (const link of v.list(body, 'patientLinks', { max: 20 })) linkPatient(user.id, link.patientId, link.relation)
  })
  audit.record(req, { action: 'USER_CREATE', entityType: 'user', entityId: user.id, metadata: { username: user.username, role: user.role } })
  return authService.publicUser(database.one('SELECT * FROM users WHERE id = ?', user.id))
}

function linkPatient(userId, patientId, relation = 'Self') {
  if (!database.one('SELECT id FROM patients WHERE id = ?', patientId)) throw badRequest(`Patient ${patientId} does not exist`)
  database.run('INSERT OR IGNORE INTO patient_access (user_id, patient_id, relation) VALUES (?, ?, ?)', userId, patientId, relation || 'Self')
}

function update(req, id, body) {
  const user = getById(id)
  const fields = cleanAccountFields(body, { requireAll: false })
  const changes = {}
  for (const [key, value] of Object.entries(fields)) if (value !== null && value !== user[key]) changes[key] = value

  const isSelf = id === req.user.id
  if (changes.role && isSelf) {
    audit.record(req, { action: 'PERMISSION_DENIED_SELF_ELEVATION', result: 'Failure', entityType: 'user', entityId: id, metadata: { attemptedRole: changes.role } })
    throw forbidden('You cannot change your own role')
  }
  if (body.isActive === false && isSelf) throw forbidden('You cannot deactivate your own account')
  if (body.isActive !== undefined && Boolean(body.isActive) !== Boolean(user.is_active)) changes.is_active = body.isActive ? 1 : 0

  assertUnique(changes, id)
  if (Object.keys(changes).length === 0 && !body.patientLinks) return authService.publicUser(user)
  changes.updated_at = now()

  database.transaction(() => {
    database.update('users', id, changes)
    if (Array.isArray(body.patientLinks)) {
      database.run('DELETE FROM patient_access WHERE user_id = ?', id)
      for (const link of body.patientLinks) linkPatient(id, link.patientId, link.relation)
    }
  })
  if (changes.is_active === 0) authService.revokeAllSessions(id)

  // Separate, clearly named audit events for the important changes
  if (changes.role) audit.record(req, { action: 'ROLE_CHANGE', entityType: 'user', entityId: id, metadata: { before: user.role, after: changes.role } })
  if (changes.is_active === 1) audit.record(req, { action: 'ACCOUNT_ACTIVATE', entityType: 'user', entityId: id })
  if (changes.is_active === 0) audit.record(req, { action: 'ACCOUNT_DEACTIVATE', entityType: 'user', entityId: id })
  const other = Object.keys(changes).filter((k) => !['role', 'is_active', 'updated_at'].includes(k))
  if (other.length || Array.isArray(body.patientLinks)) {
    audit.record(req, { action: 'USER_UPDATE', entityType: 'user', entityId: id, metadata: { changed: other, patientLinksUpdated: Array.isArray(body.patientLinks) } })
  }
  return authService.publicUser(database.one('SELECT * FROM users WHERE id = ?', id))
}

// Creates a random temporary password, shown once to the administrator
function resetPassword(req, id) {
  const user = getById(id)
  const temporary = 'Tmp-' + crypto.randomBytes(6).toString('base64url') + '7'
  database.update('users', id, {
    password_hash: authService.hashPassword(temporary),
    must_change_password: 1,
    failed_attempts: 0,
    locked_until: null,
    password_changed_at: now(),
    updated_at: now(),
  })
  authService.revokeAllSessions(id)
  audit.record(req, { action: 'PASSWORD_RESET', entityType: 'user', entityId: id, metadata: { username: user.username } })
  return { temporaryPassword: temporary }
}

// Public sign-up from the login page: creates the patient record (and,
// for a child, the guardian details) plus a patient account linked to it.
function registerPatient(req, body, patientService) {
  const phone = v.egyptMobile(body.phone, 'Phone')
  if (!phone) throw badRequest('Phone is required')
  authService.checkPasswordStrength(body.password)
  if (!body.consent) throw badRequest('You must accept the privacy notice and consent terms')
  const isChild = Boolean(body.isChild)
  // The account belongs to the guardian when the profile is for a child
  const accountPhone = isChild ? v.egyptMobile(body.guardianPhone, 'Guardian phone') : phone
  if (!accountPhone) throw badRequest('Guardian phone is required')
  const existing = database.one('SELECT id FROM users WHERE phone = ? OR username = ?', accountPhone, accountPhone)
  // Same generic answer whether or not the phone exists, to avoid account discovery
  if (existing) throw conflict('This phone number cannot be used. Sign in, or ask the reception desk for help.')

  return database.transaction(() => {
    const patient = patientService.create(req, { ...body, phone, ...(isChild ? { guardianPhone: accountPhone } : {}), consentAt: now() }, { selfRegistered: true })
    const user = {
      id: nextId('users'),
      username: accountPhone.replace(/\s/g, ''),
      email: null,
      phone: accountPhone,
      password_hash: authService.hashPassword(body.password),
      full_name: isChild ? v.text(body, 'guardianName', { required: true, max: 120 }) : patient.fullName,
      title: isChild ? 'Parent / guardian' : 'Patient',
      role: 'patient',
      is_active: 1,
      must_change_password: 0,
      created_at: now(),
      updated_at: now(),
      created_by: null,
    }
    database.insert('users', user)
    linkPatient(user.id, patient.id, isChild ? (body.guardianRelation || 'Parent') : 'Self')
    // v2.7: the medical history is filled once, at sign-up (with the consent).
    // It waits for the doctor to confirm it, like every patient intake.
    const history = body.history && typeof body.history === 'object' && !Array.isArray(body.history) ? body.history : null
    if (history) {
      const answers = { consent: true, source: 'Sign-up', allergies: Array.isArray(history.allergies) ? history.allergies.slice(0, 30) : [], history: history.history && typeof history.history === 'object' ? history.history : {}, medicines: Array.isArray(history.medicines) ? history.medicines.slice(0, 40).map(String) : [], newInfo: typeof history.newInfo === 'string' ? history.newInfo.slice(0, 2000) : '' }
      const json = JSON.stringify(answers)
      if (json.length > 20000) throw badRequest('Medical history is too long')
      database.insert('intakes', { id: nextId('intakes'), patient_id: patient.id, answers: json, status: 'Submitted', submitted_by: user.id, created_at: now() })
    }
    audit.record(req, { actor: { id: user.id, username: user.username, role: 'patient' }, action: 'PATIENT_SELF_REGISTER', entityType: 'patient', entityId: patient.id, metadata: { isChild, historyAtSignUp: Boolean(history) } })
    return { patientId: patient.id, username: user.username }
  })
}

module.exports = { list, create, update, resetPassword, registerPatient, linkPatient }
