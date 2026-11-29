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

function createUser({ username, fullName, role, title, email = null, phone = null, password }) {
  const authService = require('../services/authService')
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
  const password = process.env.ADMIN_PASSWORD || randomPassword()
  const admin = createUser({ username, fullName: process.env.ADMIN_FULL_NAME || 'Clinic Administrator', role: 'admin', title: 'Clinic manager', password })
  if (!process.env.ADMIN_PASSWORD) {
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
  const password = () => process.env.SEED_DEMO_PASSWORD || randomPassword()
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
  const salma = p({ fullName: 'Salma Ibrahim', sex: 'Female', dateOfBirth: '1980-07-02', phone: '+20 11 2222 3344', payer: 'Private insurance', language: 'Arabic', residence: 'Cairo' })
  const mariam = p({ fullName: 'Mariam Hassan', sex: 'Female', dateOfBirth: dateOnly(-7 * 365 - 40), isChild: true, guardianName: 'Hassan Mahmoud', guardianRelation: 'Father', guardianPhone: '+20 12 5555 0101', guardianOccupation: 'Teacher', schoolGrade: 'Primary 1-3', weightKg: 22, payer: 'Self-pay', language: 'Arabic' })
  const omar = p({ fullName: 'Omar Khaled', sex: 'Male', dateOfBirth: '1975-01-20', phone: '+20 10 7777 8899', payer: 'Company contract', occupation: 'Teacher' })
  const nour = p({ fullName: 'Nour Salah', sex: 'Female', dateOfBirth: '1996-11-05', phone: '+20 12 3434 5656', payer: 'Self-pay' })
  const karim = p({ fullName: 'Karim Fathy', sex: 'Male', dateOfBirth: '1988-04-14', phone: '+20 10 9090 1212', payer: 'Private insurance' })
  const laila = p({ fullName: 'Laila Mostafa', sex: 'Female', dateOfBirth: '1990-09-30', phone: '+20 11 4545 6767', payer: 'Private insurance' })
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
  const ctx = {
    staff: { admin, doctor, reception, nurse }, parent, req, asDoctor, asReception, asNurse, localIso, dateOnly,
    patients: { youssef, salma, mariam, omar, nour, karim, laila, ahmed },
  }
  const seedsDir = path.join(__dirname, 'seeds')
  if (fs.existsSync(seedsDir)) {
    for (const file of fs.readdirSync(seedsDir).filter((f) => f.endsWith('.js')).sort()) require(path.join(seedsDir, file)).seed(ctx)
  }

  return { staff, patients: [parent, youssefUser], parentPassword }
}

function resetAndSeed() {
  const file = config.paths.database
  database.close()
  for (const suffix of ['', '-wal', '-shm']) fs.rmSync(file + suffix, { force: true })
  database.open()
  require('./migrate').migrate()
  const { staff, patients } = seedDemo()
  const lines = [...staff, ...patients].map((u) => `${u.role.padEnd(13)} ${u.username.padEnd(16)} ${u.password}`)
  fs.mkdirSync(config.paths.data, { recursive: true })
  const out = path.join(config.paths.data, 'demo-credentials.txt')
  fs.writeFileSync(out, `ENT Flow demo accounts (local development only)\n\nrole          username         password\n${lines.join('\n')}\n`, { mode: 0o600 })
  console.log(`Demo data created. Accounts and passwords: ${out}`)
}

if (require.main === module) {
  if (process.argv.includes('--reset')) resetAndSeed()
  else console.log('Use: npm run seed  (deletes ALL data and recreates the demo data)')
}

module.exports = { ensureInitialAdmin, seedDemo, resetAndSeed }
