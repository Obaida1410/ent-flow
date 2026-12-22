// =========================================================
// pharmacyService.js   (v2.6)
// Linking prescriptions to pharmacies:
//   1. QR code: every prescription has a random verify token (128 bit).
//      The printed QR opens /rx/<token>: a read-only copy any pharmacy
//      can check without an account, and mark as dispensed (pharmacy and
//      pharmacist name are required and audited). It can be dispensed once.
//   2. FHIR R4: the prescription as a Bundle of MedicationRequest
//      resources, so a pharmacy system can import it.
//   3. Partner pharmacist accounts (role "pharmacist"): the patient can
//      send a prescription to a partner pharmacy from the app; the
//      pharmacist sees it in their list and dispenses it.
// The patient and the doctor are notified when it is dispensed.
// =========================================================
const crypto = require('crypto')
const config = require('../config')
const database = require('../db/database')
const audit = require('./auditService')
const notifications = require('./notificationService')
const { now, ageFrom } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, notFound, conflict } = require('../utils/errors')

const newToken = () => crypto.randomBytes(16).toString('hex')
const VALID_DAYS = 30

function rowByToken(token) {
  if (!/^[0-9a-f]{32}$/.test(String(token || ''))) throw notFound('Prescription')
  const row = database.one(
    `SELECT r.*, u.full_name AS doctor_name, u.title AS doctor_title, p.full_name AS patient_name, p.date_of_birth, p.sex, p.file_no, s.title AS sent_title, s.full_name AS sent_name
       FROM prescriptions r LEFT JOIN users u ON u.id = r.doctor_id JOIN patients p ON p.id = r.patient_id LEFT JOIN users s ON s.id = r.sent_to_user
      WHERE r.verify_token = ?`, token,
  )
  if (!row) throw notFound('Prescription')
  return row
}

function items(prescriptionId) {
  const drugInfo = require('../reference/drugInfo')
  const keys = new Set(database.all('SELECT drug_key FROM drug_photos').map((r) => r.drug_key))
  return database.all('SELECT drug, dose, route, frequency, duration, instructions FROM prescription_items WHERE prescription_id = ? ORDER BY position', prescriptionId)
    .map((i) => ({ ...i, info: drugInfo.info(i.drug, { route: i.route, photoKeys: keys }) }))
}

// What a pharmacy sees: enough to dispense safely, nothing else from the record
function viewOf(row) {
  const ageDays = Math.floor((Date.now() - new Date(row.issued_at).getTime()) / 86400000)
  const allergies = database.all('SELECT substance FROM allergies WHERE patient_id = ?', row.patient_id).map((a) => a.substance)
  return {
    id: row.id, clinic: config.clinic.name || 'ENT Flow clinic', issuedAt: row.issued_at, ageDays, expired: ageDays > VALID_DAYS, validDays: VALID_DAYS,
    doctor: row.doctor_name, doctorTitle: row.doctor_title, patient: row.patient_name, fileNo: row.file_no, age: ageFrom(row.date_of_birth), sex: row.sex,
    weightKg: row.weight_kg, allergies, items: items(row.id), advice: database.parseJson(row.advice, []), status: row.status,
    sentTo: row.sent_to_user ? (row.sent_title || row.sent_name) : null,
    dispensed: row.dispensed_at ? { at: row.dispensed_at, by: row.dispensed_by, pharmacy: row.dispensed_pharmacy } : null,
  }
}

const publicView = (token) => viewOf(rowByToken(token))

