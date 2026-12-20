// =========================================================
// stockService.js                      (Member 2: assistant stock)
// Clinic supplies managed by the assistant (nurse): ear specula,
// nasal packing, saline, irrigation syringes, local anaesthetic ...
//
// Each item has a minimum. Its level is worked out every time:
//   Out       quantity is 0
//   Low       quantity is below the minimum
//   Expired   the expiry date has passed
//   Expiring  it expires within 30 days
//   OK        none of the above
// Every use / restock is written to stock_movements and the audit log.
// When an item drops below its minimum, the assistants and the
// administrator get one notification (no repeated alerts).
// =========================================================
const database = require('../db/database')
const audit = require('./auditService')
const notifications = require('./notificationService')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, notFound } = require('../utils/errors')

const CATEGORIES = ['Consumables', 'Instruments', 'Medicines', 'Dressings', 'Audiology', 'Cleaning']
const UNITS = ['pieces', 'boxes', 'packs', 'bottles', 'vials', 'tubes', 'rolls', 'pairs']
const REASONS = ['Used', 'Restocked', 'Expired / discarded', 'Count correction']
const EXPIRY_WARNING_DAYS = 30
const LEVEL_ORDER = { Out: 0, Expired: 1, Low: 2, Expiring: 3, OK: 4 }

function daysUntil(dateText) {
  if (!dateText) return null
  const end = new Date(dateText.slice(0, 10) + 'T23:59:59')
  return Math.ceil((end - Date.now()) / 86400000)
}

function levelOf(row) {
  const days = daysUntil(row.expires_at)
  if (row.quantity <= 0) return 'Out'
  if (days !== null && days < 0) return 'Expired'
  if (row.quantity < row.minimum) return 'Low'
  if (days !== null && days <= EXPIRY_WARNING_DAYS) return 'Expiring'
  return 'OK'
}

function detailOf(row, level) {
  const days = daysUntil(row.expires_at)
  if (level === 'Out') return `None left (minimum ${row.minimum} ${row.unit})`
  if (level === 'Expired') return `Expired ${-days} day${-days === 1 ? '' : 's'} ago, remove from use`
  if (level === 'Low') return `${row.quantity} ${row.unit} left, minimum ${row.minimum}: order ${suggestedOrder(row)}`
  if (level === 'Expiring') return `Expires in ${days} day${days === 1 ? '' : 's'}`
  return `${row.quantity} ${row.unit} in stock`
}

// Order enough to reach twice the minimum
const suggestedOrder = (row) => Math.max(0, row.minimum * 2 - row.quantity)

function toApi(row) {
  const level = levelOf(row)
  return {
    id: row.id, name: row.name, category: row.category, unit: row.unit, location: row.location,
    quantity: row.quantity, minimum: row.minimum, expiresAt: row.expires_at, daysToExpiry: daysUntil(row.expires_at),
    level, detail: detailOf(row, level), suggestedOrder: suggestedOrder(row), updatedAt: row.updated_at,
    // v2.6: price per unit (EGP) and the cost of the suggested order, for the administrator
    unitPrice: row.unit_price ?? null,
    orderCost: row.unit_price != null ? Math.round(row.unit_price * suggestedOrder(row) * 100) / 100 : null,
  }
}

function getRow(id) {
  const row = database.one('SELECT * FROM stock_items WHERE id = ?', id)
  if (!row) throw notFound('Stock item')
  return row
}

function list({ q, category, level } = {}) {
  let items = database.all('SELECT * FROM stock_items ORDER BY name').map(toApi)
  if (q) {
    const term = String(q).toLowerCase()
    items = items.filter((i) => i.name.toLowerCase().includes(term) || (i.location || '').toLowerCase().includes(term))
  }
  if (category) items = items.filter((i) => i.category === category)
  if (level === 'alerts') items = items.filter((i) => i.level !== 'OK')
  else if (level) items = items.filter((i) => i.level === level)
  return items.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || a.name.localeCompare(b.name))
}

// Only the items that need attention, most urgent first
function alerts() {
  const items = list({ level: 'alerts' })
  const count = (lvl) => items.filter((i) => i.level === lvl).length
  const orderTotal = Math.round(items.reduce((sum, i) => sum + (i.orderCost || 0), 0) * 100) / 100
  return { items, counts: { out: count('Out'), expired: count('Expired'), low: count('Low'), expiring: count('Expiring') }, total: items.length, orderTotal }
}

