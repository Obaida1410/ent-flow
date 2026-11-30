// =========================================================
// AuditLogs.jsx
// Administrator only. Searches the audit log (who did what, when, to
// which record, and whether it worked), shows one event in detail and
// exports the filtered list as CSV. Audit records are written by the
// backend only and cannot be edited or deleted.
// =========================================================
import { useState } from 'react'
import { Download, Filter, RotateCcw, Lock, ChevronLeft, ChevronRight } from 'lucide-react'
import { Card, Tag } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty, Modal, useToast } from '../../components/feedback.jsx'
import { Combo, Field } from '../../components/fields.jsx'
import { formatDateTime } from '../../components/clinical.jsx'
import { api, downloadFile } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

const PAGE_SIZE = 25
const ROLES = ['doctor', 'receptionist', 'nurse', 'patient', 'admin']
const ENTITY_TYPES = ['user', 'patient', 'visit', 'prescription', 'appointment', 'document', 'summary', 'suggestion', 'transcript', 'followup', 'referral', 'surgery_prep', 'audiogram', 'session', 'invoice']
const EMPTY_FILTERS = { username: '', role: '', category: '', action: '', entityType: '', entityId: '', result: '', from: '', to: '' }

// Builds "?a=1&b=2" from the filled-in filters
function queryString(filters) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value)
  return params.toString()
}

export default function AuditLogs() {
  const toast = useToast()
  const [draft, setDraft] = useState(EMPTY_FILTERS)   // what is typed in the filter row
  const [filters, setFilters] = useState(EMPTY_FILTERS) // what was applied
  const [page, setPage] = useState(1)
  const [openEvent, setOpenEvent] = useState(null)
  const actions = useLoad(() => api.get('/admin/audit/actions'), [])
  const log = useLoad(() => api.get('/admin/audit', { ...filters, page, pageSize: PAGE_SIZE }), [filters, page])
  const set = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }))

  function apply(e) {
    e.preventDefault()
    setPage(1)
    setFilters({ ...draft })
  }

  function reset() {
    setDraft(EMPTY_FILTERS)
    setFilters(EMPTY_FILTERS)
    setPage(1)
  }

  async function exportCsv() {
    try {
      const qs = queryString(filters)
      await downloadFile('/admin/audit/export' + (qs ? '?' + qs : ''), `audit-log-${new Date().toISOString().slice(0, 10)}.csv`)
      toast.success('Audit report exported')
    } catch (err) {
      toast.error(err)
    }
  }

  const data = log.data
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1

  return (
    <div className="col">
      <div className="row between center">
        <div>
          <h1>Audit logs</h1>
          <p className="muted">Sign-ins, record changes, clinical actions and administration, recorded by the server.</p>
        </div>
        <button className="btn" onClick={exportCsv}><Download size={14} /> Export CSV</button>
      </div>

      <div className="card inner row center">
        <Lock size={16} />
        <span className="muted">Audit records are append-only: nobody, including administrators, can edit or delete them. Passwords, tokens and medical content are never stored here.</span>
      </div>

      <Card>
        <form onSubmit={apply}>
          <div className="filters">
            <Field label="User"><input className="field" value={draft.username} onChange={(e) => set('username')(e.target.value)} placeholder="Username" /></Field>
            <Field label="Role"><Combo options={ROLES} value={draft.role} onChange={set('role')} placeholder="Any role" allowCustom={false} /></Field>
            <Field label="Category"><Combo options={(actions.data && actions.data.categories) || []} value={draft.category} onChange={set('category')} placeholder="Any category" allowCustom={false} /></Field>
            <Field label="Action"><Combo options={(actions.data && actions.data.actions) || []} value={draft.action} onChange={set('action')} placeholder="Any action" allowCustom={false} /></Field>
            <Field label="Entity"><Combo options={ENTITY_TYPES} value={draft.entityType} onChange={set('entityType')} placeholder="Any entity" allowCustom={false} /></Field>
            <Field label="Record ID"><input className="field" value={draft.entityId} onChange={(e) => set('entityId')(e.target.value.trim())} placeholder="e.g. P-000001" /></Field>
            <Field label="Result"><Combo options={['Success', 'Failure']} value={draft.result} onChange={set('result')} placeholder="Any result" allowCustom={false} /></Field>
            <Field label="From"><input className="field" type="date" value={draft.from} onChange={(e) => set('from')(e.target.value)} /></Field>
            <Field label="To"><input className="field" type="date" value={draft.to} onChange={(e) => set('to')(e.target.value)} /></Field>
          </div>
          <div className="row mt" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn outline" onClick={reset}><RotateCcw size={13} /> Reset</button>
            <button className="btn"><Filter size={13} /> Apply filters</button>
          </div>
        </form>
      </Card>

      <Card>
        {log.error && <ErrorBox error={log.error} onRetry={log.reload} />}
        {log.loading && !data && <Loading />}
        {data && data.items.length === 0 && <Empty text="No audit events match these filters" />}
        {data && data.items.length > 0 && (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Time</th><th>User</th><th>Role</th><th>Action</th><th>Entity</th><th>Result</th><th>Description</th></tr>
              </thead>
              <tbody>
                {data.items.map((e) => (
                  <tr key={e.event_id} className="clickable" onClick={() => setOpenEvent(e.event_id)}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(e.occurred_at)}</td>
                    <td>{e.username || <span className="small">unknown</span>}</td>
                    <td>{e.user_role || '—'}</td>
                    <td><Tag color={e.result === 'Failure' ? 'red' : 'soft-blue'}>{e.action}</Tag></td>
                    <td>{e.entity_type ? <>{e.entity_type}<div className="small">{e.entity_id}</div></> : '—'}</td>
                    <td><Tag color={e.result === 'Failure' ? 'red' : 'green'}>{e.result}</Tag></td>
                    <td className="small">{e.description || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && (
          <div className="pager">
            <span className="small">{data.total} events · page {data.page} of {pages}</span>
            <button className="btn small outline" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={14} /> Previous</button>
            <button className="btn small outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next <ChevronRight size={14} /></button>
          </div>
        )}
      </Card>

      {openEvent && <EventDetails eventId={openEvent} onClose={() => setOpenEvent(null)} />}
    </div>
  )
}

function EventDetails({ eventId, onClose }) {
  const { data, loading, error } = useLoad(() => api.get(`/admin/audit/${eventId}`), [eventId])
  const rows = data ? [
    ['Event ID', data.event_id], ['Time', `${formatDateTime(data.occurred_at)} (${data.occurred_at})`], ['User', data.username || '—'],
    ['User ID', data.user_id || '—'], ['Role at the time', data.user_role || '—'], ['Action', data.action], ['Category', data.category],
    ['Entity', data.entity_type ? `${data.entity_type} ${data.entity_id || ''}` : '—'], ['Result', data.result], ['Description', data.description || '—'],
    ['Request ID', data.request_id || '—'], ['IP address', data.ip_address || '—'],
  ] : []
  return (
    <Modal title="Audit event" onClose={onClose} width={620}>
      {loading && <Loading />}
      <ErrorBox error={error} />
      {data && (
        <div className="col">
          <div className="table-scroll"><table className="data-table">
            <tbody>
              {rows.map(([label, value]) => (
                <tr key={label}><td className="small" style={{ width: 150 }}>{label}</td><td>{value}</td></tr>
              ))}
            </tbody>
          </table></div>
          <div>
            <div className="label">Metadata</div>
            <div className="code">{data.metadata ? JSON.stringify(data.metadata, null, 2) : 'None'}</div>
          </div>
        </div>
      )}
    </Modal>
  )
}
