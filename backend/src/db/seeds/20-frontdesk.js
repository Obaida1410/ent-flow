// Demo data for the front desk module (Member 2): audiogram, today's
// queue and the week's appointments, referrals, a surgery checklist,
// stock items and paid invoices for the clinic overview.
const database = require('../database')
const { nextId } = require('../../utils/ids')
const { now } = require('../../utils/dates')

function seed({ staff, patients, asDoctor, asReception, asNurse, localIso, dateOnly }) {
  const appointmentService = require('../../services/appointmentService')
  const clinicService = require('../../services/clinicService')
  const { doctor, reception } = staff
  const { youssef, salma, mariam, omar, nour, karim, laila, ahmed } = patients

  clinicService.createAudiogram(asNurse, { patientId: youssef.id, testDate: dateOnly(0), right: [20, 25, 30, 40, 50, 55], left: [15, 15, 20, 20, 25, 30], tympanometryRight: 'Type B', tympanometryLeft: 'Type A' })

  // Today's queue
  const book = (patient, hhmm, extra) => appointmentService.create(asReception, { patientId: patient.id, doctorId: doctor.id, startsAt: localIso(0, hhmm), ...extra })
  const a1 = book(youssef, '09:00', { reason: 'Ear', visitType: 'Follow-up', room: 'Room 2' })
  const a2 = book(salma, '09:20', { reason: 'Hearing', visitType: 'Urgent', room: 'Room 1', flag: 'Urgent' })
  book(mariam, '09:40', { reason: 'Child, post-op', visitType: 'Post-operative review', room: 'Room 2' })
  book(omar, '10:00', { reason: 'Voice', visitType: 'New consultation', flag: 'Referral in' })
  book(nour, '10:20', { reason: 'Nose', visitType: 'New consultation', flag: 'No-show risk' })
  book(karim, '10:40', { reason: 'Throat', visitType: 'Follow-up' })
  book(laila, '11:00', { reason: 'Ear', visitType: 'Follow-up', flag: 'Insurance' })
  const a8 = book(ahmed, '08:30', { reason: 'Ear', visitType: 'Ear cleaning' })
  appointmentService.update(asReception, a1.id, { status: 'Checked in' })
  appointmentService.update(asReception, a2.id, { status: 'Waiting' })
  appointmentService.update(asDoctor, a8.id, { status: 'Completed' })
  // The rest of the week
  const week = [[1, '09:00', karim], [1, '10:00', laila], [2, '09:30', omar], [2, '11:00', nour], [3, '09:00', salma], [4, '10:30', youssef], [-1, '09:00', ahmed], [-1, '10:00', laila]]
  for (const [day, time, patient] of week) appointmentService.create(asReception, { patientId: patient.id, doctorId: doctor.id, startsAt: localIso(day, time), reason: 'Follow-up', visitType: 'Follow-up' })

  // Referrals
  clinicService.saveReferral(asReception, null, { patientId: omar.id, direction: 'Incoming', counterpart: 'Dr. Sherif Kamal, family medicine', reason: 'Hoarseness over 4 weeks', status: 'Booked' })
  clinicService.saveReferral(asReception, null, { patientId: nour.id, direction: 'Incoming', counterpart: 'Al Salam polyclinic', reason: 'Nasal obstruction', status: 'Letter scanned' })
  clinicService.saveReferral(asDoctor, null, { patientId: salma.id, direction: 'Outgoing', counterpart: 'Cochlear implant centre', reason: 'Profound loss, left', status: 'Appointment made' })

  // Before your surgery
  clinicService.createPrep(asDoctor, { patientId: karim.id, procedure: 'Septoplasty', surgeryDate: dateOnly(12), arrivalTime: '07:30' })

  // Stock and invoices for the overview
  const stock = [['Ear specula, 4 mm', 12, 50, null], ['Nasal packing', 40, 10, dateOnly(9)], ['Saline 500 ml', 18, 20, null], ['Ear irrigation syringes', 9, 10, null], ['Tongue depressors', 400, 100, null]]
  for (const [name, quantity, minimum, expires] of stock) database.insert('stock_items', { id: nextId('stock_items'), name, quantity, minimum, expires_at: expires, updated_at: now() })
  const billed = [youssef, salma, omar, nour, karim, laila, ahmed]
  for (let m = 7; m >= 0; m--) {
    const count = 6 + ((m * 3) % 5)
    for (let i = 0; i < count; i++) {
      const date = new Date()
      date.setMonth(date.getMonth() - m, Math.min(27, 2 + i * 3))
      if (date > new Date()) continue
      database.insert('invoices', { id: nextId('invoices'), patient_id: billed[i % billed.length].id, items: [{ name: 'Consultation', amount: 600 }], amount: 600 + (i % 3) * 250, status: 'Paid', created_by: reception.id, created_at: date.toISOString(), paid_at: date.toISOString() })
    }
  }
}

module.exports = { seed }
