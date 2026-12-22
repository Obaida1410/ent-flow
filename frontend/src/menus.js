// =========================================================
// menus.js
// Which pages each role sees in the sidebar. The backend enforces the
// same rules (auth/permissions.js); this list only decides what is shown.
// id    -> the key App.jsx uses to find the page
// label -> the text shown in the sidebar
// icon  -> an icon from the lucide-react library
// =========================================================
import {
  LayoutGrid, Calendar, Users, ClipboardList, Stethoscope, Pill, Bell, Ear, Send, ScanLine, Wallet,
  UserRound, ShieldCheck, ScrollText, Scissors, Newspaper, Package, Store,
} from 'lucide-react'

export const MENUS = {
  doctor: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
    { id: 'schedule', label: 'Schedule', icon: Calendar },
    { id: 'patients', label: 'Patients', icon: Users },
    { id: 'record', label: 'Patient record', icon: UserRound },
    { id: 'visit', label: 'Visit details', icon: ClipboardList },
    { id: 'consultation', label: 'Consultation', icon: Stethoscope },
    { id: 'prescription', label: 'Prescriptions', icon: Pill },
    { id: 'followup', label: 'Follow-up alerts', icon: Bell },
    { id: 'hearing', label: 'Hearing tools', icon: Ear },
    { id: 'surgery', label: 'Before surgery', icon: Scissors },
    { id: 'referrals', label: 'Referrals', icon: Send },
    { id: 'scan', label: 'Document scan', icon: ScanLine },
    { id: 'news', label: 'ENT news & events', icon: Newspaper },
  ],
  nurse: [
    { id: 'nurse', label: 'Today', icon: LayoutGrid },
    { id: 'patients', label: 'Patients', icon: Users },
    { id: 'record', label: 'Patient record', icon: UserRound },
    { id: 'hearing', label: 'Hearing tools', icon: Ear },
    { id: 'surgery', label: 'Before surgery', icon: Scissors },
    { id: 'scan', label: 'Document scan', icon: ScanLine },
    { id: 'followup', label: 'Follow-up', icon: Bell },
    { id: 'stock', label: 'Stock', icon: Package },
  ],
  receptionist: [
    { id: 'queue', label: 'Live queue', icon: LayoutGrid },
    { id: 'schedule', label: 'Schedule', icon: Calendar },
    { id: 'patients', label: 'Patients', icon: Users },
    { id: 'referrals', label: 'Referrals', icon: Send },
    { id: 'scan', label: 'Document scan', icon: ScanLine },
  ],
  admin: [
    { id: 'owner', label: 'Overview', icon: Wallet },
    { id: 'users', label: 'User management', icon: ShieldCheck },
    { id: 'audit', label: 'Audit logs', icon: ScrollText },
  ],
  pharmacist: [
    { id: 'pharmacy', label: 'Orders', icon: Store },
    { id: 'pharmacyProfile', label: 'Pharmacy profile', icon: UserRound },
  ],
}

// Roles that can open a patient record from the top search bar
export const RECORD_ROLES = ['doctor', 'nurse']
