// Demo data for the patient care module (Member 4): follow-up programs
// and daily check-ins (one of them red, so the doctor gets an alert).
function seed({ patients, parent, req, asDoctor, dateOnly }) {
  const followupService = require('../../services/followupService')
  const { salma, mariam, karim, laila } = patients

  const fuMariam = followupService.create(asDoctor, { patientId: mariam.id, program: 'Post-tonsillectomy', startDate: dateOnly(-5), daysTotal: 14 })
  followupService.submitCheckin(req(parent), fuMariam.id, { pain: 5, bleeding: 'Streaks', fluids: 'With difficulty', temperature: 37.8, note: 'a little fresh blood after dinner' })
  const fuSalma = followupService.create(asDoctor, { patientId: salma.id, program: 'Sudden hearing loss', startDate: dateOnly(-3), daysTotal: 14 })
  followupService.submitCheckin(asDoctor, fuSalma.id, { pain: 0, bleeding: 'None', fluids: 'Yes', temperature: 36.9, note: 'Hearing self-rating fell from 6 to 4' })
  followupService.create(asDoctor, { patientId: karim.id, program: 'Post-septoplasty', startDate: dateOnly(-3), daysTotal: 10 })
  const fuLaila = followupService.create(asDoctor, { patientId: laila.id, program: 'Ear infection', startDate: dateOnly(-1), daysTotal: 7 })
  followupService.submitCheckin(asDoctor, fuLaila.id, { pain: 3, bleeding: 'None', fluids: 'Yes', temperature: 36.8 })
}

module.exports = { seed }