function dispense(req, token, body, { pharmacistUser = null, fromOrder = false } = {}) {
  const row = rowByToken(token)
  if (row.dispensed_at) throw conflict(`Already dispensed by ${row.dispensed_pharmacy} on ${new Date(row.dispensed_at).toLocaleDateString('en-GB')}`)
  if (row.status !== 'Active') throw badRequest('This prescription is not active')
  const view = viewOf(row)
  if (view.expired) throw badRequest(`This prescription is older than ${VALID_DAYS} days. Ask the patient to see the doctor.`)
  const account = pharmacistUser ? database.one('SELECT title, full_name FROM users WHERE id = ?', pharmacistUser.id) : null
  const pharmacy = account ? (account.title || account.full_name) : v.text(body, 'pharmacy', { required: true, max: 120 })
  const pharmacist = pharmacistUser ? pharmacistUser.fullName : v.text(body, 'pharmacist', { required: true, max: 120 })
  database.update('prescriptions', row.id, { dispensed_at: now(), dispensed_by: pharmacist, dispensed_pharmacy: pharmacy, updated_at: now() })
  audit.record(req, {
    actor: pharmacistUser ? undefined : { id: null, username: `pharmacy: ${pharmacy}`.slice(0, 80), role: 'pharmacy' },
    action: 'PRESCRIPTION_DISPENSED', entityType: 'prescription', entityId: row.id, metadata: { pharmacy, pharmacist, viaQr: !pharmacistUser },
  })
  // v2.7: an order's own steps notify the patient and doctor; a QR dispense
  // elsewhere closes any open pharmacy order for this prescription
  if (fromOrder) return publicView(token)
  require('./pharmacyOrderService').closeForDispensed(row.id, pharmacy)
  notifications.sendToPatient(row.patient_id, { title: 'Prescription dispensed', body: `Dispensed by ${pharmacy}.`, linkPage: 'home', entityId: row.id })
  if (row.doctor_id) notifications.send({ userId: row.doctor_id, title: 'Prescription dispensed', body: `${row.patient_name}: dispensed by ${pharmacy}`, linkPage: 'prescription', entityId: row.id })
  return publicView(token)
}

// ---------- Partner pharmacies ----------
// v2.7: each pharmacy keeps its own profile (address, phone, hours, delivery)
const PROFILE_KEY = 'pharmacyProfile'
const EMPTY_PROFILE = { phone: '', address: '', area: '', hours: '', delivery: true, deliveryFee: null, licenseNo: '', about: '' }
function profileOf(userId) {
  const row = database.one('SELECT value FROM user_preferences WHERE user_id = ? AND key = ?', userId, PROFILE_KEY)
  return { ...EMPTY_PROFILE, ...(row ? database.parseJson(row.value, {}) : {}) }
}
const partners = () => database.all("SELECT id, full_name AS pharmacist, COALESCE(title, full_name) AS name FROM users WHERE role = 'pharmacist' AND is_active = 1 ORDER BY name")
  .map((p) => ({ ...p, ...profileOf(p.id) }))

// What doctors and patients see when they choose a pharmacy
const partnerList = () => partners().map(({ id, name, phone, address, area, hours, delivery, deliveryFee }) => ({ id, name, phone, address, area, hours, delivery, deliveryFee }))

function getProfile(userId) {
  const u = database.one('SELECT id, username, full_name, title, email FROM users WHERE id = ?', userId)
  return { id: u.id, username: u.username, name: u.title || u.full_name, pharmacist: u.full_name, email: u.email || '', ...profileOf(userId) }
}

function saveProfile(req, body) {
  const name = v.text(body, 'name', { required: true, max: 120 })
  const pharmacist = v.text(body, 'pharmacist', { required: true, max: 120 })
  const phone = v.text(body, 'phone', { max: 30 }) || ''
  if (phone && !/^[+0-9 ()-]{7,30}$/.test(phone)) throw badRequest('Phone number: digits, spaces and + only')
  const delivery = Boolean(body.delivery)
  const fee = body.deliveryFee === '' || body.deliveryFee === null || body.deliveryFee === undefined ? null : Number(body.deliveryFee)
  if (fee !== null && (!Number.isFinite(fee) || fee < 0 || fee > 1000)) throw badRequest('Delivery fee must be 0 to 1000 EGP')
  const profile = {
    phone, address: v.text(body, 'address', { max: 300 }) || '', area: v.text(body, 'area', { max: 80 }) || '',
    hours: v.text(body, 'hours', { max: 120 }) || '', delivery, deliveryFee: delivery ? fee : null,
    licenseNo: v.text(body, 'licenseNo', { max: 40 }) || '', about: v.text(body, 'about', { max: 400 }) || '',
  }
  database.update('users', req.user.id, { title: name, full_name: pharmacist, updated_at: now() })
  database.run(`INSERT INTO user_preferences (user_id, key, value, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`, req.user.id, PROFILE_KEY, JSON.stringify(profile), now())
  audit.record(req, { action: 'USER_UPDATE', entityType: 'user', entityId: req.user.id, metadata: { pharmacyProfile: true } })
  return getProfile(req.user.id)
}

