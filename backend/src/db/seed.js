// =========================================================
// seed.js
//
// ensureInitialAdmin()  runs on every server start. If the database has
//   no users, it creates ONE administrator. The password comes from
//   ADMIN_PASSWORD in .env, or a random one is generated and written to
//   data/initial-admin.txt (never printed in logs, never in the code).
//
// npm run seed           deletes the database and recreates it with demo
//   staff, patients and visits. Demo passwords come from
//   SEED_DEMO_PASSWORD, or are generated and written to
//   data/demo-credentials.txt. These are normal accounts with bcrypt
//   hashes; there is no hard-coded login anywhere.
// =========================================================
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const config = require('../config')
const database = require('./database')
const { nextId } = require('../utils/ids')
const { now, dayKey } = require('../utils/dates')

const randomPassword = () => 'Ent-' + crypto.randomBytes(8).toString('base64url') + '9'

// ---------------------------------------------------------
// Fixed passwords (v2.6): the same username always gets the same
// password, so a reset or a new deployment keeps the same logins.
// Taken from, in order:
//   1. DEMO_ACCOUNTS in .env / the host's settings:
//        DEMO_ACCOUNTS=admin:Pass1,dr.mohammed:Pass2,...
//   2. data/demo-credentials.txt written by an earlier seed
// Any account not listed gets SEED_DEMO_PASSWORD or a random one.
// ---------------------------------------------------------
function credentialsFile() {
  return path.join(config.paths.data, 'demo-credentials.txt')
}

function fixedPasswords() {
  const map = {}
  try {
    const text = fs.readFileSync(credentialsFile(), 'utf8')
    for (const line of text.split(/\r?\n/)) {
      const m = line.trim().match(/^\S+\s+(\S+)\s+(\S+)$/)
      if (m && m[1] !== 'username') map[m[1]] = m[2]
    }
  } catch { /* no file yet */ }
  for (const pair of String(process.env.DEMO_ACCOUNTS || '').split(',')) {
    const i = pair.indexOf(':')
    if (i > 0) map[pair.slice(0, i).trim()] = pair.slice(i + 1).trim()
  }
  return map
}

function writeCredentials(users) {
  const lines = users.map((u) => `${u.role.padEnd(13)} ${u.username.padEnd(16)} ${u.password}`)
  fs.mkdirSync(config.paths.data, { recursive: true })
  fs.writeFileSync(credentialsFile(), `ENT Flow demo accounts\n\nrole          username         password\n${lines.join('\n')}\n`, { mode: 0o600 })
  return credentialsFile()
}


function createUser({ username, fullName, role, title, email = null, phone = null, password }) {
  const authService = require('../services/authService')
  password = password || fixedPasswords()[username] || process.env.SEED_DEMO_PASSWORD || randomPassword()
  const id = nextId('users')
  database.insert('users', {
    id, username, full_name: fullName, role, title, email, phone, password_hash: authService.hashPassword(password),
    is_active: 1, must_change_password: 0, created_at: now(), updated_at: now(), created_by: null,
  })
  return { id, username, fullName, role, password }
}

function ensureInitialAdmin() {
  const count = database.one('SELECT COUNT(*) AS n FROM users').n
  if (count > 0) return null
  const username = process.env.ADMIN_USERNAME || 'admin'
  const fixed = fixedPasswords()[username]
  const password = process.env.ADMIN_PASSWORD || fixed || randomPassword()
  const admin = createUser({ username, fullName: process.env.ADMIN_FULL_NAME || 'Clinic Administrator', role: 'admin', title: 'Clinic manager', password })
  if (!process.env.ADMIN_PASSWORD && !fixed) {
    fs.mkdirSync(config.paths.data, { recursive: true })
    const file = path.join(config.paths.data, 'initial-admin.txt')
    fs.writeFileSync(file, `Initial administrator\nusername: ${username}\npassword: ${password}\n\nSign in, then change this password and delete this file.\n`, { mode: 0o600 })
    console.log(`Created the initial administrator "${username}". The password is in ${file}`)
  }
  return admin
}

