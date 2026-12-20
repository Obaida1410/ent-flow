// Copies GEMINI_API_KEY from backend/.env to the Railway server.
// Run from the project folder:  node scripts/set-ai-key.js
// The key is passed on stdin, so it is never printed or shown in a command line.
// Railway restarts the server by itself after the change.
const fs = require('fs')
const path = require('path')
const { spawnSync } = require('child_process')

const envFile = path.join(__dirname, '..', 'backend', '.env')
const line = fs.readFileSync(envFile, 'utf8').split(/\r?\n/).find((l) => l.startsWith('GEMINI_API_KEY='))
const key = line ? line.slice('GEMINI_API_KEY='.length).trim() : ''
if (!key) {
  console.error('No GEMINI_API_KEY in backend/.env')
  process.exit(1)
}
const result = spawnSync('npx', ['-y', '@railway/cli', 'variables', '--set-from-stdin', 'GEMINI_API_KEY'], {
  cwd: path.join(__dirname, '..'), input: key, stdio: ['pipe', 'inherit', 'inherit'], shell: process.platform === 'win32',
})
if (result.status === 0) console.log('AI key set on Railway. The server restarts in about a minute.')
process.exit(result.status || 0)
