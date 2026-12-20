// =========================================================
// Stock.jsx                            (Member 2: assistant stock)
// The assistant's clinic supplies: what is low, finished, expired or
// expiring soon, with one-click "Use" and "Restock".
//
// Alerts follow the same rule as the rest of the system (Lecture 6,
// avoid alert fatigue): nothing pops up. Items that need attention are
// sent to the "Alerts" button in the top bar and listed at the top here.
// =========================================================
import { useEffect, useMemo, useState } from 'react'
import { Package, Minus, Plus, History, Search, AlertTriangle, CalendarClock, PackageX, PackagePlus, Pencil } from 'lucide-react'
import { Card, Tag, Segmented, statusColor } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty, Modal, useToast } from '../../components/feedback.jsx'
import { Field, Select, SmartText } from '../../components/fields.jsx'
import { useAlerts } from '../../components/Alerts.jsx'
import { formatDate, formatDateTime } from '../../components/clinical.jsx'
import useLoad from '../../hooks/useLoad.js'
import { api } from '../../services/api.js'

const FILTERS = ['Needs attention', 'All items']

// Sends the items that need attention to the Alerts button (collected, not shown)
export function useStockAlerts(items) {
  const alerts = useAlerts()
  useEffect(() => {
    if (!alerts || !items) return
    for (const item of items) {
      if (item.level === 'OK') continue
      alerts.raise({
        id: `stock-${item.id}-${item.level}`,
        title: `Stock ${item.level.toLowerCase()}: ${item.name}`,
        text: item.detail,
        page: 'stock',
        level: ['Out', 'Expired'].includes(item.level) ? 'red' : 'amber',
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items])
}

export default function Stock({ user }) {
  const stock = useLoad(() => api.get('/stock'), [])
  const choices = useLoad(() => api.get('/stock/choices'), [])
  const [filter, setFilter] = useState(FILTERS[0])
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [moving, setMoving] = useState(null)   // { item, reason }
  const [history, setHistory] = useState(null)
  const [editing, setEditing] = useState(null) // item, or {} for a new item
  const canWrite = ['nurse', 'admin'].includes(user.role)
  useStockAlerts(stock.data)

  const items = stock.data || []
  const counts = useMemo(() => ({
    out: items.filter((i) => i.level === 'Out').length,
    expired: items.filter((i) => i.level === 'Expired').length,
    low: items.filter((i) => i.level === 'Low').length,
    expiring: items.filter((i) => i.level === 'Expiring').length,
  }), [items])
  const attention = counts.out + counts.expired + counts.low + counts.expiring

  const shown = items.filter((i) =>
    (filter === 'All items' || i.level !== 'OK')
    && (!category || i.category === category)
    && (!search.trim() || (i.name + ' ' + (i.location || '')).toLowerCase().includes(search.trim().toLowerCase())))

  function saved(item) {
    stock.setData((list) => {
      const rest = (list || []).filter((i) => i.id !== item.id)
      return [...rest, item].sort((a, b) => a.name.localeCompare(b.name))
    })
  }

  return (
    <div className="col stock-page">
      <div className="row between center wrap">
        <div>
          <h1>Stock</h1>
          <p className="muted">{attention ? `${attention} item${attention > 1 ? 's' : ''} need attention.` : 'Everything is above its minimum and in date.'} Press <b>Use</b> after a procedure and <b>Restock</b> when a delivery arrives.</p>
        </div>
        {canWrite && <button className="btn" onClick={() => setEditing({})}><PackagePlus size={15} /> Add item</button>}
      </div>

      <div className="stock-tiles">
        <StatTile icon={PackageX} tone="red" label="Finished" value={counts.out} onClick={() => setFilter('Needs attention')} />
        <StatTile icon={AlertTriangle} tone="red" label="Expired" value={counts.expired} onClick={() => setFilter('Needs attention')} />
        <StatTile icon={Package} tone="amber" label="Below minimum" value={counts.low} onClick={() => setFilter('Needs attention')} />
        <StatTile icon={CalendarClock} tone="amber" label="Expiring in 30 days" value={counts.expiring} onClick={() => setFilter('Needs attention')} />
      </div>

      <Card>
        <div className="row wrap center" style={{ gap: 10 }}>
          <Segmented options={FILTERS} value={filter} onChange={setFilter} />
          <div style={{ width: 190 }}>
            <Select options={(choices.data && choices.data.categories) || []} placeholder="All categories" value={category} onChange={setCategory} />
          </div>
          <div className="search grow" style={{ minWidth: 200 }}>
            <Search size={16} color="#64748b" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search item or place" />
          </div>
        </div>

        <ErrorBox error={stock.error} onRetry={stock.reload} />
        {stock.loading && !stock.data && <Loading />}
        {stock.data && shown.length === 0 && <Empty text={filter === 'Needs attention' ? 'Nothing needs attention. Switch to "All items" to see the full list.' : 'No items match'} />}
        {shown.length > 0 && (
          <div className="table-scroll mt">
            <table className="table stock-table">
              <thead><tr><th>Item</th><th>Category</th><th style={{ width: 190 }}>In stock</th><th>Expiry</th><th>Status</th>{canWrite && <th style={{ textAlign: 'right' }}>Actions</th>}</tr></thead>
              <tbody>
                {shown.map((item) => (
                  <tr key={item.id} className={'lvl-' + item.level.toLowerCase()}>
                    <td><b>{item.name}</b>{item.location && <div className="small">{item.location}</div>}</td>
                    <td><span className="small">{item.category}</span></td>
                    <td><StockBar item={item} /></td>
                    <td>{item.expiresAt ? <span className={item.level === 'Expired' || item.level === 'Expiring' ? 'expiry warn' : 'expiry'}>{formatDate(item.expiresAt)}</span> : <span className="small">—</span>}</td>
                    <td><Tag color={statusColor(item.level)}>{item.level === 'OK' ? 'OK' : item.level}</Tag><div className="small" style={{ marginTop: 3, maxWidth: 220 }}>{item.level !== 'OK' && item.detail}</div></td>
                    {canWrite && (
                      <td>
                        <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                          <button className="btn small outline" disabled={item.quantity === 0} onClick={() => setMoving({ item, reason: 'Used' })} title="Record use"><Minus size={13} /> Use</button>
                          <button className="btn small" onClick={() => setMoving({ item, reason: 'Restocked' })} title="Add a delivery"><Plus size={13} /> Restock</button>
                          <button className="icon-btn" title="History" onClick={() => setHistory(item)}><History size={15} /></button>
                          <button className="icon-btn" title="Edit item" onClick={() => setEditing(item)}><Pencil size={14} /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {moving && <MoveDialog {...moving} reasons={(choices.data && choices.data.reasons) || []} onClose={() => setMoving(null)} onSaved={(item) => { saved(item); setMoving(null) }} />}
      {history && <HistoryDialog item={history} onClose={() => setHistory(null)} />}
      {editing && <ItemDialog item={editing} choices={choices.data} onClose={() => setEditing(null)} onSaved={(item) => { saved(item); setEditing(null) }} />}
    </div>
  )
}

function StatTile({ icon: Icon, tone, label, value, onClick }) {
  return (
    <button type="button" className={'stock-tile ' + (value ? tone : 'calm')} onClick={onClick}>
      <span className="stock-tile-icon"><Icon size={18} /></span>
      <span><b>{value}</b><span className="small">{label}</span></span>
    </button>
  )
}

// Quantity with a bar: full at twice the minimum
function StockBar({ item }) {
  const target = Math.max(1, item.minimum * 2)
  const pct = Math.min(100, Math.round((item.quantity / target) * 100))
  const minPct = Math.min(100, Math.round((item.minimum / target) * 100))
  const tone = item.quantity === 0 || item.quantity < item.minimum ? 'red' : pct < 70 ? 'amber' : 'green'
  return (
    <div className="stock-bar-wrap">
      <div className="row between small"><span><b style={{ color: 'var(--ink)', fontSize: 13 }}>{item.quantity}</b> {item.unit}</span><span>min {item.minimum}</span></div>
      <div className="stock-bar"><span className={tone} style={{ width: pct + '%' }} /><i style={{ left: minPct + '%' }} title="Minimum" /></div>
    </div>
  )
}

function MoveDialog({ item, reason: startReason, reasons, onClose, onSaved }) {
  const toast = useToast()
  const [reason, setReason] = useState(startReason)
  const [amount, setAmount] = useState(startReason === 'Restocked' ? String(Math.max(1, item.suggestedOrder)) : '1')
  const [expiresAt, setExpiresAt] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const adding = reason === 'Restocked' || reason === 'Count correction'
  const n = Math.round(Number(amount) || 0)
  const after = reason === 'Count correction' ? item.quantity + n : item.quantity + (adding ? Math.abs(n) : -Math.abs(n))

  async function save(e) {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const updated = await api.post(`/stock/${item.id}/movements`, { reason, change: reason === 'Count correction' ? n : adding ? Math.abs(n) : -Math.abs(n), note, expiresAt: reason === 'Restocked' && expiresAt ? expiresAt : undefined })
      toast.success(`${item.name}: ${updated.quantity} ${updated.unit} in stock`)
      onSaved(updated)
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <Modal title={(reason === 'Used' ? 'Use: ' : reason === 'Restocked' ? 'Restock: ' : '') + item.name} onClose={onClose} width={460}>
      <form className="col" onSubmit={save}>
        <Field label="What happened"><Select options={reasons} value={reason} onChange={setReason} required /></Field>
        <div className="row" style={{ gap: 10 }}>
          <div className="grow"><Field label={reason === 'Count correction' ? 'Change (+ or −)' : `How many ${item.unit}`}>
            <div className="qty-stepper">
              <button type="button" onClick={() => setAmount(String(n - 1))} aria-label="Less"><Minus size={14} /></button>
              <input className="field" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d-]/g, ''))} autoFocus />
              <button type="button" onClick={() => setAmount(String(n + 1))} aria-label="More"><Plus size={14} /></button>
            </div>
          </Field></div>
          {reason === 'Restocked' && <div className="grow"><Field label="New batch expiry (optional)"><input className="field" type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} /></Field></div>}
        </div>
        <Field label="Note (optional)"><SmartText label="Stock movement note" value={note} onChange={setNote} placeholder={reason === 'Used' ? 'e.g. ear cleaning, Room 2' : 'e.g. supplier delivery'} /></Field>
        <div className={'state ' + (after < 0 ? 'error' : after < item.minimum ? 'warn' : '')}>
          After this: <b>{after}</b> {item.unit} {after < 0 ? '(not enough in stock)' : after < item.minimum ? `(below the minimum of ${item.minimum})` : ''}
        </div>
        {error && <div className="state error">{error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy || !n || after < 0}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  )
}

function HistoryDialog({ item, onClose }) {
  const rows = useLoad(() => api.get(`/stock/${item.id}/movements`), [item.id])
  return (
    <Modal title={'History: ' + item.name} onClose={onClose} width={560}>
      <ErrorBox error={rows.error} onRetry={rows.reload} />
      {rows.loading && !rows.data && <Loading />}
      {rows.data && rows.data.length === 0 && <Empty text="No movements yet" />}
      {rows.data && rows.data.length > 0 && (
        <div className="table-scroll"><table className="table">
          <thead><tr><th>When</th><th>What</th><th>Change</th><th>After</th><th>By</th></tr></thead>
          <tbody>
            {rows.data.map((m) => (
              <tr key={m.id}>
                <td className="small">{formatDateTime(m.createdAt)}</td>
                <td>{m.reason}{m.note && <div className="small">{m.note}</div>}</td>
                <td><b style={{ color: m.change < 0 ? 'var(--red)' : 'var(--green)' }}>{m.change > 0 ? '+' : ''}{m.change}</b></td>
                <td>{m.quantityAfter}</td>
                <td className="small">{m.byName || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </Modal>
  )
}

function ItemDialog({ item, choices, onClose, onSaved }) {
  const toast = useToast()
  const isNew = !item.id
  const [form, setForm] = useState({
    name: item.name || '', category: item.category || 'Consumables', unit: item.unit || 'pieces', location: item.location || '',
    quantity: isNew ? '' : String(item.quantity), minimum: item.minimum !== undefined ? String(item.minimum) : '', expiresAt: item.expiresAt || '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))

  async function save(e) {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const body = { name: form.name, category: form.category, unit: form.unit, location: form.location, minimum: form.minimum, expiresAt: form.expiresAt || null }
      const saved = isNew ? await api.post('/stock', { ...body, quantity: form.quantity }) : await api.patch(`/stock/${item.id}`, body)
      toast.success(isNew ? `${saved.name} added` : `${saved.name} updated`)
      onSaved(saved)
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <Modal title={isNew ? 'Add stock item' : 'Edit ' + item.name} onClose={onClose} width={560}>
      <form className="col" onSubmit={save}>
        <Field label="Item name"><SmartText label="Clinic supply item name (ENT clinic)" value={form.name} onChange={set('name')} required placeholder="e.g. Ear specula, 5 mm" /></Field>
        <div className="grid-2">
          <Field label="Category"><Select options={(choices && choices.categories) || []} value={form.category} onChange={set('category')} required /></Field>
          <Field label="Unit"><Select options={(choices && choices.units) || []} value={form.unit} onChange={set('unit')} required /></Field>
        </div>
        <div className="grid-2">
          {isNew && <Field label="Quantity now"><input className="field" inputMode="numeric" value={form.quantity} onChange={(e) => set('quantity')(e.target.value.replace(/\D/g, ''))} required /></Field>}
          <Field label="Minimum (alert below this)"><input className="field" inputMode="numeric" value={form.minimum} onChange={(e) => set('minimum')(e.target.value.replace(/\D/g, ''))} required /></Field>
          <Field label="Expiry date (optional)"><input className="field" type="date" value={form.expiresAt} onChange={(e) => set('expiresAt')(e.target.value)} /></Field>
          <Field label="Where it is kept"><SmartText label="Storage place in the clinic" value={form.location} onChange={set('location')} placeholder="e.g. Store room, shelf A" /></Field>
        </div>
        {!isNew && <p className="small">To change the quantity use <b>Use</b>, <b>Restock</b> or a count correction, so the history stays complete.</p>}
        {error && <div className="state error">{error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : isNew ? 'Add item' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  )
}
