// Demo data for the consultation module (Member 3): a previous,
// completed visit for Youssef (two months ago) with its prescription.
const database = require('../database')

function seed({ patients, asDoctor, localIso }) {
  const visitService = require('../../services/visitService')
  const prescriptionService = require('../../services/prescriptionService')
  const { youssef } = patients

  const oldVisit = visitService.create(asDoctor, { patientId: youssef.id })
  database.update('visits', oldVisit.id, { visit_date: localIso(-70, '10:00'), created_at: localIso(-70, '10:00') })
  visitService.update(asDoctor, oldVisit.id, { sheet: { complaint: ['Ear pain (otalgia)'], complaintDuration: '3 days', diagnosis: ['Acute otitis externa (H60.5)'], earTenderness: { right: 'Tragal tenderness', left: 'None' }, treatment: ['Topical ear drops'], followUp: 'After 1 week' } })
  prescriptionService.create(asDoctor, { patientId: youssef.id, visitId: oldVisit.id, items: [{ drug: 'Ciprofloxacin 0.3% ear drops', dose: '4 drops', route: 'Otic (ear)', frequency: 'Twice daily', duration: '7 days', instructions: 'In the right ear' }], advice: ['Keep the ear dry'] })
  visitService.complete(asDoctor, oldVisit.id)
}

module.exports = { seed }
