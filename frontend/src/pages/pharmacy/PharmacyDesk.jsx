// =========================================================
// PharmacyDesk.jsx   (v2.6, partner pharmacist)
// Left: prescriptions patients sent to this pharmacy. Right: the one
// opened, or one found by pasting the QR link. Dispense marks it done
// and tells the patient and the doctor.
// =========================================================
import { useState } from 'react'
import { Search, Inbox } from 'lucide-react'
import { Card, Tag } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty, useToast } from '../../components/feedback.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'
import RxView from './RxView.jsx'

// Accepts the full QR link or just the 32-character token
const tokenFrom = (text) => (String(text).match(/[0-9a-f]{32}/i) || [''])[0].toLowerCase()

export default function PharmacyDesk({ user }) {
  const toast = useToast()
  const inbox = useLoad(() => api.get('/pharmacy/inbox'), [])
  const [open, setOpen] = useState(null)     // { token, rx }
  const [text, setText] = useState('')

  async function find(e) {
    e.preventDefault()
    const token = tokenFrom(text)
    if (!token) return toast.error('Paste the link from the QR code (it contains a 32-character code)')
    try { setOpen({ token, rx: await api.get(`/pharmacy/rx/${token}`) }) } catch (err) { toast.error(err) }
  }

  async function dispense() {
    const rx = await api.post(`/pharmacy/rx/${open.token}/dispense`, {})
    setOpen({ ...open, rx })
    toast.success('Marked as dispensed')
    inbox.reload()
  }

  const list = inbox.data || []
  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="col" style={{ width: 380, flex: 'none' }}>
        <h1>Pharmacy</h1>
        <p className="muted">{user.title || user.fullName}</p>
        <Card>
          <form className="row" style={{ gap: 6 }} onSubmit={find}>
            <div className="search grow"><Search size={16} color="#64748b" /><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the QR link or code" /></div>
            <button className="btn">Open</button>
          </form>
        </Card>
        <h3><Inbox size={15} /> Sent to this pharmacy</h3>
        {inbox.loading && !inbox.data && <Loading />}
        <ErrorBox error={inbox.error} onRetry={inbox.reload} />
        {inbox.data && list.length === 0 && <Empty text="No prescriptions sent yet" />}
        {list.map((rx) => (
          <button key={rx.token} className={'list-item' + (open && open.token === rx.token ? ' selected' : '')} onClick={() => setOpen({ token: rx.token, rx })}>
            <div className="grow">
              <b style={{ fontSize: 13 }}>{rx.patient}</b>
              <div className="small">{rx.items.map((i) => i.drug).join(', ')}</div>
              <div className="small">{new Date(rx.issuedAt).toLocaleDateString('en-GB')} · {rx.doctor}</div>
            </div>
            <Tag color={rx.dispensed ? 'green' : rx.expired ? 'red' : 'blue'}>{rx.dispensed ? 'Dispensed' : rx.expired ? 'Expired' : 'To prepare'}</Tag>
          </button>
        ))}
      </div>
      <div className="col grow">
        {open ? <RxView key={open.token} rx={open.rx} signedIn onDispense={dispense} /> : <Empty text="Open a prescription from the list or paste its QR link" />}
      </div>
    </div>
  )
}
