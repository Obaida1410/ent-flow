// Stock with prices and purchase orders (Member 2).
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { createUser, start, auditCount } = require('./helpers')

let api
let nurse
let admin
let reception
let itemId
before(async () => {
  createUser('st-nurse', 'nurse')
  createUser('st-admin', 'admin')
  createUser('st-desk', 'receptionist')
  api = await start()
  nurse = (await api.login('st-nurse')).token
  admin = (await api.login('st-admin')).token
  reception = (await api.login('st-desk')).token
})
after(() => api.close())

test('stock: the nurse adds an item, using it lowers the quantity and every change is kept', async () => {
  const made = await api.call('POST', '/stock', { token: nurse, body: { name: 'Ear speculum 4 mm', quantity: 10, minimum: 5 } })
  assert.equal(made.status, 201)
  itemId = made.body.id
  assert.equal((await api.call('POST', '/stock', { token: nurse, body: { name: 'ear speculum 4 mm', quantity: 1, minimum: 1 } })).status, 400, 'no duplicate names')

  const used = await api.call('POST', `/stock/${itemId}/movements`, { token: nurse, body: { reason: 'Used', change: 7 } })
  assert.equal(used.status, 200)
  assert.equal(used.body.quantity, 3, '"Used" always takes away')
  assert.equal((await api.call('POST', `/stock/${itemId}/movements`, { token: nurse, body: { reason: 'Used', change: 50 } })).status, 400, 'cannot go below zero')
  const history = await api.call('GET', `/stock/${itemId}/movements`, { token: nurse })
  assert.equal(history.body.length, 2)
  assert.equal(history.body[0].quantityAfter, 3)
  assert.equal((await api.call('POST', '/stock', { token: reception, body: { name: 'X', quantity: 1, minimum: 1 } })).status, 403)
})

test('stock: only the admin sets prices and sends a purchase order for low items', async () => {
  assert.equal((await api.call('PATCH', `/stock/${itemId}/price`, { token: nurse, body: { unitPrice: 12.5 } })).status, 403)
  assert.equal((await api.call('PATCH', `/stock/${itemId}/price`, { token: admin, body: { unitPrice: 12.5 } })).status, 200)

  const alerts = await api.call('GET', '/stock/alerts', { token: nurse })
  assert.ok(alerts.body.items.some((i) => i.id === itemId), 'the item is below its minimum')

  const before = auditCount('PURCHASE_ORDER')
  assert.equal((await api.call('POST', '/stock/purchase-orders', { token: nurse, body: {} })).status, 403)
  const order = await api.call('POST', '/stock/purchase-orders', { token: admin, body: { lines: [{ itemId, quantity: 4 }] } })
  assert.equal(order.status, 201)
  assert.equal(order.body.total, 50)
  assert.equal(auditCount('PURCHASE_ORDER'), before + 1)
  assert.equal((await api.call('GET', '/stock/purchase-orders', { token: admin })).body.length, 1)
})