function readFields(body, { required }) {
  const fields = {}
  const name = v.text(body, 'name', { required, max: 120 })
  if (name !== undefined && name !== null) fields.name = name
  const category = v.text(body, 'category', { max: 40 })
  if (category) fields.category = category
  const unit = v.text(body, 'unit', { max: 20 })
  if (unit) fields.unit = unit
  if (body.location !== undefined) fields.location = v.text(body, 'location', { max: 80 }) || null
  const minimum = v.number(body, 'minimum', { required, min: 0, max: 100000 })
  if (minimum !== undefined && minimum !== null) fields.minimum = Math.round(minimum)
  if (body.expiresAt !== undefined) {
    const expires = v.text(body, 'expiresAt', { max: 10 }) || null
    if (expires && !/^\d{4}-\d{2}-\d{2}$/.test(expires)) throw badRequest('expiresAt must be a date (YYYY-MM-DD)')
    fields.expires_at = expires
  }
  if (body.unitPrice !== undefined) {
    const price = v.number(body, 'unitPrice', { min: 0, max: 1000000 })
    fields.unit_price = price === null || price === undefined ? null : Math.round(price * 100) / 100
  }
  return fields
}

function create(req, body) {
  const fields = readFields(body, { required: true })
  const quantity = Math.round(v.number(body, 'quantity', { required: true, min: 0, max: 100000 }))
  if (database.one('SELECT id FROM stock_items WHERE lower(name) = lower(?)', fields.name)) throw badRequest('An item with this name already exists')
  const id = nextId('stock_items')
  database.insert('stock_items', { category: 'Consumables', unit: 'pieces', ...fields, id, quantity, updated_at: now(), updated_by: req.user.id })
  database.insert('stock_movements', { id: nextId('stock_movements'), item_id: id, change: quantity, reason: 'Restocked', quantity_after: quantity, note: 'New item', user_id: req.user.id, created_at: now() })
  audit.record(req, { action: 'STOCK_CREATE', entityType: 'stock_item', entityId: id, metadata: { name: fields.name, quantity } })
  return toApi(getRow(id))
}

function update(req, id, body) {
  getRow(id)
  const fields = readFields(body, { required: false })
  if (!Object.keys(fields).length) throw badRequest('Nothing to change')
  database.update('stock_items', id, { ...fields, updated_at: now(), updated_by: req.user.id })
  audit.record(req, { action: 'STOCK_UPDATE', entityType: 'stock_item', entityId: id, metadata: { fields: Object.keys(fields) } })
  return toApi(getRow(id))
}

// The administrator sets the price per unit (EGP)
function setPrice(req, id, body) {
  const row = getRow(id)
  const price = v.number(body, 'unitPrice', { required: true, min: 0, max: 1000000 })
  const rounded = Math.round(price * 100) / 100
  database.update('stock_items', id, { unit_price: rounded, updated_at: now(), updated_by: req.user.id })
  audit.record(req, { action: 'STOCK_PRICE', entityType: 'stock_item', entityId: id, metadata: { before: row.unit_price ?? null, after: rounded } })
  return toApi(getRow(id))
}

