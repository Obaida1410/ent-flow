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

// v2.6: Egyptian mobile number. Accepts +20 10 1234 5678, 0020..., 010 1234 5678,
// 01012345678 (spaces / dashes ignored) and returns "+20 10 1234 5678".
// Returns null when empty; throws when it is not a valid mobile number.
function egyptMobile(value, label = 'Phone') {
  if (value === undefined || value === null || String(value).trim() === '') return null
  const digits = String(value).replace(/[\s\-().]/g, '')
  const m = digits.match(/^(?:\+20|0020|20|0)?(1[0125]\d{8})$/)
  if (!m) {
    const { badRequest } = require('./errors')
    throw badRequest(`${label}: enter an Egyptian mobile number, e.g. +20 10 1234 5678 or 010 1234 5678`)
  }
  const n = m[1]
  return `+20 ${n.slice(0, 2)} ${n.slice(2, 6)} ${n.slice(6)}`
}

// v2.6: a person's full name: at least two names, letters only (Arabic or
// Latin), each name 2+ letters; a long Latin name with no vowel is refused
// (catches keyboard mashing such as "hgghfhgfdfdfd").
function personName(value, label = 'Full name') {
  const { badRequest } = require('./errors')
  const text = String(value || '').trim().replace(/\s+/g, ' ')
  if (!text) throw badRequest(`${label} is required`)
  if (text.length > 120) throw badRequest(`${label} is too long`)
  if (!/^[\p{L}][\p{L}\p{M}'.\- ]*$/u.test(text)) throw badRequest(`${label}: use letters only`)
  const parts = text.split(' ').filter((p) => p.replace(/[.'\-]/g, '').length > 0)
  if (parts.length < 2) throw badRequest(`${label}: enter at least a first and a last name`)
  if (parts.some((p) => p.replace(/[.'\-]/g, '').length < 2 && !/^[\u0600-\u06FF]$/.test(p))) throw badRequest(`${label}: each name needs at least 2 letters`)
  if (parts.some((p) => /^[a-z]+$/i.test(p) && p.length >= 4 && !/[aeiouy]/i.test(p))) throw badRequest(`${label} does not look like a real name`)
  return text
}

module.exports.egyptMobile = egyptMobile
module.exports.personName = personName
