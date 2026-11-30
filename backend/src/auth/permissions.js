// =========================================================
// permissions.js
// Who may do what. Every protected route names one permission;
// the requirePermission middleware checks it against this table.
// Hiding a button in the frontend is only a convenience: this table
// is what actually allows or refuses a request.
// =========================================================

const ROLES = ['doctor', 'receptionist', 'nurse', 'patient', 'admin']

const ROLE_LABELS = {
  doctor: 'Doctor',
  receptionist: 'Receptionist',
  nurse: 'Nurse / Audiologist',
  patient: 'Patient / Parent',
  admin: 'Clinic Administrator',
}

// Permissions marked "own" are limited by the service layer to the
// patient records linked to the signed-in patient account.
const PERMISSIONS = {
  doctor: [
    'patients:read', 'patients:write', 'patients:archive',
    'history:read', 'history:write',
    'visits:read', 'visits:write', 'vitals:write',
    'prescriptions:read', 'prescriptions:write',
    'appointments:read', 'appointments:write',
    'documents:read', 'documents:write', 'documents:delete', 'ocr:run',
    'transcription:run', 'ai:use', 'summaries:approve',
    'followups:read', 'followups:write', 'audiograms:read', 'audiograms:write',
    'referrals:read', 'referrals:write', 'surgery:read', 'surgery:write',
    'intake:read', 'drugs:search', 'notifications:read', 'help:chat', 'options:read',
  ],
  nurse: [
    'patients:read', 'history:read', 'visits:read', 'vitals:write',
    'appointments:read', 'documents:read', 'documents:write', 'ocr:run',
    'followups:read', 'audiograms:read', 'audiograms:write', 'surgery:read', 'surgery:write',
    'intake:read', 'drugs:search', 'notifications:read', 'help:chat', 'options:read', 'prescriptions:read',
  ],
  receptionist: [
    'patients:read', 'patients:write',
    'appointments:read', 'appointments:write',
    'documents:read', 'documents:write', 'ocr:run',
    'referrals:read', 'referrals:write', 'billing:write',
    'notifications:read', 'help:chat', 'options:read',
  ],
  patient: [
    'own:read', 'own:checkin', 'own:intake', 'own:urgent', 'own:appointments',
    'notifications:read', 'help:chat', 'options:read',
  ],
  admin: [
    'users:read', 'users:write', 'audit:read', 'reports:read', 'settings:write',
    'notifications:read', 'help:chat', 'options:read',
  ],
}

function can(role, permission) {
  return Boolean(PERMISSIONS[role] && PERMISSIONS[role].includes(permission))
}

module.exports = { ROLES, ROLE_LABELS, PERMISSIONS, can }
