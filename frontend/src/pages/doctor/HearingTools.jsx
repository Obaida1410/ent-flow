// =========================================================
// HearingTools.jsx  (wireframe W7, "Hear what I hear")
// The patient's audiograms with WHO 2021 grades, a form to enter a new
// audiogram (nurse / doctor), and a simulator that plays synthesised
// sounds made quieter by the patient's thresholds (Web Audio API).
// While a sound plays, a live graph shows its spectrum (what reaches
// the ear) and waveform, with the patient's thresholds drawn over it,
// and the audiogram highlights the frequency being played.
// =========================================================
import { useEffect, useRef, useState } from 'react'
import { Play, Pause, AlertTriangle, Plus, Square } from 'lucide-react'
import { Card, Tag, Segmented } from '../../components/ui.jsx'
import { Audiogram } from '../../components/Charts.jsx'
import { Loading, ErrorBox, Empty, Modal, useToast } from '../../components/feedback.jsx'
import { Combo, Field } from '../../components/fields.jsx'
import { NeedPatient, formatDate } from '../../components/clinical.jsx'
import { pureToneAverage, whoGrade } from '../../components/consultation/hearing.js'
import { useClinic } from '../../context/ClinicContext.jsx'
import { play, SOUNDS, FREQUENCIES } from '../../components/hearing/hearingSimulator.js'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

const LABELS = ['250', '500', '1k', '2k', '4k', '8k']

export default function HearingTools({ user }) {
  const clinic = useClinic()
  if (!clinic.patientId) return <NeedPatient title="Hearing tools" text="Choose the patient whose hearing you want to review." />
  return <PatientHearing key={clinic.patientId} patientId={clinic.patientId} user={user} />
}

function PatientHearing({ patientId, user }) {
  const patient = useLoad(() => api.get(`/patients/${patientId}`), [patientId])
  const { data, loading, error, reload } = useLoad(() => api.get(`/patients/${patientId}/audiograms`), [patientId])
  const [index, setIndex] = useState(0)
  const [adding, setAdding] = useState(false)
  const [activeIndex, setActiveIndex] = useState(null)

  if ((loading && !data) || (patient.loading && !patient.data)) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const audiograms = data || []
  const current = audiograms[index]
  const canEnter = ['nurse', 'doctor'].includes(user.role)
  const name = patient.data ? patient.data.fullName : ''

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row between center wrap">
        <div>
          <h1>Hear what I hear</h1>
          <p className="muted">{name}{current ? ` · audiogram ${formatDate(current.testDate)}, entered by ${current.enteredBy || 'staff'}` : ''}</p>
        </div>
        {canEnter && <button className="btn" onClick={() => setAdding(true)}><Plus size={14} /> New audiogram</button>}
      </div>

      {audiograms.length === 0 && <Card><Empty text="No audiogram recorded for this patient yet." action={canEnter && <button className="btn small" onClick={() => setAdding(true)}>+ Enter audiogram</button>} /></Card>}

      <div className="hearing-layout">
        <div className="col" style={{ gap: 16 }}>
          {current && (
            <>
              <Card>
                <div className="row between center wrap">
                  <h3>Audiogram</h3>
                  <div className="row center" style={{ gap: 10 }}>
                    {audiograms.length > 1 && (
                      <select className="field" style={{ width: 'auto', padding: '5px 10px' }} value={index} onChange={(e) => setIndex(Number(e.target.value))}>
                        {audiograms.map((a, i) => <option key={a.id} value={i}>{formatDate(a.testDate)}</option>)}
                      </select>
                    )}
                    <span className="small"><b style={{ color: '#dc2626' }}>O</b> right &nbsp; <b style={{ color: '#2563eb' }}>X</b> left</span>
                  </div>
                </div>
                <Audiogram data={{ frequencies: LABELS, right: current.right, left: current.left }} width={680} height={340} activeIndex={activeIndex} />
                {(current.tympanometryRight || current.tympanometryLeft) && (
                  <div className="row mt" style={{ gap: 8 }}>
                    <Tag color="soft-blue">Tympanometry right: {current.tympanometryRight || '—'}</Tag>
                    <Tag color="soft-blue">Tympanometry left: {current.tympanometryLeft || '—'}</Tag>
                  </div>
                )}
              </Card>
              <Results audiogram={current} />
            </>
          )}
        </div>

        <div className="col" style={{ gap: 12 }}>
          <Simulator audiogram={current} onStep={setActiveIndex} />
          <div className="card inner row" style={{ gap: 8 }}>
            <AlertTriangle size={16} color="#d97706" style={{ flex: 'none' }} />
            <span style={{ fontSize: 12 }}>The simulation lowers loudness band by band only; real hearing loss also blurs sounds. Volume is capped. Grades: WHO World report on hearing (2021).</span>
          </div>
        </div>
      </div>

      {adding && <AudiogramForm patientId={patientId} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); setIndex(0); reload() }} />}
    </div>
  )
}

