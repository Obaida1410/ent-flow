// =========================================================
// server.js
// Starts the backend: applies database migrations, creates the first
// administrator if the database has no users, then listens on PORT.
// =========================================================
const config = require('./config')
const database = require('./db/database')
const { migrate } = require('./db/migrate')
const { ensureInitialAdmin } = require('./db/seed')
const { createApp } = require('./app')

database.open()
const applied = migrate()
if (applied.length) console.log('Database migrations applied:', applied.join(', '))
ensureInitialAdmin()

const app = createApp()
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
