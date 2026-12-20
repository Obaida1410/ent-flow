// =========================================================
// Patients.jsx
// Find patients (doctor, nurse, receptionist). Only reception adds,
// edits, books and archives (v2.6: the doctor and assistant only view).
// Search covers name, phone, national id, file number and the
// guardian of a child. What each role may do is also checked by
// the backend.
// =========================================================
import { useEffect, useState } from 'react'
import { Search, Plus, Pencil, CalendarPlus, FolderOpen, Archive, ArchiveRestore } from 'lucide-react'
import { Card, Tag, Segmented } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty, Modal, useToast } from '../../components/feedback.jsx'
import { formatDate } from '../../components/clinical.jsx'
import PatientForm from '../../components/PatientForm.jsx'
import AppointmentForm from '../../components/AppointmentForm.jsx'
import { useClinic } from '../../context/ClinicContext.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

const FILTERS = {
  All: () => true,
  Children: (p) => p.isChild,
  Adults: (p) => !p.isChild,
}

export default function Patients({ user, onNavigate }) {
  const clinic = useClinic()
  const toast = useToast()
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const [filter, setFilter] = useState('All')
  const [editing, setEditing] = useState(null)      // null, 'new' or a patient
  const [booking, setBooking] = useState(null)
  const [archiving, setArchiving] = useState(null)

  // Search runs a moment after the user stops typing
  useEffect(() => {
    const timer = setTimeout(() => setTerm(text.trim()), 250)
    return () => clearTimeout(timer)
  }, [text])

  const [showArchived, setShowArchived] = useState(false)
  const { data, loading, error, reload } = useLoad(() => api.get('/patients', { q: term, limit: 200, ...(showArchived ? { archived: 'only' } : {}) }), [term, showArchived])

  const canEdit = user.role === 'receptionist'
  const canOpenRecord = ['doctor', 'nurse'].includes(user.role)
  const rows = (data || []).filter(FILTERS[filter])

  function openRecord(patient) {
    clinic.selectPatient(patient.id)
    onNavigate('record')
  }

  async function restore(patient) {
    try {
      await api.post(`/patients/${patient.id}/restore`)
      toast.success(`${patient.fullName} restored`)
      reload()
    } catch (err) {
      toast.error(err)
    }
  }

  async function archive() {
    try {
      await api.post(`/patients/${archiving.id}/archive`)
      toast.success(`${archiving.fullName} archived`)
      setArchiving(null)
      reload()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <div className="col">
      <div className="row between center">
        <div>
          <h1>Patients</h1>
          <p className="muted">{data ? `${rows.length} shown` : 'Loading'}{term ? ` for “${term}”` : ''}</p>
        </div>
        {canEdit && <button className="btn" onClick={() => setEditing('new')}><Plus size={14} /> Add patient</button>}
      </div>

      <Card>
        <div className="row between center" style={{ flexWrap: 'wrap' }}>
          <div className="search" style={{ flex: 1, maxWidth: 520 }}>
            <Search size={16} color="#64748b" />
            <input value={text} placeholder="Name, phone, national ID, file no. or guardian" onChange={(e) => setText(e.target.value)} autoFocus />
          </div>
          <div className="row center" style={{ gap: 8 }}>
            {canEdit && <button className={'btn small ' + (showArchived ? '' : 'outline')} onClick={() => setShowArchived(!showArchived)}><Archive size={13} /> {showArchived ? 'Showing archived' : 'Archived'}</button>}
            <Segmented options={Object.keys(FILTERS)} value={filter} onChange={setFilter} />
          </div>
        </div>

        {error && <div className="mt"><ErrorBox error={error} onRetry={reload} /></div>}
        {loading && !data && <div className="mt"><Loading /></div>}
        {data && rows.length === 0 && (
          <div className="mt"><Empty text="No patient found" action={canEdit && <button className="btn small" onClick={() => setEditing('new')}>+ Add patient</button>} /></div>
        )}
        {rows.length > 0 && (
          <div className="table-scroll">
            <table className="table mt">
              <thead>
                <tr><th>File no.</th><th>Name</th><th>Age</th><th>Sex</th><th>Phone</th><th>Payer</th><th>Updated</th><th></th></tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const selected = p.id === clinic.patientId
                  const cell = selected ? { background: 'var(--blue-soft)' } : undefined
                  return (
                    <tr key={p.id}>
                      <td style={cell}><b>{p.fileNo}</b></td>
                      <td style={cell}>
                        <b>{p.fullName}</b> {p.isChild && <Tag color="soft-amber">Child</Tag>}
                        {p.isChild && p.guardianName && <div className="small">Guardian: {p.guardianName}{p.guardianRelation ? ` (${p.guardianRelation})` : ''}</div>}
                      </td>
                      <td style={cell}>{p.age ?? '—'}</td>
                      <td style={cell}>{p.sex || '—'}</td>
                      <td style={cell}>{p.phone || p.guardianPhone || '—'}</td>
                      <td style={cell}>{p.payer || '—'}</td>
                      <td style={cell} className="small">{formatDate(p.updatedAt)}</td>
                      <td style={cell}>
                        <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                          {canOpenRecord && <button className="btn small" title="Open record" onClick={() => openRecord(p)}><FolderOpen size={13} /> Record</button>}
                          {showArchived && canEdit && <button className="btn small" title="Restore" onClick={() => restore(p)}><ArchiveRestore size={13} /> Restore</button>}
                          {!showArchived && canEdit && <button className="btn small outline" title="Edit" onClick={() => setEditing(p)}><Pencil size={13} /></button>}
                          {!showArchived && canEdit && <button className="btn small outline" title="Book appointment" onClick={() => setBooking(p)}><CalendarPlus size={13} /></button>}
                          {!showArchived && canEdit && <button className="btn small outline" title="Archive" onClick={() => setArchiving(p)}><Archive size={13} /></button>}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && (
        <PatientForm
          patient={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => { setEditing(null); clinic.selectPatient(saved.id); reload() }}
        />
      )}
      {booking && (
        <AppointmentForm
          initial={{ patientId: booking.id, patientName: booking.fullName }}
          onClose={() => setBooking(null)}
          onSaved={() => setBooking(null)}
        />
      )}
      {archiving && (
        <Modal
          title="Archive patient?"
          onClose={() => setArchiving(null)}
          width={440}
          footer={<><button className="btn outline" onClick={() => setArchiving(null)}>Cancel</button><button className="btn danger" onClick={archive}>Archive</button></>}
        >
          <p><b>{archiving.fullName}</b> will be hidden from searches. The record and its history are kept and the action is written to the audit log.</p>
        </Modal>
      )}
    </div>
  )
}
