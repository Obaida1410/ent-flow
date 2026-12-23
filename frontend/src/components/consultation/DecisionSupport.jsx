// =========================================================
// DecisionSupport.jsx
// Runs the checks for this visit (POST /api/visits/:id/suggestions) and
// shows them grouped like the original screen: alerts in red, red flags,
// checks in amber, diagnosis candidates in blue, guideline templates.
// The doctor accepts or rejects each one; the decision is logged.
// =========================================================
import { useEffect, useState } from 'react'
import { AlertTriangle, Check, X, Activity, Sparkles, BookOpen, RefreshCw, ShieldCheck, Lock } from 'lucide-react'
import { Card, Tag } from '../ui.jsx'
import { useToast } from '../feedback.jsx'
import { api } from '../../services/api.js'

function SourceBadge({ source }) {
  return source && source.startsWith('AI') ? <span className="ai-badge"><Sparkles size={11} /> AI</span> : <Tag>Rule</Tag>
}

function Decision({ suggestion, onDecide, light = false }) {
  if (suggestion.status !== 'Pending') {
    return <Tag color={suggestion.status === 'Accepted' ? 'green' : ''}>{suggestion.status}</Tag>
  }
  return (
    <div className="row" style={{ gap: 4, flex: 'none' }}>
      <button className={'btn small ' + (light ? 'white' : '')} onClick={() => onDecide(suggestion, 'Accepted')}><Check size={13} /> Accept</button>
      <button className={'btn small ' + (light ? 'ghost-white' : 'outline')} onClick={() => onDecide(suggestion, 'Rejected')}><X size={13} /></button>
    </div>
  )
}

// v2.7: the doctor agrees once before the AI part runs. The box says what is
// sent to the AI and how patient data is protected (text from the server).
function AiConsent({ consent, onAccept, onRulesOnly }) {
  const t = consent.text
  return (
    <Card tone="sky">
      <div className="row center" style={{ gap: 8 }}><ShieldCheck size={20} color="var(--blue)" /><h3 className="grow">{t.title}: your consent</h3></div>
      <p className="small mt"><b>Model:</b> {t.model}</p>
      <div className="consent-grid mt">
        <div><b className="small">What is sent</b><ul>{t.sent.map((x) => <li key={x}>{x}</li>)}</ul></div>
        <div><b className="small">How it is used</b><ul>{t.use.map((x) => <li key={x}>{x}</li>)}</ul></div>
        <div><b className="small row center" style={{ gap: 4 }}><Lock size={12} /> How patient data is protected</b><ul>{t.security.map((x) => <li key={x}>{x}</li>)}</ul></div>
      </div>
      <div className="row mt" style={{ gap: 8 }}>
        <button className="btn" onClick={onAccept}><Check size={14} /> I agree, use AI suggestions</button>
        <button className="btn outline" onClick={onRulesOnly}>Rules only for now</button>
      </div>
      <p className="small mt">You can withdraw at any time. Consent version {consent.version}; your decision is written to the audit log.</p>
    </Card>
  )
}