// PTA (0.5–4 kHz) and WHO 2021 grade for each ear, plus the asymmetry rule
function Results({ audiogram }) {
  const rightAvg = pureToneAverage(audiogram.right)
  const leftAvg = pureToneAverage(audiogram.left)
  const difference = rightAvg !== null && leftAvg !== null ? Math.abs(rightAvg - leftAvg) : 0
  const ear = (label, avg) => (
    <Card tone={avg !== null && avg >= 20 ? 'amber' : ''}>
      <div className="small">{label} ear · PTA 0.5–4 kHz</div>
      <div className="big-number">{avg ?? '—'} dB</div>
      <Tag color={avg !== null && avg < 20 ? 'soft-green' : 'soft-amber'}>{whoGrade(avg)}</Tag>
    </Card>
  )
  return (
    <div className="grid-3">
      {ear('Right', rightAvg)}
      {ear('Left', leftAvg)}
      {/* Flag the doctor if the two ears differ by 15 dB or more */}
      <Card tone={difference >= 15 ? 'red' : ''}>
        <div className="small">Rule check · asymmetry</div>
        <div className="big-number">{difference} dB</div>
        <b style={{ fontSize: 12.5 }}>{difference >= 15 ? 'Asymmetric (≥ 15 dB): doctor to review' : 'Ears are similar'}</b>
      </Card>
    </div>
  )
}