// ---------------------------------------------------------
// Demo data
// ---------------------------------------------------------
function localIso(daysFromToday, hhmm) {
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date()
  d.setDate(d.getDate() + daysFromToday)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}
const dateOnly = (daysFromToday) => dayKey(new Date(Date.now() + daysFromToday * 86400000))

function seedDemo() {
  const password = () => undefined   // createUser picks the fixed password for each username
  const staff = [
    createUser({ username: 'admin', fullName: 'Clinic Administrator', role: 'admin', title: 'Clinic manager', email: 'admin@entflow.local', password: password() }),
    createUser({ username: 'dr.mohammed', fullName: 'Dr. Mohammed Hassan', role: 'doctor', title: 'ENT consultant', email: 'dr.mohammed@entflow.local', password: password() }),
    createUser({ username: 'hana.samir', fullName: 'Hana Samir', role: 'receptionist', title: 'Receptionist', password: password() }),
    createUser({ username: 'nurse.amira', fullName: 'Amira Fouad', role: 'nurse', title: 'Nurse / audiologist', password: password() }),
  ]
  const [admin, doctor, reception, nurse] = staff
  const req = (user) => ({ user: { id: user.id, username: user.username, role: user.role, fullName: user.fullName }, requestId: 'seed', ip: '127.0.0.1' })
  const asDoctor = req(doctor)
  const asReception = req(reception)
  const asNurse = req(nurse)

  const patientService = require('../services/patientService')
  const userService = require('../services/userService')

  const p = (body) => patientService.create(asReception, body)
  const youssef = p({ fullName: 'Youssef Adel', sex: 'Male', dateOfBirth: '1992-03-12', phone: '+20 10 1234 5678', payer: 'Self-pay', language: 'Arabic', residence: 'Giza', occupation: 'Engineer', maritalStatus: 'Married' })
  const salma = p({ fullName: 'Salma Ibrahim', sex: 'Female', dateOfBirth: '1980-07-02', phone: '+20 11 2222 3344', payer: 'Insurance: Private insurance', language: 'Arabic', residence: 'Cairo' })
  const mariam = p({ fullName: 'Mariam Hassan', sex: 'Female', dateOfBirth: dateOnly(-7 * 365 - 40), isChild: true, guardianName: 'Hassan Mahmoud', guardianRelation: 'Father', guardianPhone: '+20 12 5555 0101', guardianOccupation: 'Teacher', schoolGrade: 'Primary 1-3', weightKg: 22, payer: 'Self-pay', language: 'Arabic' })
  const omar = p({ fullName: 'Omar Khaled', sex: 'Male', dateOfBirth: '1975-01-20', phone: '+20 10 7777 8899', payer: 'Insurance: Company contract', occupation: 'Teacher' })
  const nour = p({ fullName: 'Nour Salah', sex: 'Female', dateOfBirth: '1996-11-05', phone: '+20 12 3434 5656', payer: 'Self-pay' })
  const karim = p({ fullName: 'Karim Fathy', sex: 'Male', dateOfBirth: '1988-04-14', phone: '+20 10 9090 1212', payer: 'Insurance: Private insurance' })
  const laila = p({ fullName: 'Laila Mostafa', sex: 'Female', dateOfBirth: '1990-09-30', phone: '+20 11 4545 6767', payer: 'Insurance: Private insurance' })
  const ahmed = p({ fullName: 'Ahmed Ezz', sex: 'Male', dateOfBirth: '1969-12-01', phone: '+20 10 1111 0000', payer: 'Self-pay' })

  // A parent account for Mariam and a patient account for Youssef
  const parentPassword = password()
  const parent = createUser({ username: '+201255550101', fullName: 'Hassan Mahmoud', role: 'patient', title: 'Parent / guardian', phone: '+20 12 5555 0101', password: parentPassword })
  userService.linkPatient(parent.id, mariam.id, 'Father')
  const youssefUser = createUser({ username: '+201012345678', fullName: 'Youssef Adel', role: 'patient', title: 'Patient', phone: '+20 10 1234 5678', password: password() })
  userService.linkPatient(youssefUser.id, youssef.id, 'Self')

  // History, allergies, medications
  patientService.addAllergy(asDoctor, youssef.id, { type: 'Drug', substance: 'Penicillin', reaction: 'Rash', severity: 'Moderate' })
  patientService.addAllergy(asDoctor, youssef.id, { type: 'Environment', substance: 'Dust mites', reaction: 'Sneezing / nasal blockage', severity: 'Mild' })
  patientService.addMedication(asDoctor, youssef.id, { name: 'Cetirizine 10 mg tablets', dose: '1 tablet at night', status: 'Continue' })
  patientService.saveHistory(asDoctor, youssef.id, {
    residence: 'Giza', maritalStatus: 'Married', work: 'Engineer', habits: ['Ex-smoker'], cigarettesPerDay: 10, smokingYears: 6, tele: '+20 10 1234 5678',
    medicalProblems: ['Allergic rhinitis'], drugs: ['Cetirizine 10 mg tablets'], operationsNotRelated: ['Appendectomy'], operationsRelated: ['None'], familyHistory: ['Allergy / atopy'],
  })
  patientService.saveHistory(asDoctor, mariam.id, { medicalProblems: ['None'], operationsRelated: ['Adenotonsillectomy'], familyHistory: ['None'], maritalStatus: 'Child (not applicable)' })

  // Each feature module adds its own demo data (files in db/seeds/, in name order).
  // A module that is not merged yet simply has no seed file.
  // v2.6: a seed module can add accounts with ctx.createUser and list them in
  // ctx.extraUsers so they go into demo-credentials.txt (e.g. the partner pharmacist)
  const ctx = {
    createUser, extraUsers: [],
    staff: { admin, doctor, reception, nurse }, parent, req, asDoctor, asReception, asNurse, localIso, dateOnly,
    patients: { youssef, salma, mariam, omar, nour, karim, laila, ahmed },
  }
  const seedsDir = path.join(__dirname, 'seeds')
  if (fs.existsSync(seedsDir)) {
    for (const file of fs.readdirSync(seedsDir).filter((f) => f.endsWith('.js')).sort()) require(path.join(seedsDir, file)).seed(ctx)
  }

  return { staff: [...staff, ...ctx.extraUsers], patients: [parent, youssefUser], parentPassword }
}

