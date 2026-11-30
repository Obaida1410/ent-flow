// =========================================================
// routes/auth.js   /api/auth/...
// The refresh token travels only in an httpOnly, SameSite=Strict cookie
// scoped to /api/auth, so page scripts can never read it.
// =========================================================
const express = require('express')
const rateLimit = require('express-rate-limit')
const config = require('../config')
const authService = require('../services/authService')
const userService = require('../services/userService')
const patientService = require('../services/patientService')
const database = require('../db/database')
const { authenticate } = require('../middleware/auth')
const { asyncRoute } = require('../utils/errors')

const router = express.Router()

// Brute-force protection per IP address (the per-account lockout is in authService)
const loginLimiter = rateLimit({
  windowMs: config.auth.loginWindowMinutes * 60000,
  limit: config.auth.loginMaxPerWindow,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please wait and try again.' },
})
const registerLimiter = rateLimit({ windowMs: 3600000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many registrations from this address. Try later.' } })

const cookieOptions = () => ({
  httpOnly: true,
  secure: config.isProduction,
  sameSite: 'strict',
  path: '/api/auth',
  maxAge: config.auth.refreshTokenDays * 86400000,
})

function sendSession(res, result) {
  res.cookie(config.auth.refreshCookieName, result.refreshToken, cookieOptions())
  res.json({ user: result.user, accessToken: result.accessToken, expiresInSeconds: config.auth.accessTokenMinutes * 60 })
}

router.post('/login', loginLimiter, (req, res) => {
  sendSession(res, authService.login(req, { identifier: req.body.username, password: req.body.password }))
})

router.post('/refresh', (req, res) => {
  try {
    sendSession(res, authService.refresh(req, req.cookies[config.auth.refreshCookieName]))
  } catch (error) {
    res.clearCookie(config.auth.refreshCookieName, { path: '/api/auth' })
    throw error
  }
})

router.post('/logout', (req, res) => {
  // Logout works even with an expired access token: the cookie identifies the session
  const header = req.get('authorization') || ''
  if (header.startsWith('Bearer ')) {
    try {
      const payload = authService.verifyAccessToken(header.slice(7))
      const user = database.one('SELECT id, username, role FROM users WHERE id = ?', payload.sub)
      if (user) req.user = { ...user, sessionId: payload.sid }
    } catch { /* expired or invalid token: rely on the cookie */ }
  }
  authService.logout(req, req.cookies[config.auth.refreshCookieName])
  res.clearCookie(config.auth.refreshCookieName, { path: '/api/auth' })
  res.json({ ok: true })
})

router.get('/me', authenticate, (req, res) => {
  res.json({ user: authService.publicUser(database.one('SELECT * FROM users WHERE id = ?', req.user.id)) })
})

router.post('/change-password', authenticate, (req, res) => {
  authService.changePassword(req, req.body)
  res.json({ ok: true })
})

router.post('/register-patient', registerLimiter, asyncRoute(async (req, res) => {
  const result = userService.registerPatient(req, req.body, patientService)
  res.status(201).json(result)
}))

module.exports = router
