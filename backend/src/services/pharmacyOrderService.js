// =========================================================
// pharmacyOrderService.js  (v2.7, doctor's request)
// The partner pharmacy works like a real pharmacy. A prescription sent
// to it (by the doctor or by the patient) becomes an order:
//
//   Received -> Preparing -> Ready (pickup) / Out for delivery -> Dispensed
//            \-> Cannot fill (reason)          patient/doctor: Cancelled
//
// Per medicine the pharmacist marks Available / Out of stock /
// Substituted (same generic only, e.g. a brand for the generic) and the
// price; the order total is worked out. Every step is on a timeline,
// audited, and the patient and doctor are notified.
// =========================================================
const database = require('../db/database')
const audit = require('./auditService')
const notifications = require('./notificationService')
const pharmacyService = require('./pharmacyService')
const drugInfo = require('../reference/drugInfo')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, notFound, conflict, forbidden } = require('../utils/errors')

const STATUSES = ['Received', 'Preparing', 'Ready', 'Out for delivery', 'Dispensed', 'Cannot fill', 'Cancelled']
const ACTIVE = ['Received', 'Preparing', 'Ready', 'Out for delivery']
const ITEM_STATUSES = ['Pending', 'Available', 'Out of stock', 'Substituted']
const NEXT = {
  Received: ['Preparing', 'Cannot fill'],
  Preparing: ['Ready', 'Out for delivery', 'Cannot fill'],
  Ready: ['Dispensed', 'Cannot fill'],
  'Out for delivery': ['Dispensed'],
}
// What the patient reads at each step
const PATIENT_TEXT = {
  Received: 'The pharmacy received your prescription.',
  Preparing: 'The pharmacy is preparing your medicines.',
  Ready: 'Your medicines are ready for pickup.',
  'Out for delivery': 'Your medicines are on the way.',
  Dispensed: 'Your medicines were handed over.',
  'Cannot fill': 'The pharmacy cannot fill this prescription.',
  Cancelled: 'The pharmacy order was cancelled.',
}

const photoKeys = () => new Set(database.all('SELECT drug_key FROM drug_photos').map((r) => r.drug_key))

function getRow(id) {
  const row = database.one('SELECT * FROM pharmacy_orders WHERE id = ?', id)
  if (!row) throw notFound('Pharmacy order')
  return row
}

function activeFor(prescriptionId) {
  return database.one(`SELECT * FROM pharmacy_orders WHERE prescription_id = ? AND status IN (${ACTIVE.map(() => '?').join(',')}) ORDER BY created_at DESC LIMIT 1`, prescriptionId, ...ACTIVE)
}

// Medicine lines: what the doctor wrote + what the pharmacy did + how it looks
function itemsOf(order, rxItems, keys) {
  const done = database.all('SELECT * FROM pharmacy_order_items WHERE order_id = ? ORDER BY position', order.id)
  return rxItems.map((item, i) => {
    const o = done.find((d) => d.position === i + 1) || {}
    return {
      position: i + 1, ...item, info: drugInfo.info(item.drug, { route: item.route, photoKeys: keys }),
      status: o.status || 'Pending', substitute: o.substitute || null, quantity: o.quantity || 1, price: o.price_egp ?? null,
      substituteInfo: o.substitute ? drugInfo.info(o.substitute, { photoKeys: keys }) : null,
    }
  })
}

function view(order, { keys = photoKeys() } = {}) {
  const rx = database.one('SELECT verify_token FROM prescriptions WHERE id = ?', order.prescription_id)
  const prescription = pharmacyService.publicView(rx.verify_token)
  const pharmacy = database.one('SELECT COALESCE(title, full_name) AS name, full_name AS pharmacist FROM users WHERE id = ?', order.pharmacy_user_id)
  return {
    id: order.id, prescriptionId: order.prescription_id, status: order.status, active: ACTIVE.includes(order.status),
    next: (NEXT[order.status] || []).filter((x) => x !== (order.fulfilment === 'Delivery' ? 'Ready' : 'Out for delivery')), fulfilment: order.fulfilment, address: order.address, patientNote: order.patient_note,
    pharmacistNote: order.pharmacist_note, total: order.total_egp, currency: 'EGP', sentByRole: order.sent_by_role,
    pharmacy: pharmacy ? pharmacy.name : null, createdAt: order.created_at, updatedAt: order.updated_at, readyAt: order.ready_at, dispensedAt: order.dispensed_at,
    prescription: { ...prescription, items: undefined },
    items: itemsOf(order, prescription.items, keys),
    timeline: database.all('SELECT at, status, note, by_name AS byName FROM pharmacy_order_events WHERE order_id = ? ORDER BY at', order.id),
  }
}

