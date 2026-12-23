// =========================================================
// permissions.js
// Who may do what. Every protected route names one permission;
// the requirePermission middleware checks it against this table.
// Hiding a button in the frontend is only a convenience: this table
// is what actually allows or refuses a request.
// =========================================================

const ROLES = ['doctor', 'receptionist', 'nurse', 'patient', 'admin', 'pharmacist']

const ROLE_LABELS = {
  doctor: 'Doctor',
  receptionist: 'Receptionist',
  nurse: 'Nurse / Audiologist',
  patient: 'Patient / Parent',
  admin: 'Clinic Administrator',
  pharmacist: 'Partner pharmacist',
}

// Permissions marked "own" are limited by the service layer to the
// patient records linked to the signed-in patient account.
const PERMISSIONS = {
  doctor: [
    // v2.6: the doctor no longer edits patient details, books
    // appointments or records vitals (reception / assistant do that)
    'patients:read',
    'history:read', 'history:write',
    'visits:read', 'visits:write',
    'prescriptions:read', 'prescriptions:write',
    'appointments:read',
    'documents:read', 'documents:write', 'documents:delete', 'ocr:run',
    'transcription:run', 'ai:use', 'summaries:approve',
    'followups:read', 'followups:write', 'audiograms:read', 'audiograms:write', 'labs:read', 'labs:write',
    'referrals:read', 'referrals:write', 'surgery:read', 'surgery:write',
    'intake:read', 'drugs:search', 'notifications:read', 'help:chat', 'options:read', 'stock:read',
    'vitals:request', 'urgent:read',
  ],
  nurse: [
    'patients:read', 'history:read', 'visits:read', 'vitals:write',
    'appointments:read', 'documents:read', 'documents:write', 'ocr:run',
    'followups:read', 'followups:create', 'audiograms:read', 'audiograms:write', 'surgery:read', 'surgery:write', 'labs:read', 'labs:write',
    'intake:read', 'drugs:search', 'notifications:read', 'help:chat', 'options:read', 'prescriptions:read',
    'stock:read', 'stock:write',
  ],
  receptionist: [
    'patients:read', 'patients:write', 'patients:archive',
    'appointments:read', 'appointments:write', 'intake:read',
    'documents:read', 'documents:write', 'ocr:run',
    'referrals:read', 'referrals:write', 'billing:write',
    'notifications:read', 'help:chat', 'options:read', 'urgent:read', 'urgent:write', 'reminders:write',
  ],
  patient: [
    'own:read', 'own:checkin', 'own:intake', 'own:urgent', 'own:appointments', 'own:book', 'own:profile',
    'notifications:read', 'help:chat', 'options:read',
  ],
  admin: [
    'users:read', 'users:write', 'audit:read', 'reports:read', 'settings:write', 'stock:read', 'stock:price', 'stock:order',
    'notifications:read', 'help:chat', 'options:read',
  ],
  // v2.6: partner pharmacy. Only sees prescriptions sent to it or opened by its QR code.
  pharmacist: [
    'rx:verify', 'rx:dispense', 'notifications:read', 'help:chat', 'options:read',
  ],
}

function can(role, permission) {
  return Boolean(PERMISSIONS[role] && PERMISSIONS[role].includes(permission))
}

module.exports = { ROLES, ROLE_LABELS, PERMISSIONS, can }
