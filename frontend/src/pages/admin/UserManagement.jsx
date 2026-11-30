// =========================================================
// UserManagement.jsx
// Administrator only. Lists accounts with search and filters, creates
// accounts, changes roles, activates / deactivates and resets passwords.
// The backend enforces every rule; the screen only disables the controls
// the backend would refuse (an administrator changing their own role or
// deactivating their own account).
// =========================================================
import { useEffect, useState } from 'react'
import { Plus, Search, KeyRound, Pencil, Power, Copy, ChevronDown, ChevronUp, X, AlertTriangle } from 'lucide-react'
import { Card, Tag, Segmented } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty, Modal, useToast } from '../../components/feedback.jsx'
import { Combo, Field } from '../../components/fields.jsx'
import PatientPicker from '../../components/PatientPicker.jsx'
import { formatDate, formatDateTime } from '../../components/clinical.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

const ROLE_COLORS = { doctor: 'blue', nurse: 'soft-blue', receptionist: 'soft-amber', patient: 'soft-green', admin: 'amber' }
const STATUS_OPTIONS = ['All', 'Active', 'Inactive']

export default function UserManagement({ user: me }) {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [status, setStatus] = useState('All')
  const [editing, setEditing] = useState(null)        // null, 'new' or a user object
  const [tempPassword, setTempPassword] = useState(null)
  const [confirm, setConfirm] = useState(null)       // { user, activate }
  const roles = useLoad(() => api.get('/admin/roles'), [])
  const roleList = roles.data || []
  const labelFor = (role) => (roleList.find((r) => r.role === role) || {}).label || role
  const roleFor = (label) => (roleList.find((r) => r.label === label) || {}).role || ''

  // Search waits a moment after typing before asking the backend
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])

  const users = useLoad(
    () => api.get('/admin/users', { search: query, role: roleFilter, status: status === 'All' ? '' : status.toLowerCase() }),
    [query, roleFilter, status],
  )

  async function resetPassword(u) {
    try {
      const result = await api.post(`/admin/users/${u.id}/reset-password`)
      setTempPassword({ user: u, password: result.temporaryPassword })
      users.reload()
    } catch (err) {
      toast.error(err)
    }
  }

  async function setActive(u, active) {
    try {
      await api.patch(`/admin/users/${u.id}`, { isActive: active })
      toast.success(active ? 'Account activated' : 'Account deactivated, all its sessions were ended')
      setConfirm(null)
      users.reload()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <div className="col">
      <div className="row between center">
        <div>
          <h1>User management</h1>
          <p className="muted">Accounts, roles and access. Every change is written to the audit log.</p>
        </div>
        <button className="btn" onClick={() => setEditing('new')}><Plus size={14} /> New account</button>
      </div>

      <Card>
        <div className="row wrap center" style={{ gap: 10 }}>
          <div className="search" style={{ flex: 1, minWidth: 220 }}>
            <Search size={16} color="#64748b" />
            <input placeholder="Search name, username, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div style={{ width: 220 }}>
            <Combo options={roleList.map((r) => r.label)} value={roleFilter ? labelFor(roleFilter) : ''} onChange={(label) => setRoleFilter(roleFor(label))} placeholder="All roles" allowCustom={false} />
          </div>
          <Segmented options={STATUS_OPTIONS} value={status} onChange={setStatus} />
        </div>

        <div className="table-scroll mt">
          {users.error && <ErrorBox error={users.error} onRetry={users.reload} />}
          {users.loading && !users.data && <Loading />}
          {users.data && users.data.length === 0 && <Empty text="No accounts match these filters" />}
          {users.data && users.data.length > 0 && (
            <table className="data-table">
              <thead>
                <tr><th>Name</th><th>Role</th><th>Email / phone</th><th>Status</th><th>Created</th><th>Last sign-in</th><th /></tr>
              </thead>
              <tbody>
                {users.data.map((u) => {
                  const isMe = u.id === me.id
                  return (
                    <tr key={u.id}>
                      <td>
                        <b>{u.fullName}</b>{isMe && <Tag color="soft-blue">You</Tag>}
                        <div className="small">{u.username}{u.title ? ` · ${u.title}` : ''}</div>
                        {u.patients.length > 0 && <div className="small">Linked: {u.patients.map((p) => `${p.name} (${p.relation})`).join(', ')}</div>}
                      </td>
                      <td><Tag color={ROLE_COLORS[u.role]}>{u.roleLabel}</Tag></td>
                      <td>{u.email || '—'}<div className="small">{u.phone || ''}</div></td>
                      <td>
                        <Tag color={u.isActive ? 'green' : 'red'}>{u.isActive ? 'Active' : 'Inactive'}</Tag>
                        {u.mustChangePassword && <div className="small">Must change password</div>}
                      </td>
                      <td>{formatDate(u.createdAt)}</td>
                      <td>{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : <span className="small">Never</span>}</td>
                      <td>
                        <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                          <button className="btn small outline" title="Edit" onClick={() => setEditing(u)}><Pencil size={13} /></button>
                          <button className="btn small outline" title="Reset password" onClick={() => resetPassword(u)}><KeyRound size={13} /></button>
                          <button
                            className={'btn small ' + (u.isActive ? 'danger' : '')}
                            disabled={isMe}
                            title={isMe ? 'You cannot deactivate your own account' : u.isActive ? 'Deactivate' : 'Activate'}
                            onClick={() => setConfirm({ user: u, activate: !u.isActive })}
                          >
                            <Power size={13} /> {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      <RolesCard roles={roleList} />

      {editing && (
        <UserForm
          account={editing === 'new' ? null : editing}
          me={me}
          roles={roleList}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); users.reload() }}
        />
      )}

      {confirm && (
        <Modal title={confirm.activate ? 'Activate account' : 'Deactivate account'} onClose={() => setConfirm(null)} width={440}
          footer={<>
            <button className="btn outline" onClick={() => setConfirm(null)}>Cancel</button>
            <button className={'btn ' + (confirm.activate ? '' : 'danger')} onClick={() => setActive(confirm.user, confirm.activate)}>{confirm.activate ? 'Activate' : 'Deactivate'}</button>
          </>}
        >
          <p>{confirm.activate
            ? `${confirm.user.fullName} will be able to sign in again.`
            : `${confirm.user.fullName} will be signed out everywhere and will not be able to sign in until the account is activated again.`}</p>
        </Modal>
      )}

      {tempPassword && <TemporaryPassword data={tempPassword} onClose={() => setTempPassword(null)} />}
    </div>
  )
}

// The temporary password is only shown here, once
function TemporaryPassword({ data, onClose }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try { await navigator.clipboard.writeText(data.password); setCopied(true) } catch { setCopied(false) }
  }
  return (
    <Modal title="Temporary password" onClose={onClose} width={460} footer={<button className="btn" onClick={onClose}>Done</button>}>
      <div className="col">
        <p>Give this one-time password to <b>{data.user.fullName}</b> ({data.user.username}). They must choose a new password at the next sign-in. All their current sessions were ended.</p>
        <div className="row center">
          <div className="code grow" style={{ fontSize: 16, letterSpacing: 1 }}>{data.password}</div>
          <button className="btn small outline" onClick={copy}><Copy size={13} /> {copied ? 'Copied' : 'Copy'}</button>
        </div>
        <div className="state error"><AlertTriangle size={16} /> This password will not be shown again. Do not send it by email or chat.</div>
      </div>
    </Modal>
  )
}

function UserForm({ account, me, roles, onClose, onSaved }) {
  const toast = useToast()
  const isNew = !account
  const isMe = account && account.id === me.id
  const [form, setForm] = useState({
    username: account ? account.username : '',
    fullName: account ? account.fullName : '',
    email: account ? account.email || '' : '',
    phone: account ? account.phone || '' : '',
    title: account ? account.title || '' : '',
    role: account ? account.role : '',
    password: '',
    mustChangePassword: true,
  })
  const [links, setLinks] = useState(account ? account.patients.map((p) => ({ patientId: p.id, name: p.name, relation: p.relation })) : [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const labelFor = (role) => (roles.find((r) => r.role === role) || {}).label || ''

  async function save(e) {
    e.preventDefault()
    if (!form.role) return setError('Choose a role')
    setSaving(true)
    setError('')
    const body = { fullName: form.fullName, email: form.email || null, phone: form.phone || null, title: form.title || null }
    if (!isMe) body.role = form.role
    if (form.role === 'patient') body.patientLinks = links.map((l) => ({ patientId: l.patientId, relation: l.relation || 'Self' }))
    try {
      if (isNew) {
        await api.post('/admin/users', { ...body, username: form.username, password: form.password, mustChangePassword: form.mustChangePassword })
        toast.success('Account created')
      } else {
        await api.patch(`/admin/users/${account.id}`, body)
        toast.success('Account updated')
      }
      onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={isNew ? 'New account' : `Edit ${account.fullName}`} onClose={onClose} width={640}>
      <form className="col" onSubmit={save}>
        <div className="form-grid">
          <Field label="Full name"><input className="field" value={form.fullName} onChange={(e) => set('fullName')(e.target.value)} required autoFocus /></Field>
          <Field label="Username">
            <input className="field" value={form.username} onChange={(e) => set('username')(e.target.value)} required disabled={!isNew} pattern="[A-Za-z0-9._\-]{3,40}" title="3 to 40 letters, numbers, dot, dash or underscore" />
          </Field>
          <Field label="Email"><input className="field" type="email" value={form.email} onChange={(e) => set('email')(e.target.value)} /></Field>
          <Field label="Phone"><input className="field" value={form.phone} onChange={(e) => set('phone')(e.target.value)} /></Field>
          <Field label="Role" hint={isMe ? 'You cannot change your own role.' : null}>
            <Combo options={roles.map((r) => r.label)} value={labelFor(form.role)} onChange={(label) => set('role')((roles.find((r) => r.label === label) || {}).role || '')} allowCustom={false} disabled={isMe} />
          </Field>
          <Field label="Job title"><Combo field="staffTitle" value={form.title} onChange={set('title')} /></Field>
          {isNew && (
            <Field label="Password" hint="At least 8 characters with letters and numbers.">
              <input className="field" type="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password')(e.target.value)} required minLength={8} />
            </Field>
          )}
        </div>
        {isNew && (
          <label className="row center small">
            <input type="checkbox" checked={form.mustChangePassword} onChange={(e) => set('mustChangePassword')(e.target.checked)} />
            Ask the user to choose a new password at first sign-in
          </label>
        )}

        {form.role === 'patient' && (
          <div className="card inner">
            <h3>Patient records this account may open</h3>
            <p className="small">A parent account can be linked to each of their children.</p>
            <div className="col mt" style={{ gap: 6 }}>
              {links.map((link, i) => (
                <div key={link.patientId} className="row center list-item">
                  <b className="grow">{link.name || link.patientId}</b>
                  <div style={{ width: 200 }}>
                    <Combo options={['Self', 'Mother', 'Father', 'Grandparent', 'Legal guardian', 'Other relative']} value={link.relation} onChange={(v) => setLinks(links.map((l, j) => (j === i ? { ...l, relation: v } : l)))} />
                  </div>
                  <button type="button" className="icon-plain" title="Remove" onClick={() => setLinks(links.filter((_, j) => j !== i))}><X size={15} /></button>
                </div>
              ))}
            </div>
            <div className="mt">
              <PatientPicker onPick={(p) => !links.some((l) => l.patientId === p.id) && setLinks([...links, { patientId: p.id, name: p.fullName, relation: p.isChild ? 'Father' : 'Self' }])} placeholder="Link a patient record" />
            </div>
          </div>
        )}

        {error && <div className="state error">{error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn outline" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={saving}>{saving ? 'Saving…' : isNew ? 'Create account' : 'Save changes'}</button>
        </div>
      </form>
    </Modal>
  )
}

// Read-only list of what each role may do (from the backend permission table)
function RolesCard({ roles }) {
  const [open, setOpen] = useState(false)
  return (
    <Card>
      <button className="row between center" style={{ width: '100%', border: 0, background: 'none', padding: 0 }} onClick={() => setOpen(!open)}>
        <h3>Roles and permissions</h3>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {open && (
        <div className="grid-2 mt">
          {roles.map((r) => (
            <div key={r.role} className="card inner">
              <div className="row between center"><b>{r.label}</b><Tag color={ROLE_COLORS[r.role]}>{r.permissions.length} permissions</Tag></div>
              <div className="row wrap mt" style={{ gap: 4 }}>
                {r.permissions.map((p) => <Tag key={p}>{p}</Tag>)}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
