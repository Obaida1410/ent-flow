// =========================================================
// database.js
// Opens the SQLite database (Node's built-in node:sqlite) and offers
// a few small helpers. Only the services use this file; routes never
// write SQL themselves.
// =========================================================
const fs = require('fs')
const path = require('path')
const { DatabaseSync } = require('node:sqlite')
const config = require('../config')

let db = null

function open(file = config.paths.database) {
  if (db) return db
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true })
  db = new DatabaseSync(file)
  db.exec('PRAGMA foreign_keys = ON')
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA busy_timeout = 5000')
  return db
}

function get() {
  return db || open()
}

function close() {
  if (db) db.close()
  db = null
}

// node:sqlite returns objects without a prototype; copy them into plain objects
const plain = (row) => (row ? { ...row } : row)

function one(sql, ...params) {
  return plain(get().prepare(sql).get(...params))
}

function all(sql, ...params) {
  return get().prepare(sql).all(...params).map(plain)
}

function run(sql, ...params) {
  return get().prepare(sql).run(...params)
}

// Runs fn inside BEGIN / COMMIT, rolling back if it throws.
// Nested calls join the outer transaction.
let depth = 0
function transaction(fn) {
  const database = get()
  if (depth > 0) return fn()
  database.exec('BEGIN')
  depth += 1
  try {
    const result = fn()
    database.exec('COMMIT')
    return result
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  } finally {
    depth -= 1
  }
}

// SQLite only stores text, numbers, null and blobs
function toSql(value) {
  if (value === undefined) return null
  if (typeof value === 'boolean') return value ? 1 : 0
  if (value !== null && typeof value === 'object') return JSON.stringify(value)
  return value
}

// Inserts an object as a row. Keys are column names (never user input).
function insert(table, row) {
  const keys = Object.keys(row)
  const sql = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`
  return run(sql, ...keys.map((k) => toSql(row[k])))
}

// Updates the given columns of one row by id
function update(table, id, changes) {
  const keys = Object.keys(changes)
  if (keys.length === 0) return null
  const sql = `UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`
  return run(sql, ...keys.map((k) => toSql(changes[k])), id)
}

function parseJson(text, fallback = null) {
  if (text === null || text === undefined || text === '') return fallback
  try { return JSON.parse(text) } catch { return fallback }
}

module.exports = { open, get, close, one, all, run, insert, update, transaction, parseJson }
