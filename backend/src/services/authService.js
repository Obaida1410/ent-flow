// =========================================================
// authService.js
// Real login against the users table.
//
// - Passwords are hashed with bcrypt (cost from config) and never
//   returned to the frontend.
// - Login returns a short-lived access token (JWT, 15 min by default)
//   and sets a long-lived refresh token in an httpOnly cookie. Only a
//   SHA-256 hash of the refresh token is stored (sessions table), so a
//   stolen database cannot be used to sign in.
// - Refresh tokens are rotated on every use; logout revokes them.
// - After 5 wrong passwords the account is locked for 15 minutes.
// - Error messages never reveal whether a username exists.
// =========================================================
const crypto = require('crypto')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const config = require('../config')
const database = require('../db/database')
const audit = require('./auditService')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')
const { HttpError, badRequest, unauthorized } = require('../utils/errors')
const { ROLE_LABELS } = require('../auth/permissions')

const GENERIC_LOGIN_ERROR = 'Incorrect username or password'

// A real hash of a random password: comparing against it when the user
// does not exist keeps the response time the same either way.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10)

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex')

function hashPassword(password) {
  return bcrypt.hashSync(password, config.auth.bcryptRounds)
}

function checkPasswordStrength(password) {
  if (typeof password !== 'string' || password.length < config.auth.minPasswordLength) {
    throw badRequest(`Password must be at least ${config.auth.minPasswordLength} characters`)
  }
  if (password.length > 128) throw badRequest('Password is too long')
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw badRequest('Password must contain letters and numbers')
  }
}

// What the frontend may know about a user. Never includes the hash.
function publicUser(user) {
  if (!user) return null
  const linked = database.all(
    `SELECT pa.patient_id AS id, pa.relation, p.full_name AS name, p.is_child AS isChild
       FROM patient_access pa JOIN patients p ON p.id = pa.patient_id WHERE pa.user_id = ?`, user.id)
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    phone: user.phone,
    fullName: user.full_name,
    title: user.title || ROLE_LABELS[user.role],
    role: user.role,
    roleLabel: ROLE_LABELS[user.role],
    isActive: Boolean(user.is_active),
    mustChangePassword: Boolean(user.must_change_password),
    lastLoginAt: user.last_login_at,
    createdAt: user.created_at,
    patients: linked.map((p) => ({ ...p, isChild: Boolean(p.isChild) })),
  }
}

function signAccessToken(user, sessionId) {
  return jwt.sign(
    { sub: user.id, role: user.role, sid: sessionId },
    config.auth.jwtSecret,
    { expiresIn: `${config.auth.accessTokenMinutes}m`, issuer: 'ent-flow' },
  )
}

function verifyAccessToken(token) {
  return jwt.verify(token, config.auth.jwtSecret, { issuer: 'ent-flow' })
}

function createSession(user, req) {
  const refreshToken = crypto.randomBytes(48).toString('base64url')
  const session = {
    id: nextId('sessions'),
    user_id: user.id,
    refresh_token_hash: sha256(refreshToken),
    created_at: now(),
    expires_at: new Date(Date.now() + config.auth.refreshTokenDays * 86400000).toISOString(),
    last_used_at: now(),
    user_agent: (req.get && req.get('user-agent')) || null,
    ip_address: req.ip || null,
  }
  database.insert('sessions', session)
  return { session, refreshToken }
}

function findUserForLogin(identifier) {
  const found = database.one(
    'SELECT * FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE OR phone = ?',
    identifier, identifier, identifier,
  )
  if (found) return found
  // v2.6: a phone number typed in any common form (010..., +20 10 ..., 0020...)
  let phone = null
  try { phone = require('../utils/validate').egyptMobile(identifier) } catch { return null }
  if (!phone) return null
  return database.one('SELECT * FROM users WHERE phone = ? OR username = ?', phone, phone.replace(/\s/g, ''))
}