// Live graph: spectrum of the sound reaching the ear (bars), the waveform
// (white line) and the patient's thresholds (dashed amber line).
function SoundScope({ engine, thresholds, version }) {
  const canvas = useRef(null)
  useEffect(() => {
    const el = canvas.current
    if (!el) return undefined
    const ctx = el.getContext('2d')
    const dpr = window.devicePixelRatio || 1
    const W = el.clientWidth || 340
    const H = el.clientHeight || 150
    el.width = W * dpr
    el.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    let frame
    // Log frequency axis from 125 Hz to 10 kHz
    const fx = (f) => (Math.log2(f / 125) / Math.log2(10000 / 125)) * W
    const base = () => {
      ctx.clearRect(0, 0, W, H)
      ctx.strokeStyle = 'rgba(199,214,245,0.15)'
      ctx.lineWidth = 1
      FREQUENCIES.forEach((f) => { ctx.beginPath(); ctx.moveTo(fx(f), 0); ctx.lineTo(fx(f), H - 16); ctx.stroke() })
      ctx.fillStyle = 'rgba(199,214,245,0.7)'
      ctx.font = '10px sans-serif'
      ctx.textAlign = 'center'
      FREQUENCIES.forEach((f, i) => ctx.fillText(LABELS[i], fx(f), H - 4))
      if (thresholds) {
        // Higher on the graph = more sound needed before it is heard
        ctx.strokeStyle = '#fbbf24'
        ctx.setLineDash([4, 4])
        ctx.lineWidth = 2
        ctx.beginPath()
        FREQUENCIES.forEach((f, i) => { const yy = H - 18 - (Math.max(0, thresholds[i]) / 120) * (H - 30); if (i) ctx.lineTo(fx(f), yy); else ctx.moveTo(fx(f), yy) })
        ctx.stroke()
        ctx.setLineDash([])
      }
    }
    if (!engine) { base(); return undefined }
    const { analyser, sampleRate } = engine
    const freqData = new Uint8Array(analyser.frequencyBinCount)
    const timeData = new Uint8Array(analyser.fftSize)
    const bars = 64
    const draw = () => {
      base()
      analyser.getByteFrequencyData(freqData)
      analyser.getByteTimeDomainData(timeData)
      for (let b = 0; b < bars; b++) {
        const f1 = 125 * Math.pow(10000 / 125, b / bars)
        const f2 = 125 * Math.pow(10000 / 125, (b + 1) / bars)
        const i1 = Math.floor((f1 / (sampleRate / 2)) * freqData.length)
        const i2 = Math.max(i1 + 1, Math.floor((f2 / (sampleRate / 2)) * freqData.length))
        let v = 0
        for (let i = i1; i < i2; i++) v = Math.max(v, freqData[i] || 0)
        const h = (v / 255) * (H - 30)
        const x0 = fx(f1)
        const grad = ctx.createLinearGradient(0, H - 18 - h, 0, H - 18)
        grad.addColorStop(0, version === 'B' ? '#f472b6' : '#60a5fa')
        grad.addColorStop(1, version === 'B' ? 'rgba(244,114,182,0.15)' : 'rgba(96,165,250,0.15)')
        ctx.fillStyle = grad
        ctx.fillRect(x0 + 1, H - 18 - h, Math.max(1, fx(f2) - x0 - 2), h)
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'
      ctx.lineWidth = 1.3
      ctx.beginPath()
      for (let i = 0; i < timeData.length; i += 4) {
        const xx = (i / timeData.length) * W
        const yy = 28 + ((timeData[i] - 128) / 128) * 22
        if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy)
      }
      ctx.stroke()
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [engine, thresholds, version])

  return (
    <div className="scope-wrap">
      <canvas ref={canvas} className="scope" aria-label="Live sound spectrum and waveform" />
      <div className="scope-legend">
        <span><i style={{ background: version === 'B' ? '#f472b6' : '#60a5fa' }} />spectrum</span>
        <span><i style={{ background: '#fff' }} />waveform</span>
        {thresholds && <span><i style={{ background: '#fbbf24' }} />threshold</span>}
      </div>
    </div>
  )
}

function Simulator({ audiogram, onStep }) {
  const [sound, setSound] = useState(SOUNDS[0])
  const [ear, setEar] = useState('Right')
  const [playing, setPlaying] = useState(null)   // 'A', 'B' or null
  const [engine, setEngine] = useState(null)
  const [step, setStep] = useState(null)
  const [error, setError] = useState('')
  const stopRef = useRef(null)

  useEffect(() => () => stopRef.current && stopRef.current(), [])

  // For "Both", the worse threshold at each frequency is used
  const thresholds = !audiogram ? null
    : ear === 'Right' ? audiogram.right
      : ear === 'Left' ? audiogram.left
        : audiogram.right.map((r, i) => Math.max(r, audiogram.left[i]))

  function reset() {
    stopRef.current = null
    setPlaying(null)
    setEngine(null)
    setStep(null)
    onStep(null)
  }

  function stop() {
    if (stopRef.current) stopRef.current()
    reset()
  }

  function start(version) {
    if (playing) { const same = playing === version; stop(); if (same) return }
    setError('')
    try {
      const handle = play({
        sound, ear, thresholds: version === 'B' ? thresholds : null,
        onStep: (i) => { setStep(i); onStep(i) },
        onEnd: reset,
      })
      stopRef.current = handle.stop
      setEngine(handle)
      setPlaying(version)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <Card>
      <div className="row between center">
        <h2>Sound simulator</h2>
        {playing && <button className="btn small outline" onClick={stop}><Square size={12} /> Stop</button>}
      </div>

      <div className="small mt">Sound</div>
      <div className="sound-grid" style={{ marginTop: 6 }}>
        {SOUNDS.map((s) => (
          <button key={s.id} title={s.hint} className={'sound-btn' + (s.id === sound.id ? ' on' : '')} onClick={() => { stop(); setSound(s) }}>
            <span aria-hidden="true">{s.emoji}</span> {s.label}
          </button>
        ))}
      </div>
      <div className="small" style={{ marginTop: 6 }}>{sound.hint}</div>

      <div className="row between center mt">
        <span className="small">Ear</span>
        <Segmented options={['Right', 'Left', 'Both']} value={ear} onChange={(v) => { stop(); setEar(v) }} />
      </div>

      <div className="grid-2 mt">
        {['A', 'B'].map((version) => (
          <button key={version} className={'ab-btn' + (playing === version ? ' on' : '')} disabled={version === 'B' && !audiogram} onClick={() => start(version)}>
            <span className="small">{version}</span>
            <b>{version === 'A' ? 'Normal hearing' : 'With this hearing'}</b>
            {playing === version ? <Pause size={22} /> : <Play size={22} />}
          </button>
        ))}
      </div>

      <div className="mt"><SoundScope engine={engine} thresholds={playing === 'A' ? null : thresholds} version={playing} /></div>
      <div className="freq-chips mt">
        {FREQUENCIES.map((f, i) => <span key={f} className={'freq-chip' + (step === i ? ' on' : '')}>{LABELS[i]} Hz</span>)}
      </div>
      {!audiogram && <p className="small mt">Enter an audiogram to hear version B.</p>}
      {error && <p className="small mt">{error}</p>}
    </Card>
  )
}

// Thresholds -10 to 120 dB HL in 5 dB steps
const DB_OPTIONS = []
for (let db = -10; db <= 120; db += 5) DB_OPTIONS.push(String(db))
const TYMPANOGRAMS = ['Type A', 'Type As', 'Type Ad', 'Type B', 'Type C', 'Not done']

function AudiogramForm({ patientId, onClose, onSaved }) {
  const toast = useToast()
  const [testDate, setTestDate] = useState(new Date().toISOString().slice(0, 10))
  const [right, setRight] = useState(FREQUENCIES.map(() => ''))
  const [left, setLeft] = useState(FREQUENCIES.map(() => ''))
  const [tympanometryRight, setTympRight] = useState('')
  const [tympanometryLeft, setTympLeft] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const setValue = (list, setList, i) => (value) => setList(list.map((v, j) => (j === i ? value : v)))
  const preview = (list) => list.map((v) => (v === '' ? NaN : Number(v)))

  async function save() {
    setError('')
    // Untested frequencies can stay empty; at least one value is needed
    const filled = [...right, ...left].filter((v) => v !== '')
    if (!filled.length) return setError('Enter at least one threshold')
    // Data validation (Lecture 4: range check): -10 to 120 dB HL
    if (filled.some((v) => !Number.isFinite(Number(v)) || Number(v) < -10 || Number(v) > 120)) return setError('Thresholds must be between -10 and 120 dB HL')
    setSaving(true)
    try {
      await api.post('/audiograms', { patientId, testDate, right: right.map((v) => (v === '' ? null : Number(v))), left: left.map((v) => (v === '' ? null : Number(v))), tympanometryRight, tympanometryLeft })
      toast.success('Audiogram saved')
      onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const row = (label, color, list, setList) => (
    <tr>
      <td><b style={{ color }}>{label}</b></td>
      {FREQUENCIES.map((f, i) => (
        <td key={f} style={{ minWidth: 86 }}><Combo options={DB_OPTIONS} value={list[i]} onChange={setValue(list, setList, i)} placeholder="dB" /></td>
      ))}
    </tr>
  )

  return (
    <Modal title="New audiogram" onClose={onClose} width={860}
      footer={<><button className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save audiogram'}</button></>}>
      <div className="col">
        <div className="form-grid">
          <Field label="Test date"><input className="field" type="date" value={testDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setTestDate(e.target.value)} /></Field>
          <Field label="Tympanometry right"><Combo options={TYMPANOGRAMS} value={tympanometryRight} onChange={setTympRight} /></Field>
          <Field label="Tympanometry left"><Combo options={TYMPANOGRAMS} value={tympanometryLeft} onChange={setTympLeft} /></Field>
        </div>
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>dB HL</th>{LABELS.map((l) => <th key={l}>{l} Hz</th>)}</tr></thead>
            <tbody>
              {row('Right', '#dc2626', right, setRight)}
              {row('Left', '#2563eb', left, setLeft)}
            </tbody>
          </table>
        </div>
        {/* Live preview while typing */}
        <Audiogram data={{ frequencies: LABELS, right: preview(right), left: preview(left) }} width={680} height={260} />
        {error && <div className="state error">{error}</div>}
      </div>
    </Modal>
  )
}