// Use (negative change) or restock (positive change)
function move(req, id, body) {
  const row = getRow(id)
  const reason = v.oneOf(body, 'reason', REASONS, { required: true })
  let change = Math.round(v.number(body, 'change', { required: true, min: -100000, max: 100000 }))
  if (!change) throw badRequest('Enter how many')
  if (reason === 'Restocked' && change < 0) change = -change
  if ((reason === 'Used' || reason === 'Expired / discarded') && change > 0) change = -change
  const after = row.quantity + change
  if (after < 0) throw badRequest(`Only ${row.quantity} ${row.unit} in stock`)
  const note = v.text(body, 'note', { max: 200 }) || null
  const before = levelOf(row)

  database.transaction(() => {
    const fields = { quantity: after, updated_at: now(), updated_by: req.user.id }
    // A new batch replaces the expiry date when one is given
    if (reason === 'Restocked' && body.expiresAt) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(body.expiresAt)) throw badRequest('expiresAt must be a date (YYYY-MM-DD)')
      fields.expires_at = body.expiresAt
    }
    database.update('stock_items', id, fields)
    database.insert('stock_movements', { id: nextId('stock_movements'), item_id: id, change, reason, quantity_after: after, note, user_id: req.user.id, created_at: now() })
  })
  audit.record(req, { action: 'STOCK_MOVE', entityType: 'stock_item', entityId: id, metadata: { change, reason, quantityAfter: after } })

  const item = toApi(getRow(id))
  // One notification when the item first falls below its minimum
  if (['Low', 'Out'].includes(item.level) && !['Low', 'Out'].includes(before)) {
    for (const role of ['nurse', 'admin']) {
      notifications.send({ role, title: `Stock ${item.level === 'Out' ? 'finished' : 'low'}: ${item.name}`, body: item.detail, level: item.level === 'Out' ? 'red' : 'amber', linkPage: 'stock', entityId: id })
    }
  }
  return item
}

function movements(id) {
  getRow(id)
  return database.all(
    `SELECT m.id, m.change, m.reason, m.quantity_after AS quantityAfter, m.note, m.created_at AS createdAt, u.full_name AS byName
       FROM stock_movements m LEFT JOIN users u ON u.id = m.user_id
      WHERE m.item_id = ? ORDER BY m.created_at DESC, m.id DESC LIMIT 30`, id,
  )
}

const choices = () => ({ categories: CATEGORIES, units: UNITS, reasons: REASONS, expiryWarningDays: EXPIRY_WARNING_DAYS })

// v2.6: purchase order to the supplier from the stock alerts. Default:
// every alert item with a suggested order. body.lines = [{ itemId, quantity }] to choose.
function createPurchaseOrder(req, body = {}) {
  const supplier = require('./settingsService').get('supplier')
  const wanted = Array.isArray(body.lines) && body.lines.length
    ? body.lines.map((l) => ({ item: toApi(getRow(String(l.itemId))), quantity: Math.round(Number(l.quantity)) }))
    : alerts().items.filter((i) => i.suggestedOrder > 0).map((item) => ({ item, quantity: item.suggestedOrder }))
  const lines = wanted.filter((l) => l.quantity > 0).map(({ item, quantity }) => ({
    itemId: item.id, name: item.name, unit: item.unit, quantity, unitPrice: item.unitPrice, cost: item.unitPrice != null ? Math.round(item.unitPrice * quantity * 100) / 100 : null,
  }))
  if (!lines.length) throw badRequest('Nothing to order')
  const total = Math.round(lines.reduce((s, l) => s + (l.cost || 0), 0) * 100) / 100
  const id = nextId('purchase_orders')
  database.insert('purchase_orders', { id, supplier: supplier.name || null, items: JSON.stringify(lines), total, status: 'Sent', created_at: now(), created_by: req.user.id })
  audit.record(req, { action: 'PURCHASE_ORDER', entityType: 'purchase_order', entityId: id, metadata: { lines: lines.length, total } })
  notifications.send({ role: 'nurse', title: 'Supplies ordered', body: `${lines.length} item(s) ordered${supplier.name ? ' from ' + supplier.name : ''}. Restock them when they arrive.`, linkPage: 'stock', entityId: id })
  return getPurchaseOrder(id)
}

function getPurchaseOrder(id) {
  const row = database.one('SELECT o.*, u.full_name AS by_name FROM purchase_orders o LEFT JOIN users u ON u.id = o.created_by WHERE o.id = ?', id)
  if (!row) throw notFound('Purchase order')
  return { id: row.id, supplier: row.supplier, lines: database.parseJson(row.items, []), total: row.total, status: row.status, createdAt: row.created_at, createdBy: row.by_name }
}

const listPurchaseOrders = () => database.all('SELECT id FROM purchase_orders ORDER BY created_at DESC LIMIT 30').map((r) => getPurchaseOrder(r.id))

module.exports = { createPurchaseOrder, getPurchaseOrder, listPurchaseOrders, list, alerts, create, update, setPrice, move, movements, choices, levelOf, CATEGORIES, REASONS }
