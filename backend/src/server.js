// =========================================================
// server.js
// Starts the backend: applies database migrations, creates the first
// administrator if the database has no users, then listens on PORT.
// =========================================================
const config = require('./config')
const database = require('./db/database')
const { migrate } = require('./db/migrate')
const { ensureInitialAdmin, seedIfEmpty } = require('./db/seed')
const { createApp } = require('./app')

database.open()
const applied = migrate()
if (applied.length) console.log('Database migrations applied:', applied.join(', '))
if (!seedIfEmpty()) ensureInitialAdmin()

const app = createApp()

// v2.6: in-app appointment reminders the day before (every 15 minutes).
// The reminder job lives in the front-desk module; skip it if that module is not merged yet.
let sendDueReminders = null
try { ({ sendDueReminders } = require('./services/frontDeskService')) } catch { /* front-desk v2.6 not merged yet */ }
if (sendDueReminders) {
  const remind = () => { try { const n = sendDueReminders(); if (n) console.log(`Sent ${n} appointment reminder(s)`) } catch (err) { console.error('Reminders failed:', err.message) } }
  remind()
  setInterval(remind, 15 * 60000).unref()
}
const server = app.listen(config.port, () => {
  console.log(`ENT Flow backend listening on http://localhost:${config.port}`)
  console.log(`AI: ${config.ai.enabled ? `${config.ai.model} (fallback ${config.ai.fallbackModel})` : 'not configured'} | Transcription: in the browser (Web Speech API)`)
})

function shutdown() {
  server.close(() => {
    database.close()
    process.exit(0)
  })
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
