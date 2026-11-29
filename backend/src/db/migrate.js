// =========================================================
// migrate.js
// Applies the .sql files in db/migrations in name order, once each.
// Applied files are remembered in the schema_migrations table.
// Run on its own with: npm run migrate
// =========================================================
const fs = require('fs')
const path = require('path')
const database = require('./database')

const MIGRATIONS_DIR = path.join(__dirname, 'migrations')

function migrate() {
  const db = database.get()
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)')
  const applied = new Set(database.all('SELECT name FROM schema_migrations').map((r) => r.name))
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()
  const newlyApplied = []
  for (const file of files) {
    if (applied.has(file)) continue
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8')
    database.transaction(() => {
      db.exec(sql)
      database.run('INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)', file, new Date().toISOString())
    })
    newlyApplied.push(file)
  }
  return newlyApplied
}

if (require.main === module) {
  const done = migrate()
  console.log(done.length ? `Applied: ${done.join(', ')}` : 'Database is up to date.')
}

module.exports = { migrate }