export default function DecisionSupport({ visitId, suggestions, onChanged, beforeRun = null }) {
  const toast = useToast()
  const [running, setRunning] = useState(false)
  const [aiInfo, setAiInfo] = useState(null)
  const [consent, setConsent] = useState(null)
  const [rulesOnly, setRulesOnly] = useState(false)

  useEffect(() => { api.get('/ai/consent').then(setConsent).catch(() => setConsent(null)) }, [])

  async function acceptConsent() {
    try { setConsent(await api.post('/ai/consent')); toast.success('Thank you. AI suggestions are on.') } catch (err) { toast.error(err) }
  }
  async function withdrawConsent() {
    try { setConsent(await api.del('/ai/consent')); toast.success('AI consent withdrawn. Only the rules will run.') } catch (err) { toast.error(err) }
  }
  const askConsent = consent && consent.aiEnabled && !consent.accepted && !rulesOnly

  async function run() {
    setRunning(true)
    try {
      // Unsaved typing is saved first, so the checks see everything entered so far
      if (beforeRun) await beforeRun()
      const result = await api.post(`/visits/${visitId}/suggestions`)
      setAiInfo(result.ai)
      onChanged()
    } catch (err) { toast.error(err) } finally { setRunning(false) }
  }

  async function decide(suggestion, decision) {
    try {
      await api.post(`/suggestions/${suggestion.id}/decision`, { decision })
      toast.success(decision === 'Accepted' ? 'Accepted and added to the visit' : 'Rejected')
      onChanged(suggestion.kind === 'diagnosis' || suggestion.kind === 'treatment')
    } catch (err) { toast.error(err) }
  }

  const of = (kind) => suggestions.filter((s) => s.kind === kind)
  const diagnoses = of('diagnosis')
  const templates = of('treatment')

  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="col grow" style={{ maxWidth: 620 }}>
        <div className="row between center">
          <div>
            <h2>Decision support</h2>
            <p className="muted">Suggests only. Every suggestion needs your decision and is written to the audit log.</p>
          </div>
          <button className="btn" disabled={running} onClick={run}><RefreshCw size={14} /> {running ? 'Checking…' : suggestions.length ? 'Run again' : 'Run checks'}</button>
        </div>
        {askConsent && <AiConsent consent={consent} onAccept={acceptConsent} onRulesOnly={() => setRulesOnly(true)} />}
        {consent && consent.aiEnabled && consent.accepted && (
          <div className="small row center" style={{ gap: 6 }}><ShieldCheck size={13} color="var(--green, #16a34a)" /> AI consent given {new Date(consent.acceptedAt).toLocaleDateString('en-GB')} · only de-identified data is sent · <button className="link-btn" onClick={withdrawConsent}>withdraw</button></div>
        )}
        {aiInfo && aiInfo.consentNeeded && <div className="state">Only the rule-based checks ran. Agree to the AI use above to also get diagnosis candidates.</div>}
        {aiInfo && !aiInfo.enabled && <div className="state">AI is not configured on the server, so only the rule-based checks ran (no diagnosis candidates).</div>}
        {aiInfo && aiInfo.error && <div className="state error">AI part failed: {aiInfo.error}. Rule-based checks are shown.</div>}
        {suggestions.length === 0 && !running && <div className="card inner muted">Run the checks at any time. They use whatever has been recorded so far; nothing needs to be complete.</div>}

        {of('alert').map((s) => (
          <Card key={s.id} tone="red">
            <div className="row center"><AlertTriangle size={18} /><h3 className="grow">{s.title}</h3><SourceBadge source={s.source} /></div>
            {s.detail && <p className="small" style={{ marginTop: 6 }}>{s.detail}</p>}
          </Card>
        ))}

        {of('red-flag').map((s) => (
          <Card key={s.id} tone="red">
            <div className="row center"><AlertTriangle size={18} /><h3 className="grow">Red flag: {s.title}</h3><Decision suggestion={s} onDecide={decide} light /></div>
            <p className="small" style={{ marginTop: 6 }}>{s.detail}</p>
          </Card>
        ))}

        {diagnoses.length > 0 && (
          <Card tone="blue">
            <div className="row between center"><h3>Diagnosis candidates (ICD-11)</h3><SourceBadge source={diagnoses[0].source} /></div>
            {diagnoses.map((d) => (
              <div key={d.id} style={{ margin: '10px 0' }}>
                <div className="row center" style={{ fontSize: 12.5 }}>
                  <span className="grow"><b>{d.title}</b></span>
                  {d.confidence !== null && <span>{Math.round(d.confidence)}%</span>}
                  <Decision suggestion={d} onDecide={decide} light />
                </div>
                {d.detail && <div className="small" style={{ marginTop: 3 }}>{d.detail}</div>}
              </div>
            ))}
          </Card>
        )}

        {of('check').length > 0 && (
          <Card tone="amber">
            <h3>Checks</h3>
            <div className="col mt" style={{ gap: 8, fontSize: 12.5 }}>
              {of('check').map((s) => (
                <div key={s.id} className="row center">
                  <Activity size={14} />
                  <span className="grow">{s.title}{s.detail && s.detail !== 'Suggested next step' ? ` ${s.detail}` : ''}</span>
                  <SourceBadge source={s.source} />
                  <Decision suggestion={s} onDecide={decide} />
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      <div className="col" style={{ width: 380, flex: 'none' }}>
        {templates.map((s) => {
          let detail = { lines: [] }
          try { detail = JSON.parse(s.detail) } catch { /* old or unreadable detail */ }
          return (
            <Card key={s.id} tone="sky">
              <div className="row between center"><h3 className="row center" style={{ gap: 6 }}><BookOpen size={15} /> Guideline hint</h3><Decision suggestion={s} onDecide={decide} /></div>
              <p style={{ fontSize: 12.5, marginTop: 6 }}><b>{s.title.replace('Treatment plan template: ', '')}</b></p>
              <ol style={{ paddingInlineStart: 18, marginTop: 6, fontSize: 12.5 }}>
                {detail.lines.map((l, i) => <li key={i} style={{ marginBottom: 4 }}><b>{['First', 'Second', 'Third'][i]} line:</b> {l.plan}</li>)}
              </ol>
              <div className="small mt">Source: {detail.refLabel || detail.ref}</div>
              <div className="small">Accepting fills the empty lines of the treatment plan.</div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