function resetAndSeed() {
  const file = config.paths.database
  database.close()
  for (const suffix of ['', '-wal', '-shm']) fs.rmSync(file + suffix, { force: true })
  database.open()
  require('./migrate').migrate()
  const { staff, patients } = seedDemo()
  const out = writeCredentials([...staff, ...patients])
  console.log(`Demo data created. Accounts and passwords: ${out}`)
}

// On server start (deployments): if the database is empty and
// SEED_DEMO_ON_EMPTY=true, create the demo clinic with the fixed passwords
// instead of a lone administrator. Returns true when it seeded.
function seedIfEmpty() {
  if (process.env.SEED_DEMO_ON_EMPTY !== 'true') return false
  if (database.one('SELECT COUNT(*) AS n FROM users').n > 0) return false
  const { staff, patients } = seedDemo()
  writeCredentials([...staff, ...patients])
  console.log(`Empty database: demo clinic created with ${staff.length + patients.length} accounts (fixed passwords).`)
  return true
}

// npm run accounts: prints the DEMO_ACCOUNTS line to paste into the host's settings
function printAccountsLine() {
  const map = fixedPasswords()
  const names = Object.keys(map)
  if (!names.length) return console.log('No accounts found. Run "npm run seed" first, or set DEMO_ACCOUNTS.')
  console.log('DEMO_ACCOUNTS=' + names.map((n) => `${n}:${map[n]}`).join(','))
}

if (require.main === module) {
  if (process.argv.includes('--reset')) resetAndSeed()
  else if (process.argv.includes('--accounts')) printAccountsLine()
  else console.log('Use: npm run seed  (deletes ALL data and recreates the demo data)')
}

module.exports = { ensureInitialAdmin, seedDemo, resetAndSeed, seedIfEmpty, fixedPasswords }
