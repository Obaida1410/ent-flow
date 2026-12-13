// Demo data for the pharmacy link (Member 3, v2.6): one partner
// pharmacist account. It is listed in data/demo-credentials.txt.
function seed({ createUser, extraUsers }) {
  extraUsers.push(createUser({ username: 'pharmacy.nile', fullName: 'Mona Adel', role: 'pharmacist', title: 'Nile Pharmacy (partner)' }))
}

module.exports = { seed }
