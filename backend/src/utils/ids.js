// Readable, sequential ids such as P-000012. The counter lives in the
// database so ids never repeat, even after a restart.
const crypto = require('crypto')
const database = require('../db/database')

const PREFIXES = {
  users: 'U', patients: 'P', appointments: 'A', visits: 'V', prescriptions: 'RX', prescription_items: 'RXI',
  allergies: 'AL', medications: 'M', documents: 'D', transcripts: 'T', summaries: 'S', ai_suggestions: 'AI',
  treatment_plans: 'TP', followups: 'F', checkins: 'C', intakes: 'IN', referrals: 'R', surgery_preps: 'SP',
  notifications: 'N', invoices: 'INV', stock_items: 'ST', stock_movements: 'SM', audiograms: 'AU', sessions: 'SES', file_no: 'ENT',
  urgent_requests: 'UR', purchase_orders: 'PO', lab_results: 'LAB', pharmacy_orders: 'PHO',
}

function nextId(table) {
  const prefix = PREFIXES[table]
  if (!prefix) throw new Error('No id prefix for table ' + table)
  database.run('INSERT INTO id_counters (prefix, value) VALUES (?, 1) ON CONFLICT(prefix) DO UPDATE SET value = value + 1', prefix)
  const { value } = database.one('SELECT value FROM id_counters WHERE prefix = ?', prefix)
  return `${prefix}-${String(value).padStart(6, '0')}`
}

const uuid = () => crypto.randomUUID()

module.exports = { nextId, uuid }
