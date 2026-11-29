// Starts the backend (port 4000) and the frontend dev server (port 5173)
// together. Stop both with Ctrl + C.
const { spawn } = require('child_process')
const path = require('path')

const root = path.join(__dirname, '..')
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'

function run(name, cwd, args) {
  const child = spawn(npm, args, { cwd: path.join(root, cwd), stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' })
  const prefix = (line) => line && console.log(`[${name}] ${line}`)
  child.stdout.on('data', (d) => d.toString().split('\n').forEach(prefix))
  child.stderr.on('data', (d) => d.toString().split('\n').forEach(prefix))
  child.on('exit', (code) => console.log(`[${name}] stopped (${code})`))
  return child
}

const children = [run('backend', 'backend', ['run', 'dev']), run('frontend', 'frontend', ['run', 'dev'])]
process.on('SIGINT', () => {
  children.forEach((c) => c.kill())
  process.exit(0)
})
