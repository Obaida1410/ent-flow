// Gives every request a correlation id (kept if the client sent a
// sane one). It is returned in the X-Request-Id header and written
// into every audit event created while handling the request.
const crypto = require('crypto')

module.exports = function requestId(req, res, next) {
  const incoming = req.get('x-request-id')
  req.requestId = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID()
  res.set('X-Request-Id', req.requestId)
  next()
}