function event(orderId, status, note, byName) {
  database.insert('pharmacy_order_events', { order_id: orderId, at: now(), status, note: note || null, by_name: byName || null })
}

function notifyAll(order, status, extra = '') {
  const rx = database.one('SELECT r.patient_id, r.doctor_id, p.full_name AS patient_name FROM prescriptions r JOIN patients p ON p.id = r.patient_id WHERE r.id = ?', order.prescription_id)
  const pharmacy = database.one('SELECT COALESCE(title, full_name) AS name FROM users WHERE id = ?', order.pharmacy_user_id).name
  notifications.sendToPatient(rx.patient_id, { title: `Pharmacy: ${status}`, body: `${PATIENT_TEXT[status]} ${pharmacy}.${extra ? ' ' + extra : ''}`, linkPage: 'home', entityId: order.prescription_id, level: status === 'Cannot fill' ? 'warning' : 'info' })
  if (rx.doctor_id && ['Dispensed', 'Cannot fill'].includes(status)) {
    notifications.send({ userId: rx.doctor_id, title: `Pharmacy: ${status}`, body: `${rx.patient_name}: ${pharmacy}.${extra ? ' ' + extra : ''}`, linkPage: 'prescription', entityId: order.prescription_id })
  }
}

// ---------- Send (doctor or patient) ----------
function create(req, prescriptionId, body) {
  const rx = database.one('SELECT * FROM prescriptions WHERE id = ?', prescriptionId)
  if (!rx) throw notFound('Prescription')
  if (rx.dispensed_at) throw badRequest('This prescription was already dispensed')
  if (rx.status !== 'Active') throw badRequest('This prescription is not active')
  if (pharmacyService.publicView(rx.verify_token).expired) throw badRequest(`This prescription is older than ${pharmacyService.VALID_DAYS} days`)
  if (activeFor(rx.id)) throw conflict('This prescription is already at a pharmacy. Cancel that order first.')
  const partner = pharmacyService.partners().find((p) => p.id === String(body.pharmacyId || ''))
  if (!partner) throw badRequest('Choose a partner pharmacy')
  const fulfilment = v.oneOf(body, 'fulfilment', ['Pickup', 'Delivery']) || 'Pickup'
  if (fulfilment === 'Delivery' && !partner.delivery) throw badRequest(`${partner.name} does not deliver. Choose pickup.`)
  const address = fulfilment === 'Delivery' ? v.text(body, 'address', { required: true, max: 300 }) : null
  const order = {
    id: nextId('pharmacy_orders'), prescription_id: rx.id, pharmacy_user_id: partner.id, status: 'Received', fulfilment, address,
    patient_note: v.text(body, 'note', { max: 500 }), sent_by: req.user.id, sent_by_role: req.user.role, created_at: now(), updated_at: now(),
  }
  database.transaction(() => {
    database.insert('pharmacy_orders', order)
    database.all('SELECT drug FROM prescription_items WHERE prescription_id = ? ORDER BY position', rx.id)
      .forEach((item, i) => database.insert('pharmacy_order_items', { order_id: order.id, position: i + 1, drug: item.drug, status: 'Pending', quantity: 1 }))
    database.update('prescriptions', rx.id, { sent_to_user: partner.id, sent_at: now(), updated_at: now() })
    event(order.id, 'Received', order.patient_note, req.user.fullName)
  })
  audit.record(req, { action: 'PRESCRIPTION_SENT', entityType: 'prescription', entityId: rx.id, metadata: { pharmacy: partner.name, order: order.id, fulfilment, by: req.user.role } })
  notifications.send({ userId: partner.id, title: 'New prescription to prepare', body: `Order ${order.id} (${fulfilment.toLowerCase()})`, linkPage: 'pharmacy', entityId: order.id })
  notifyAll(order, 'Received')
  return view(order)
}

