// =========================================================
// changeFeed.js  (v2.7: "update the info everywhere")
// Every successful change (POST/PUT/PATCH/DELETE) bumps a version number
// and remembers which area changed and which browser tab made it. Open
// screens ask GET /api/sync?since=<version> every few seconds and
// reload their data when another user or tab changed something.
// Only area names travel here, never patient data.
// =========================================================
const MAX = 300
let version = 0
const changes = [] // { v, topic, client, at }
const startedAt = Date.now()

// /api/pharmacy/orders/PHO-1/status -> pharmacy ; /api/me/patients/.. -> patients
function topicOf(path) {
  const parts = String(path).split('?')[0].split('/').filter(Boolean) // ['api', ...]
  let i = 1
  if (parts[i] === 'me' || parts[i] === 'public' || parts[i] === 'admin') i++
  return (parts[i] || 'other').toLowerCase()
}

function bump(path, client) {
  version += 1
  changes.push({ v: version, topic: topicOf(path), client: client ? String(client).slice(0, 40) : null, at: Date.now() })
  if (changes.length > MAX) changes.splice(0, changes.length - MAX)
  return version
}

function since(v) {
  const from = Number(v)
  // After a server restart the client's number is ahead: tell it to reload once
  if (!Number.isFinite(from) || from > version) return { version, epoch: startedAt, reset: true, changes: [] }
  const oldest = changes.length ? changes[0].v : version + 1
  return { version, epoch: startedAt, reset: from < oldest - 1, changes: changes.filter((c) => c.v > from).map(({ v: n, topic, client }) => ({ v: n, topic, client })) }
}

// Express middleware: record successful changes once the response is sent
function middleware(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    res.on('finish', () => {
      if (res.statusCode < 400 && !req.originalUrl.startsWith('/api/auth') && !req.originalUrl.startsWith('/api/sync')) bump(req.originalUrl, req.get('X-Client-Id'))
    })
  }
  next()
}

module.exports = { bump, since, middleware, topicOf }