/** Checks the credentials and opens a session. Throws 401/403/423 on failure. */
function login(req, { identifier, password }) {
  if (!identifier || !password || typeof identifier !== 'string' || typeof password !== 'string') {
    throw badRequest('Username and password are required')
  }
  const user = findUserForLogin(identifier.trim())
  const passwordOk = bcrypt.compareSync(password, user ? user.password_hash : DUMMY_HASH)

  if (!user) {
    audit.record(req, { action: 'LOGIN_FAILURE', result: 'Failure', username: identifier.slice(0, 80), description: 'Unknown account' })
    throw unauthorized(GENERIC_LOGIN_ERROR)
  }

  const actor = { id: user.id, username: user.username, role: user.role }
  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    audit.record(req, { actor, action: 'LOGIN_FAILURE', result: 'Failure', entityType: 'user', entityId: user.id, description: 'Account temporarily locked' })
    throw new HttpError(423, 'Too many failed attempts. Try again later.')
  }

  if (!passwordOk) {
    const failed = user.failed_attempts + 1
    const lock = failed >= config.auth.maxFailedAttempts
    database.update('users', user.id, {
      failed_attempts: lock ? 0 : failed,
      locked_until: lock ? new Date(Date.now() + config.auth.lockMinutes * 60000).toISOString() : user.locked_until,
    })
    audit.record(req, { actor, action: 'LOGIN_FAILURE', result: 'Failure', entityType: 'user', entityId: user.id, description: 'Wrong password' })
    if (lock) audit.record(req, { actor, action: 'ACCOUNT_LOCKED', result: 'Success', entityType: 'user', entityId: user.id, metadata: { minutes: config.auth.lockMinutes } })
    throw unauthorized(GENERIC_LOGIN_ERROR)
  }

  // Inactive accounts are only revealed after a correct password
  if (!user.is_active) {
    audit.record(req, { actor, action: 'LOGIN_FAILURE', result: 'Failure', entityType: 'user', entityId: user.id, description: 'Account is deactivated' })
    throw new HttpError(403, 'This account is deactivated. Contact the clinic administrator.')
  }

  database.update('users', user.id, { failed_attempts: 0, locked_until: null, last_login_at: now() })
  const { session, refreshToken } = createSession(user, req)
  audit.record(req, { actor, action: 'LOGIN_SUCCESS', entityType: 'user', entityId: user.id, metadata: { sessionId: session.id } })
  const fresh = database.one('SELECT * FROM users WHERE id = ?', user.id)
  return { user: publicUser(fresh), accessToken: signAccessToken(fresh, session.id), refreshToken, expiresAt: session.expires_at }
}

/** Exchanges a refresh token for a new access token, rotating the refresh token. */
function refresh(req, refreshToken) {
  if (!refreshToken) throw unauthorized('Session expired. Please sign in again.')
  const session = database.one('SELECT * FROM sessions WHERE refresh_token_hash = ?', sha256(refreshToken))
  if (!session || session.revoked_at || new Date(session.expires_at) <= new Date()) {
    audit.record(req, { action: 'TOKEN_REFRESH_FAILURE', result: 'Failure', entityType: 'session', entityId: session ? session.id : null })
    throw unauthorized('Session expired. Please sign in again.')
  }
  const user = database.one('SELECT * FROM users WHERE id = ?', session.user_id)
  if (!user || !user.is_active) {
    database.update('sessions', session.id, { revoked_at: now() })
    throw unauthorized('Session expired. Please sign in again.')
  }
  const nextToken = crypto.randomBytes(48).toString('base64url')
  database.update('sessions', session.id, { refresh_token_hash: sha256(nextToken), last_used_at: now() })
  return { user: publicUser(user), accessToken: signAccessToken(user, session.id), refreshToken: nextToken, expiresAt: session.expires_at }
}

function logout(req, refreshToken) {
  let sessionId = req.user ? req.user.sessionId : null
  if (refreshToken) {
    const session = database.one('SELECT id FROM sessions WHERE refresh_token_hash = ?', sha256(refreshToken))
    if (session) sessionId = session.id
  }
  if (sessionId) database.run('UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL', now(), sessionId)
  audit.record(req, { action: 'LOGOUT', entityType: 'session', entityId: sessionId })
}

// A session is valid while it exists, is not revoked and has not expired
function isSessionActive(sessionId) {
  const session = database.one('SELECT revoked_at, expires_at FROM sessions WHERE id = ?', sessionId)
  return Boolean(session && !session.revoked_at && new Date(session.expires_at) > new Date())
}

function revokeAllSessions(userId) {
  database.run('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', now(), userId)
}

function changePassword(req, { currentPassword, newPassword }) {
  const user = database.one('SELECT * FROM users WHERE id = ?', req.user.id)
  if (!bcrypt.compareSync(currentPassword || '', user.password_hash)) {
    audit.record(req, { action: 'PASSWORD_CHANGE', result: 'Failure', entityType: 'user', entityId: user.id, description: 'Current password incorrect' })
    throw badRequest('Current password is incorrect')
  }
  checkPasswordStrength(newPassword)
  database.update('users', user.id, { password_hash: hashPassword(newPassword), must_change_password: 0, password_changed_at: now(), updated_at: now() })
  // Sign out every other device
  database.run('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id != ? AND revoked_at IS NULL', now(), user.id, req.user.sessionId)
  audit.record(req, { action: 'PASSWORD_CHANGE', entityType: 'user', entityId: user.id })
}

module.exports = {
  login, refresh, logout, changePassword, hashPassword, checkPasswordStrength,
  verifyAccessToken, isSessionActive, revokeAllSessions, publicUser, GENERIC_LOGIN_ERROR,
}