// ---------- The pharmacist works the order ----------
function update(req, id, body) {
  const order = getRow(id)
  if (order.pharmacy_user_id !== req.user.id) throw forbidden('This order belongs to another pharmacy')
  const changes = {}
  const notes = []

  if (Array.isArray(body.items)) {
    if (!['Received', 'Preparing'].includes(order.status)) throw badRequest('Medicines can only be changed while the order is being prepared')
    const rxItems = database.all('SELECT drug FROM prescription_items WHERE prescription_id = ? ORDER BY position', order.prescription_id)
    for (const raw of body.items) {
      const position = Number(raw.position)
      if (!Number.isInteger(position) || position < 1 || position > rxItems.length) throw badRequest('Unknown medicine line')
      const status = v.oneOf(raw, 'status', ITEM_STATUSES, { required: true })
      let substitute = null
      if (status === 'Substituted') {
        substitute = v.text(raw, 'substitute', { required: true, max: 160 })
        const same = drugInfo.sameGeneric(rxItems[position - 1].drug, substitute)
        if (same === false) throw badRequest(`${substitute} is a different medicine from ${rxItems[position - 1].drug}. Only the same medicine (generic) can be given; otherwise contact the doctor.`)
        const before = database.one('SELECT status, substitute FROM pharmacy_order_items WHERE order_id = ? AND position = ?', id, position)
        if (!before || before.status !== 'Substituted' || before.substitute !== substitute) notes.push(`${rxItems[position - 1].drug} → ${substitute}${same === null ? ' (check: not in the catalog)' : ''}`)
      }
      const price = raw.price === '' || raw.price === null || raw.price === undefined ? null : Number(raw.price)
      if (price !== null && (!Number.isFinite(price) || price < 0 || price > 100000)) throw badRequest('Price must be between 0 and 100000 EGP')
      const quantity = raw.quantity === undefined ? 1 : Number(raw.quantity)
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw badRequest('Quantity must be 1 to 20')
      database.run('UPDATE pharmacy_order_items SET status = ?, substitute = ?, price_egp = ?, quantity = ? WHERE order_id = ? AND position = ?', status, substitute, price, quantity, id, position)
    }
    const lines = database.all('SELECT * FROM pharmacy_order_items WHERE order_id = ?', id)
    const priced = lines.filter((l) => l.status !== 'Out of stock' && l.price_egp !== null)
    changes.total_egp = priced.length ? Math.round(priced.reduce((s, l) => s + l.price_egp * l.quantity, 0) * 100) / 100 : null
  }
  if (body.pharmacistNote !== undefined) changes.pharmacist_note = v.text(body, 'pharmacistNote', { max: 500 })

  let newStatus = null
  if (body.status && body.status !== order.status) {
    newStatus = v.oneOf(body, 'status', STATUSES, { required: true })
    if (!(NEXT[order.status] || []).includes(newStatus)) throw badRequest(`An order that is "${order.status}" cannot move to "${newStatus}"`)
    const lines = database.all('SELECT * FROM pharmacy_order_items WHERE order_id = ?', id)
    if (['Ready', 'Out for delivery'].includes(newStatus)) {
      if (lines.some((l) => l.status === 'Pending')) throw badRequest('Mark every medicine as available, substituted or out of stock first')
      if (lines.every((l) => l.status === 'Out of stock')) throw badRequest('Nothing is available: mark the order as "Cannot fill"')
      if (newStatus === 'Out for delivery' && order.fulfilment !== 'Delivery') throw badRequest('The patient asked for pickup')
      if (newStatus === 'Ready' && order.fulfilment === 'Delivery') throw badRequest('The patient asked for delivery: use "Out for delivery"')
      changes.ready_at = now()
    }
    if (newStatus === 'Cannot fill' && !String(body.note || '').trim()) throw badRequest('Write the reason the order cannot be filled')
    if (newStatus === 'Dispensed') {
      const rx = database.one('SELECT verify_token, dispensed_at, dispensed_pharmacy FROM prescriptions WHERE id = ?', order.prescription_id)
      if (rx.dispensed_at) throw conflict(`Already dispensed by ${rx.dispensed_pharmacy}`)
      pharmacyService.dispense(req, rx.verify_token, {}, { pharmacistUser: req.user, fromOrder: true })
      changes.dispensed_at = now()
    }
    changes.status = newStatus
  }
  if (!Object.keys(changes).length) return view(order)
  changes.updated_at = now()
  database.update('pharmacy_orders', id, changes)
  const note = [v.text(body, 'note', { max: 500 }), ...notes].filter(Boolean).join(' · ') || null
  if (newStatus) event(id, newStatus, note, req.user.fullName)
  else if (notes.length) event(id, order.status, `Substitute: ${notes.join(' · ')}`, req.user.fullName)
  audit.record(req, { action: 'PHARMACY_ORDER_UPDATE', entityType: 'prescription', entityId: order.prescription_id, metadata: { order: id, from: order.status, to: newStatus || order.status, substitutes: notes.length } })
  const fresh = getRow(id)
  if (newStatus) notifyAll(fresh, newStatus, [newStatus === 'Cannot fill' ? note : null, ['Ready', 'Out for delivery'].includes(newStatus) && fresh.total_egp !== null ? `Total ${fresh.total_egp} EGP.` : null].filter(Boolean).join(' '))
  if (notes.length) {
    const rx = database.one('SELECT doctor_id, patient_id FROM prescriptions WHERE id = ?', order.prescription_id)
    if (rx.doctor_id) notifications.send({ userId: rx.doctor_id, title: 'Pharmacy substitute', body: notes.join(' · '), linkPage: 'prescription', entityId: order.prescription_id })
  }
  return view(fresh)
}

