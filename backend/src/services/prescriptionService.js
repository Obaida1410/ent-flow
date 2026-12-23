// =========================================================
// prescriptionService.js
// Prescriptions with any number of lines. Drug names come from the
// catalog, openFDA, or are typed freely; every line is checked before
// saving. "Blocking" problems stop the save; "warnings" are shown but
// the doctor decides.
// =========================================================
const database = require('../db/database')
const audit = require('./auditService')
const optionService = require('./optionService')
const notifications = require('./notificationService')
const patientService = require('./patientService')
const { findDrug, ALLERGY_CLASS_RULES } = require('../reference/catalog')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, notFound } = require('../utils/errors')

function cleanItems(items) {
  if (!Array.isArray(items) || items.length === 0) throw badRequest('Add at least one medicine')
  if (items.length > 30) throw badRequest('Too many medicines')
  return items.map((item, index) => ({
    position: index + 1,
    drug: v.text(item, 'drug', { required: true, max: 200 }),
    dose: v.text(item, 'dose', { max: 80 }),
    route: v.text(item, 'route', { max: 60 }),
    frequency: v.text(item, 'frequency', { max: 80 }),
    duration: v.text(item, 'duration', { max: 60 }),
    instructions: v.text(item, 'instructions', { max: 300 }),
  }))
}

/**
 * Safety checks for a list of prescription lines and a patient.
 * Returns { blocking: [...], warnings: [...], checks: [...] } where checks
 * is one row per check for the safety panel.
 */
function check(patientId, items, weightKg = null) {
  const patient = patientService.getRow(patientId)
  const allergies = patientService.listAllergies(patientId)
  const age = patient.date_of_birth ? Math.floor((Date.now() - new Date(patient.date_of_birth)) / 31557600000) : null
  const isChild = Boolean(patient.is_child) || (age !== null && age < 18)
  const weight = weightKg || patient.weight_kg
  const blocking = []
  const warnings = []

  // Allergies: same class blocks, related class warns
  for (const item of items) {
    const drug = findDrug(item.drug)
    for (const allergy of allergies) {
      const direct = item.drug.toLowerCase().includes(allergy.substance.toLowerCase())
      const rule = ALLERGY_CLASS_RULES.find((r) => r.allergen.test(allergy.substance))
      if (direct || (drug && rule && rule.blocks.includes(drug.class))) blocking.push(`${item.drug}: patient is allergic to ${allergy.substance}`)
      else if (drug && rule && rule.cautions.includes(drug.class)) warnings.push(`${item.drug}: cross-reactivity possible with ${allergy.substance} allergy`)
    }
  }

  // Duplicates: same drug twice, or two drugs of the same class
  const seenNames = new Set()
  const seenClasses = {}
  for (const item of items) {
    const key = item.drug.toLowerCase()
    if (seenNames.has(key)) blocking.push(`${item.drug} is added twice`)
    seenNames.add(key)
    const drug = findDrug(item.drug)
    if (drug && !['saline'].includes(drug.class)) {
      if (seenClasses[drug.class] && seenClasses[drug.class] !== key) warnings.push(`Two drugs of the same class (${drug.class})`)
      seenClasses[drug.class] = key
    }
  }

  // Missing dose / frequency
  const missingDose = items.filter((i) => !i.dose)
  if (missingDose.length) blocking.push(`${missingDose.length} line(s) without a dose`)
  const missingFrequency = items.filter((i) => !i.frequency)
  if (missingFrequency.length) warnings.push(`${missingFrequency.length} line(s) without a frequency`)

  // Children: weight is required; codeine is contraindicated under 12
  if (isChild && !weight) blocking.push('Weight is required for a child prescription')
  // Consistency check (Lecture 4, data validation): a weight that does not fit the age is probably a typing error
  if (weight && age !== null && ((age >= 16 && (weight < 30 || weight > 250)) || (age < 16 && weight > 20 + age * 8))) {
    warnings.push(`Weight ${weight} kg looks unusual for age ${age}: please check it`)
  }
  for (const item of items) {
    const drug = findDrug(item.drug)
    if (age !== null && age < 12 && (/codeine/i.test(item.drug) || (drug && drug.restriction === 'codeine-under-12'))) {
      blocking.push(`${item.drug}: codeine must not be given to children under 12 (AAO-HNS 2019)`)
    }
    const days = /(\d+)\s*day/.exec(item.duration || '')
    if (drug && drug.maxDays && days && Number(days[1]) > drug.maxDays) {
      warnings.push(`${item.drug}: decongestant use longer than ${drug.maxDays} days risks rebound congestion`)
    }
  }

  const unique = (list) => [...new Set(list)]
  const result = { blocking: unique(blocking), warnings: unique(warnings) }
  result.checks = [
    { label: 'Allergies', ok: !result.blocking.some((b) => b.includes('allergic')), detail: allergies.length ? allergies.map((a) => a.substance).join(', ') : 'No known drug allergies' },
    { label: 'Duplicates', ok: !result.blocking.some((b) => b.includes('twice')), detail: result.warnings.find((w) => w.includes('same class')) || 'No same drug or class' },
    { label: 'Child dose', ok: !(isChild && !weight) && !result.blocking.some((b) => b.includes('codeine')), detail: isChild ? (weight ? `Weight ${weight} kg recorded` : 'Weight missing') : 'Adult patient' },
    { label: 'Completeness', ok: missingDose.length === 0, detail: missingDose.length ? `${missingDose.length} line(s) without a dose` : 'Every line has a dose' },
  ]
  return result
}

