// An error with an HTTP status. Services throw these; the error
// handler in app.js turns them into JSON responses.
class HttpError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

const badRequest = (message, details) => new HttpError(400, message, details)
const unauthorized = (message = 'Authentication required') => new HttpError(401, message)
const forbidden = (message = 'You do not have permission to do this') => new HttpError(403, message)
const notFound = (what = 'Record') => new HttpError(404, `${what} not found`)
const conflict = (message) => new HttpError(409, message)
const unavailable = (message) => new HttpError(503, message)

// Wraps an async route so thrown errors reach the error handler
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next)

module.exports = { HttpError, badRequest, unauthorized, forbidden, notFound, conflict, unavailable, asyncRoute }
