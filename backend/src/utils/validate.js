// Tiny validation helpers. Each returns the cleaned value or throws a 400.
const { badRequest } = require('./errors')

const isEmpty = (value) => value === undefined || value === null || value === ''

function text(body, field, { required = false, max = 2000 } = {}) {
  const value = body[field]
  if (isEmpty(value)) {
    if (required) throw badRequest(`${field} is required`)
    return null
  }
  if (typeof value !== 'string') throw badRequest(`${field} must be text`)
  const trimmed = value.trim()
  if (required && !trimmed) throw badRequest(`${field} is required`)
  if (trimmed.length > max) throw badRequest(`${field} is too long (max ${max} characters)`)
  return trimmed || null
}

function oneOf(body, field, allowed, { required = false } = {}) {
  const value = body[field]
  if (isEmpty(value)) {
    if (required) throw badRequest(`${field} is required`)
    return null
  }
  if (!allowed.includes(value)) throw badRequest(`${field} must be one of: ${allowed.join(', ')}`)
  return value
}

function number(body, field, { required = false, min = -Infinity, max = Infinity } = {}) {
  const value = body[field]
  if (isEmpty(value)) {
    if (required) throw badRequest(`${field} is required`)
    return null
  }
  const n = Number(value)
  if (!Number.isFinite(n) || n < min || n > max) throw badRequest(`${field} must be a number between ${min} and ${max}`)
  return n
}

function object(body, field, { required = false } = {}) {
  const value = body[field]
  if (value === undefined || value === null) {
    if (required) throw badRequest(`${field} is required`)
    return null
  }
  if (typeof value !== 'object' || Array.isArray(value)) throw badRequest(`${field} must be an object`)
  return value
}

function list(body, field, { required = false, max = 200 } = {}) {
  const value = body[field]
  if (value === undefined || value === null) {
    if (required) throw badRequest(`${field} is required`)
    return []
  }
  if (!Array.isArray(value)) throw badRequest(`${field} must be a list`)
  if (value.length > max) throw badRequest(`${field} has too many items`)
  return value
}

// Only keep the keys that are allowed (used for partial updates)
function pick(body, keys) {
  const out = {}
  for (const key of keys) if (Object.prototype.hasOwnProperty.call(body, key)) out[key] = body[key]
  return out
}

module.exports = { text, oneOf, number, object, list, pick }