function sendToPharmacy(req, prescriptionId, pharmacistId) {
  const row = database.one('SELECT * FROM prescriptions WHERE id = ?', prescriptionId)
  if (!row) throw notFound('Prescription')
  if (row.dispensed_at) throw badRequest('This prescription was already dispensed')
  const partner = partners().find((p) => p.id === pharmacistId)
  if (!partner) throw badRequest('Choose a partner pharmacy')
  database.update('prescriptions', row.id, { sent_to_user: partner.id, sent_at: now(), updated_at: now() })
  audit.record(req, { action: 'PRESCRIPTION_SENT', entityType: 'prescription', entityId: row.id, metadata: { pharmacy: partner.name } })
  notifications.send({ userId: partner.id, title: 'New prescription to prepare', body: `Prescription ${row.id}`, linkPage: 'pharmacy', entityId: row.id })
  return { id: row.id, sentTo: partner.name }
}

// The pharmacist's list: prescriptions sent to them, newest first
function inbox(userId) {
  return database.all(
    `SELECT r.verify_token FROM prescriptions r WHERE r.sent_to_user = ? OR (r.dispensed_pharmacy IS NOT NULL AND r.dispensed_pharmacy = (SELECT COALESCE(title, full_name) FROM users WHERE id = ?))
      ORDER BY COALESCE(r.sent_at, r.issued_at) DESC LIMIT 100`, userId, userId,
  ).map((r) => ({ token: r.verify_token, ...publicView(r.verify_token) }))
}

// ---------- FHIR R4 ----------
function toFhir(row) {
  const patientRef = `Patient/${row.patient_id}`
  const practitionerRef = row.doctor_id ? `Practitioner/${row.doctor_id}` : undefined
  const entries = items(row.id).map((item, i) => ({
    fullUrl: `urn:uuid:${row.id}-${i + 1}`,
    resource: {
      resourceType: 'MedicationRequest',
      id: `${row.id}-${i + 1}`,
      status: row.dispensed_at ? 'completed' : row.status === 'Active' ? 'active' : 'stopped',
      intent: 'order',
      groupIdentifier: { system: 'urn:entflow:prescription', value: row.id },
      medicationCodeableConcept: { text: item.drug },
      subject: { reference: patientRef, display: row.patient_name },
      authoredOn: row.issued_at,
      requester: practitionerRef ? { reference: practitionerRef, display: row.doctor_name } : undefined,
      dosageInstruction: [{
        text: [item.dose, item.route, item.frequency, item.duration, item.instructions].filter(Boolean).join(', '),
        route: item.route ? { text: item.route } : undefined,
        patientInstruction: item.instructions || undefined,
      }],
      dispenseRequest: { validityPeriod: { start: row.issued_at, end: new Date(new Date(row.issued_at).getTime() + VALID_DAYS * 86400000).toISOString() } },
      note: database.parseJson(row.advice, []).map((text) => ({ text })),
    },
  }))
  return {
    resourceType: 'Bundle',
    type: 'collection',
    timestamp: new Date().toISOString(),
    identifier: { system: 'urn:entflow:prescription', value: row.id },
    entry: [
      { fullUrl: `urn:entflow:${patientRef}`, resource: { resourceType: 'Patient', id: row.patient_id, name: [{ text: row.patient_name }], gender: row.sex ? row.sex.toLowerCase() : undefined, birthDate: row.date_of_birth || undefined } },
      ...entries,
    ],
  }
}

const fhirByToken = (token) => toFhir(rowByToken(token))
function fhirById(id) {
  const row = database.one('SELECT verify_token FROM prescriptions WHERE id = ?', id)
  if (!row) throw notFound('Prescription')
  return fhirByToken(row.verify_token)
}

module.exports = { partnerList, getProfile, saveProfile, profileOf, newToken, publicView, dispense, partners, sendToPharmacy, inbox, fhirByToken, fhirById, VALID_DAYS }
