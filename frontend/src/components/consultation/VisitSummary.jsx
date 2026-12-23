// =========================================================
// VisitSummary.jsx
// Post-appointment summary. The doctor generates it (AI if configured,
// otherwise a template from the record), edits the draft and approves
// it. Approved summaries become visible to the patient.
// From here the visit can also be completed.
// =========================================================
import { SmartText } from '../fields.jsx'
import { useEffect, useState } from 'react'
import { Sparkles, Check, Pill, CheckCircle2 } from 'lucide-react'
import { Card, Tag } from '../ui.jsx'
import { useToast } from '../feedback.jsx'
import { SummaryText, formatDateTime } from '../clinical.jsx'
import { api } from '../../services/api.js'

export default function VisitSummary({ visit, summaries, prescriptions, onChanged, onNavigate, beforeGenerate = null }) {
  const toast = useToast()
  const latest = summaries.find((s) => s.kind === 'visit')
  const [text, setText] = useState(latest ? latest.content : '')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setText(latest ? latest.content : '') }, [latest])

  async function run(action, message) {
    setBusy(true)
    try {
      await action()
      if (message) toast.success(message)
      onChanged()
    } catch (err) { toast.error(err) } finally { setBusy(false) }
  }

  // Unsaved changes are saved first; the summary uses whatever is recorded (nothing has to be complete)
  const generate = () => run(async () => { if (beforeGenerate) await beforeGenerate(); return api.post('/summaries', { kind: 'visit', patientId: visit.patientId, visitId: visit.id }) }, 'Summary drafted from the information available. Please review it.')
  const approve = () => run(async () => {
    if (text !== latest.content) await api.patch(`/summaries/${latest.id}`, { content: text })
    await api.post(`/summaries/${latest.id}/approve`)
  }, 'Summary approved')
  const complete = () => run(() => api.post(`/visits/${visit.id}/complete`), 'Visit completed')

  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <Card style={{ flex: 1 }}>
        <div className="row between center">
          <h2>Post-appointment summary</h2>
          <div className="row center" style={{ gap: 6 }}>
            {latest && <span className="ai-badge"><Sparkles size={11} /> {latest.source && latest.source.startsWith('AI') ? 'AI summary' : latest.source}</span>}
            {latest && <Tag color={latest.status === 'Approved' ? 'green' : 'soft-amber'}>{latest.status}</Tag>}
          </div>
        </div>
        {!latest && <p className="muted mt">Generate a summary of this visit from the sheet, the note, the findings, the treatment plan and the prescriptions. It stays a draft until you approve it.</p>}
        {latest && latest.status === 'Draft'
          ? <div className="mt"><SmartText multiline rows={16} label="Visit summary" value={text} onChange={setText} /></div>
          : latest && <div className="mt"><SummaryText text={latest.content} /><p className="small mt">Approved {formatDateTime(latest.approvedAt)}</p></div>}
        <div className="row mt" style={{ justifyContent: 'flex-end' }}>
          <button className="btn outline" disabled={busy} onClick={generate}><Sparkles size={14} /> {latest ? 'Generate again' : 'Generate summary'}</button>
          {latest && latest.status === 'Draft' && <button className="btn" disabled={busy} onClick={approve}><Check size={14} /> Approve summary</button>}
        </div>
      </Card>

      <div className="col" style={{ width: 320, flex: 'none' }}>
        <Card tone="sky">
          <h3>Prescriptions in this visit</h3>
          {prescriptions.length === 0 && <p className="small mt">None yet.</p>}
          {prescriptions.map((rx) => (
            <div key={rx.id} className="list-item mt">
              <Pill size={15} color="#2f74d6" />
              <div className="grow"><b style={{ fontSize: 12.5 }}>{rx.items.map((i) => i.drug).join(', ')}</b></div>
            </div>
          ))}
          <button className="btn white full mt" onClick={() => onNavigate('prescription')}><Pill size={14} /> Write prescription</button>
        </Card>
        <Card tone={visit.status === 'Completed' ? 'green' : ''}>
          <h3>Finish the visit</h3>
          {visit.status === 'Completed'
            ? <p className="row center mt" style={{ gap: 6 }}><CheckCircle2 size={16} /> Completed {formatDateTime(visit.completedAt)}</p>
            : <>
                <p className="small mt">Completing marks the appointment done and tells the patient their summary is ready once approved.</p>
                <button className="btn full mt" disabled={busy} onClick={complete}>Complete visit</button>
              </>}
        </Card>
      </div>
    </div>
  )
}
