// =========================================================
// TranscriptPanel.jsx
// Records the consultation conversation and turns it into text with the
// browser's own speech recognition (Web Speech API, Chrome / Edge).
//
// 1. Record starts continuous recognition in Arabic or English. The text
//    appears live while people speak (grey = still being recognised).
// 2. Stop saves the text as a Draft transcript (POST /api/transcriptions).
//    No audio is uploaded or stored by ENT Flow.
// 3. The doctor edits the draft, marks it Reviewed, and can copy it into
//    one of the structured note fields. Nothing is copied automatically.
// =========================================================
import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Copy, Check, Info, Trash2 } from 'lucide-react'
import { Card, Tag, Segmented } from '../ui.jsx'
import { Combo, SmartText, dictationSupported } from '../fields.jsx'
import { useToast } from '../feedback.jsx'
import { formatTime } from '../clinical.jsx'
import { api } from '../../services/api.js'

const LANGUAGES = { Arabic: 'ar-EG', English: 'en-US' }
const SpeechRecognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)

export default function TranscriptPanel({ visitId, patientId, transcripts, onReload, noteFields, onCopyToNote }) {
  const toast = useToast()
  const [language, setLanguage] = useState('Arabic')
  const [recording, setRecording] = useState(false)
  const [finalText, setFinalText] = useState('')
  const [interim, setInterim] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [saving, setSaving] = useState(false)
  const recognition = useRef(null)
  const wantRecording = useRef(false)
  const timer = useRef(null)
  const startedAt = useRef(0)

  // Stop everything if the page is left while recording
  useEffect(() => () => { wantRecording.current = false; clearInterval(timer.current); if (recognition.current) recognition.current.stop() }, [])

  function listen() {
    const r = new SpeechRecognition()
    r.lang = LANGUAGES[language]
    r.continuous = true
    r.interimResults = true
    r.onresult = (e) => {
      let done = ''
      let pending = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) done += e.results[i][0].transcript.trim() + ' '
        else pending += e.results[i][0].transcript
      }
      if (done) setFinalText((t) => t + done)
      setInterim(pending)
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        wantRecording.current = false
        toast.error('Microphone access was refused by the browser')
      }
    }
    // The browser ends recognition after a pause; start again while still recording
    r.onend = () => {
      setInterim('')
      if (wantRecording.current) listen()
      else setRecording(false)
    }
    recognition.current = r
    r.start()
  }

  function start() {
    setFinalText('')
    setInterim('')
    setSeconds(0)
    startedAt.current = Date.now()
    timer.current = setInterval(() => setSeconds(Math.round((Date.now() - startedAt.current) / 1000)), 1000)
    wantRecording.current = true
    setRecording(true)
    listen()
  }

  function stop() {
    wantRecording.current = false
    clearInterval(timer.current)
    if (recognition.current) recognition.current.stop()
  }

  async function save() {
    const text = (finalText + ' ' + interim).trim()
    if (!text) return
    setSaving(true)
    try {
      await api.post('/transcriptions', { text, visitId, patientId, language: LANGUAGES[language].slice(0, 2), durationS: seconds })
      setFinalText('')
      setInterim('')
      toast.success('Transcript saved as a draft. Please review it.')
      onReload()
    } catch (err) { toast.error(err) } finally { setSaving(false) }
  }

  const hasText = Boolean((finalText + interim).trim())

  return (
    <div className="col" style={{ width: 400, flex: 'none' }}>
      <Card>
        <div className="row between center">
          <h3>Conversation</h3>
          <Segmented options={Object.keys(LANGUAGES)} value={language} onChange={(l) => !recording && setLanguage(l)} />
        </div>
        {!dictationSupported ? (
          <div className="state mt" style={{ alignItems: 'flex-start' }}>
            <Info size={16} />
            <span>Speech-to-text runs in the browser and needs Google Chrome or Microsoft Edge. You can still type the note.</span>
          </div>
        ) : (
          <>
            <p className="small mt">Speech is turned into text by the browser while you talk. Choose the main language of the conversation before you start.</p>
            <div className="row center mt">
              {recording
                ? <button className="btn danger" onClick={stop}><Square size={14} /> Stop ({seconds}s)</button>
                : <button className="btn" onClick={start}><Mic size={14} /> Record</button>}
              {recording && <span className="recording-dot" />}
              {recording && <span className="small">Listening in {language}…</span>}
            </div>
            {(recording || hasText) && (
              <div className="card inner mt" dir={language === 'Arabic' ? 'rtl' : 'ltr'} style={{ minHeight: 70, fontSize: 13, lineHeight: 1.6 }}>
                {finalText}
                <span style={{ color: '#94a3b8' }}>{interim}</span>
                {!finalText && !interim && <span className="small">Waiting for speech…</span>}
              </div>
            )}
            {!recording && hasText && (
              <div className="row mt" style={{ justifyContent: 'flex-end' }}>
                <button className="btn small outline" onClick={() => { setFinalText(''); setInterim('') }}><Trash2 size={13} /> Discard</button>
                <button className="btn small" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save as transcript'}</button>
              </div>
            )}
          </>
        )}
      </Card>

      {transcripts.length === 0 && <div className="card inner muted">No transcripts for this visit yet.</div>}
      {transcripts.map((t) => <TranscriptCard key={t.id} transcript={t} noteFields={noteFields} onCopyToNote={onCopyToNote} onSaved={onReload} />)}
    </div>
  )
}

function TranscriptCard({ transcript, noteFields, onCopyToNote, onSaved }) {
  const toast = useToast()
  const [text, setText] = useState(transcript.text)
  const [target, setTarget] = useState('History')
  useEffect(() => { setText(transcript.text) }, [transcript.text])

  async function save(status) {
    try {
      await api.patch(`/transcriptions/${transcript.id}`, { text, status })
      toast.success(status === 'Reviewed' ? 'Transcript reviewed' : 'Transcript saved')
      onSaved()
    } catch (err) { toast.error(err) }
  }

  return (
    <Card>
      <div className="row between center">
        <span className="small">{formatTime(transcript.createdAt)}{transcript.language ? ` · ${transcript.language === 'ar' ? 'Arabic' : 'English'}` : ''}{transcript.durationS ? ` · ${transcript.durationS}s` : ''}</span>
        <Tag color={transcript.status === 'Reviewed' ? 'green' : 'soft-amber'}>{transcript.status}</Tag>
      </div>
      <div className="mt"><SmartText multiline rows={6} label="Consultation transcript" value={text} onChange={setText} /></div>
      <div className="row wrap center mt" style={{ gap: 6 }}>
        <button className="btn small outline" onClick={() => save(transcript.status)}>Save edit</button>
        {transcript.status !== 'Reviewed' && <button className="btn small outline" onClick={() => save('Reviewed')}><Check size={13} /> Mark reviewed</button>}
        <div className="grow" />
        <div style={{ width: 130 }}><Combo options={noteFields} value={target} onChange={setTarget} allowCustom={false} /></div>
        <button className="btn small" onClick={() => onCopyToNote(target, text)}><Copy size={13} /> Copy to note</button>
      </div>
    </Card>
  )
}