// ---------- Cancel (patient or clinic, before it is ready) ----------
function cancel(req, id, reason) {
  const order = getRow(id)
  if (!['Received', 'Preparing'].includes(order.status)) throw badRequest('The pharmacy has already prepared this order. Call the pharmacy.')
  database.update('pharmacy_orders', id, { status: 'Cancelled', updated_at: now() })
  database.update('prescriptions', order.prescription_id, { sent_to_user: null, updated_at: now() })
  event(id, 'Cancelled', String(reason || '').slice(0, 300) || null, req.user.fullName)
  audit.record(req, { action: 'PHARMACY_ORDER_CANCEL', entityType: 'prescription', entityId: order.prescription_id, metadata: { order: id, by: req.user.role } })
  notifications.send({ userId: order.pharmacy_user_id, title: 'Order cancelled', body: `Order ${id} was cancelled.`, linkPage: 'pharmacy', entityId: id })
  return view(getRow(id))
}

// Dispensed elsewhere (QR at another pharmacy): close the open order
function closeForDispensed(prescriptionId, pharmacyName) {
  const open = activeFor(prescriptionId)
  if (!open) return
  database.update('pharmacy_orders', open.id, { status: 'Cancelled', updated_at: now() })
  event(open.id, 'Cancelled', `Dispensed by ${pharmacyName}`, 'System')
}

// ---------- Lists ----------
function listForPharmacy(userId, { status } = {}) {
  const keys = photoKeys()
  const rows = database.all('SELECT * FROM pharmacy_orders WHERE pharmacy_user_id = ? ORDER BY created_at DESC LIMIT 200', userId)
  return rows.filter((r) => !status || (status === 'active' ? ACTIVE.includes(r.status) : r.status === status)).map((r) => view(r, { keys }))
}
const latestFor = (prescriptionId) => {
  const row = database.one('SELECT * FROM pharmacy_orders WHERE prescription_id = ? ORDER BY created_at DESC LIMIT 1', prescriptionId)
  return row ? view(row) : null
}
function orderPatientId(id) {
  const row = database.one('SELECT r.patient_id FROM pharmacy_orders o JOIN prescriptions r ON r.id = o.prescription_id WHERE o.id = ?', id)
  if (!row) throw notFound('Pharmacy order')
  return row.patient_id
}

// ---------- Drug photos (the pharmacy's own photo of the box) ----------
const MAX_PHOTO = 600 * 1024
function setPhoto(req, body) {
  const drug = v.text(body, 'drug', { required: true, max: 160 })
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(body.image || ''))
  if (!m) throw badRequest('Send a PNG, JPEG or WebP photo')
  if (m[2].length > MAX_PHOTO) throw badRequest('The photo is too large (max about 450 KB). Take it smaller.')
  const key = drugInfo.keyOf(drug)
  database.run(`INSERT INTO drug_photos (drug_key, drug_name, mime, data, uploaded_by, updated_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(drug_key) DO UPDATE SET drug_name = excluded.drug_name, mime = excluded.mime, data = excluded.data, uploaded_by = excluded.uploaded_by, updated_at = excluded.updated_at`,
  key, drug, m[1], m[2], req.user.id, now())
  audit.record(req, { action: 'DRUG_PHOTO_SET', entityType: 'drug', entityId: key.slice(0, 40), metadata: { drug } })
  return drugInfo.info(drug, { photoKeys: photoKeys() })
}
function removePhoto(req, drug) {
  const key = drugInfo.keyOf(drug)
  database.run('DELETE FROM drug_photos WHERE drug_key = ?', key)
  audit.record(req, { action: 'DRUG_PHOTO_DELETE', entityType: 'drug', entityId: key.slice(0, 40), metadata: { drug } })
  return drugInfo.info(drug, { photoKeys: photoKeys() })
}
function photo(key) {
  const row = database.one('SELECT mime, data, updated_at FROM drug_photos WHERE drug_key = ?', String(key || '').slice(0, 120))
  if (!row) throw notFound('Photo')
  return { mime: row.mime, buffer: Buffer.from(row.data, 'base64'), updatedAt: row.updated_at }
}
const infoFor = (names) => { const keys = photoKeys(); return names.slice(0, 50).map((n) => drugInfo.info(String(n), { photoKeys: keys })) }

module.exports = { STATUSES, ACTIVE, create, update, cancel, closeForDispensed, listForPharmacy, latestFor, orderPatientId, setPhoto, removePhoto, photo, infoFor, view, getRow }
