// =========================================================
// app.js
// Builds the Express application (without starting it, so tests can
// run it on a random port).
//
//   /api/auth/...   sign in, refresh, sign out (public or own session)
//   everything else under /api needs a valid access token
//   /api/admin/...  administrator pages
//   /api/me/...     patient / parent app (routes/modules/41-me.js)
//   /api/...        feature modules in routes/modules/ (one per team member)
// =========================================================
const fs = require('fs')
const path = require('path')
const express = require('express')
const helmet = require('helmet')
const cookieParser = require('cookie-parser')
const multer = require('multer')
const config = require('./config')
const requestId = require('./middleware/requestId')
const { authenticate } = require('./middleware/auth')
const { HttpError } = require('./utils/errors')

function createApp() {
  const app = express()
  app.disable('x-powered-by')
  // Behind a hosting proxy (Railway, Render, Fly...) set TRUST_PROXY=1 so the
  // login rate limit sees the real client address
  app.set('trust proxy', config.trustProxy)
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }))
  app.use(requestId)
  app.use(express.json({ limit: '2mb' }))
  app.use(cookieParser())

  // v2.7: live updates (which areas changed, no data)
  const changeFeed = require('./services/changeFeed')
  app.use('/api', changeFeed.middleware)

  app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }))
  app.use('/api/auth', require('./routes/auth'))

  // Public modules first (no sign-in)
  for (const file of fs.readdirSync(path.join(__dirname, 'routes', 'modules')).filter((f) => f.endsWith('.js')).sort()) {
    const mod = require(path.join(__dirname, 'routes', 'modules', file))
    if (mod.public) app.use('/api' + (mod.mount || ''), mod.router)
  }

  // Everything below requires a signed-in user
  app.use('/api', authenticate)
  app.get('/api/sync', (req, res) => { res.set('Cache-Control', 'no-store'); res.json(changeFeed.since(req.query.since)) })
  app.use('/api/admin', require('./routes/admin'))

  // Feature modules: every file in routes/modules adds the routes of one
  // part of the system (one team member each). A module exports
  //   { router, mount? }   and is mounted at /api + mount.
  // New modules are picked up automatically, so merging a part never
  // needs a change in this file.
  // v2.6: a module that exports { public: true } is reachable without
  // signing in (for example the pharmacy check behind a prescription QR
  // code) and is mounted before the authentication check below.
  const modulesDir = path.join(__dirname, 'routes', 'modules')
  const modules = fs.readdirSync(modulesDir).filter((f) => f.endsWith('.js')).sort().map((file) => require(path.join(modulesDir, file)))
  for (const mod of modules.filter((m) => !m.public)) app.use('/api' + (mod.mount || ''), mod.router)
  app.use('/api', (req, res, next) => next(new HttpError(404, 'Route not found')))

  // In production the backend also serves the built frontend
  if (fs.existsSync(config.paths.frontendBuild)) {
    app.use(express.static(config.paths.frontendBuild))
    app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(config.paths.frontendBuild, 'index.html')))
  }

  // Errors become JSON: { error, details? }
  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    if (error instanceof HttpError) {
      return res.status(error.status).json({ error: error.message, details: error.details })
    }
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'The file is too large' : error.message })
    }
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body is not valid JSON' })
    if (/UNIQUE constraint failed/.test(error.message || '')) return res.status(409).json({ error: 'This record already exists' })
    if (/FOREIGN KEY constraint failed/.test(error.message || '')) return res.status(400).json({ error: 'A linked record does not exist' })
    console.error(`[${req.requestId}]`, error)
    res.status(500).json({ error: 'Something went wrong on the server', requestId: req.requestId })
  })

  return app
}

module.exports = { createApp }
