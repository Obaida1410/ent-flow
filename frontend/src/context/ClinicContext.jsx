// =========================================================
// ClinicContext.jsx
// Remembers which patient (and visit) the staff member is working on,
// so Patient record, Visit details, Consultation, Prescriptions and
// Hearing tools all show the same person. Kept in sessionStorage so a
// reload does not lose it; cleared on sign-out.
// =========================================================
import { createContext, useContext, useState } from 'react'

const KEY = 'ent-flow-selection'
const ClinicContext = createContext(null)

export function useClinic() {
  return useContext(ClinicContext)
}

function read() {
  try { return JSON.parse(sessionStorage.getItem(KEY)) || {} } catch { return {} }
}

export function ClinicProvider({ children }) {
  const [selection, setSelectionState] = useState(read)

  function setSelection(next) {
    setSelectionState(next)
    try { sessionStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private window: kept in memory only */ }
  }

  const value = {
    patientId: selection.patientId || null,
    visitId: selection.visitId || null,
    appointmentId: selection.appointmentId || null,
    // Choosing another patient forgets the previous visit
    selectPatient: (patientId) => setSelection({ patientId, visitId: null, appointmentId: null }),
    selectVisit: (patientId, visitId, appointmentId = null) => setSelection({ patientId, visitId, appointmentId }),
    clear: () => setSelection({}),
  }
  return <ClinicContext.Provider value={value}>{children}</ClinicContext.Provider>
}