const drugInfo = require('../reference/drugInfo')
let photoCache = { at: 0, keys: new Set() }
function photoKeys() {
  if (Date.now() - photoCache.at > 5000) photoCache = { at: Date.now(), keys: new Set(database.all('SELECT drug_key FROM drug_photos').map((r) => r.drug_key)) }
  return photoCache.keys
}

function toApi(row) {
  if (!row) return null
  const items = database.all('SELECT * FROM prescription_items WHERE prescription_id = ? ORDER BY position', row.id)
    .map((i) => ({ id: i.id, drug: i.drug, dose: i.dose, route: i.route, frequency: i.frequency, duration: i.duration, instructions: i.instructions, info: drugInfo.info(i.drug, { route: i.route, photoKeys: photoKeys() }) }))
  // v2.7: where the pharmacy order is now
  const order = database.one('SELECT o.id, o.status, o.fulfilment, o.total_egp, o.updated_at, COALESCE(u.title, u.full_name) AS pharmacy FROM pharmacy_orders o LEFT JOIN users u ON u.id = o.pharmacy_user_id WHERE o.prescription_id = ? ORDER BY o.created_at DESC LIMIT 1', row.id)
  return {
    id: row.id, patientId: row.patient_id, visitId: row.visit_id, doctorId: row.doctor_id, doctorName: row.doctor_name, patientName: row.patient_name,
    issuedAt: row.issued_at, weightKg: row.weight_kg, advice: database.parseJson(row.advice, []), status: row.status, items,
    verifyToken: row.verify_token, sentTo: row.sent_name || null, sentAt: row.sent_at || null,
    dispensedAt: row.dispensed_at || null, dispensedBy: row.dispensed_by || null, dispensedPharmacy: row.dispensed_pharmacy || null,
    pharmacyOrder: order ? { id: order.id, status: order.status, fulfilment: order.fulfilment, total: order.total_egp, pharmacy: order.pharmacy, updatedAt: order.updated_at } : null,
  }
}

const SELECT = 'SELECT r.*, u.full_name AS doctor_name, p.full_name AS patient_name, COALESCE(s.title, s.full_name) AS sent_name FROM prescriptions r LEFT JOIN users u ON u.id = r.doctor_id JOIN patients p ON p.id = r.patient_id LEFT JOIN users s ON s.id = r.sent_to_user'

function getById(id) {
  const row = database.one(`${SELECT} WHERE r.id = ?`, id)
  if (!row) throw notFound('Prescription')
  return toApi(row)
}

function list(query = {}) {
  const clauses = []
  const params = []
  if (query.patientId) { clauses.push('r.patient_id = ?'); params.push(query.patientId) }
  if (query.patientIds) { clauses.push(`r.patient_id IN (${query.patientIds.map(() => '?').join(',') || "''"})`); params.push(...query.patientIds) }
  const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : ''
  return database.all(`${SELECT} ${where} ORDER BY r.issued_at DESC LIMIT 200`, ...params).map(toApi)
}

function writeItems(prescriptionId, items) {
  database.run('DELETE FROM prescription_items WHERE prescription_id = ?', prescriptionId)
  for (const item of items) database.insert('prescription_items', { id: nextId('prescription_items'), prescription_id: prescriptionId, ...item })
  for (const item of items) {
    optionService.remember('drugs', item.drug)
    for (const field of ['dose', 'route', 'frequency', 'duration', 'instructions']) optionService.remember(field, item[field])
  }
}

function create(req, body) {
  const patientId = v.text(body, 'patientId', { required: true, max: 20 })
  const items = cleanItems(body.items)
  const weightKg = v.number(body, 'weightKg', { min: 0.5, max: 400 })
  const result = check(patientId, items, weightKg)
  if (result.blocking.length) throw badRequest('Prescription has blocking safety problems', result)
  const advice = v.list(body, 'advice', { max: 20 }).map(String)
  const row = {
    id: nextId('prescriptions'), patient_id: patientId, visit_id: v.text(body, 'visitId', { max: 20 }), doctor_id: req.user.id,
    issued_at: now(), weight_kg: weightKg, advice, status: 'Active', created_at: now(), updated_at: now(),
    verify_token: require('./pharmacyService').newToken(),
  }
  database.transaction(() => {
    database.insert('prescriptions', row)
    writeItems(row.id, items)
    if (weightKg) database.update('patients', patientId, { weight_kg: weightKg })
  })
  audit.record(req, { action: 'PRESCRIPTION_CREATE', entityType: 'prescription', entityId: row.id, metadata: { patientId, lines: items.length, warnings: result.warnings.length } })
  notifications.sendToPatient(patientId, { title: 'New prescription', body: 'A new prescription is available in My health.', linkPage: 'home', entityId: row.id })
  return getById(row.id)
}

function update(req, id, body) {
  const existing = getById(id)
  const items = cleanItems(body.items)
  const weightKg = v.number(body, 'weightKg', { min: 0.5, max: 400 }) ?? existing.weightKg
  const result = check(existing.patientId, items, weightKg)
  if (result.blocking.length) throw badRequest('Prescription has blocking safety problems', result)
  database.transaction(() => {
    database.update('prescriptions', id, { weight_kg: weightKg, advice: v.list(body, 'advice', { max: 20 }).map(String), updated_at: now() })
    writeItems(id, items)
  })
  audit.record(req, { action: 'PRESCRIPTION_UPDATE', entityType: 'prescription', entityId: id, metadata: { lines: items.length } })
  return getById(id)
}

module.exports = { check, create, update, getById, list, cleanItems }
