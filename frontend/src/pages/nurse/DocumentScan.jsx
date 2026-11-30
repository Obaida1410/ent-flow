// =========================================================
// DocumentScan.jsx  (wireframe W15)
// Upload a scanned document, read it with OCR (printed text, Tesseract)
// or OSR (handwriting, Gemma 4 vision), then a person accepts or
// rejects every extracted field. Nothing goes into the record until
// the review is saved.
// =========================================================
import { useEffect, useState } from 'react'
import { Check, X, Sparkles, Upload, ScanText, PenLine, Loader2, FileText } from 'lucide-react'
import { Card, Tag, Segmented } from '../../components/ui.jsx'
import { Loading, ErrorBox, Empty, useToast } from '../../components/feedback.jsx'
import { Combo } from '../../components/fields.jsx'
import PatientPicker from '../../components/PatientPicker.jsx'
import ProtectedImage from '../../components/scan/ProtectedImage.jsx'
import { formatDateTime } from '../../components/clinical.jsx'
import { useClinic } from '../../context/ClinicContext.jsx'
import useLoad from '../../hooks/useLoad.js'
import { api, openProtectedFile } from '../../services/api.js'

const QUICK_TYPES = ['Medicine box', 'Prescription', 'Referral letter', 'Lab report', 'Insurance card']

export default function DocumentScan() {
  const toast = useToast()
  const clinic = useClinic()
  const [patient, setPatient] = useState(null)
  const [docType, setDocType] = useState('Medicine box')
  const [document, setDocument] = useState(null)
  const [fields, setFields] = useState([])
  const [match, setMatch] = useState(null)
  const [busy, setBusy] = useState('')      // 'upload' | 'ocr' | 'osr' | 'save' | ''
  const [error, setError] = useState(null)
  const [showText, setShowText] = useState(false)
  const pending = useLoad(() => api.get('/documents', { reviewStatus: 'Needs review' }), [])

  // Start with the patient chosen elsewhere (queue, nurse page)
  useEffect(() => {
    if (clinic.patientId && !patient) api.get(`/patients/${clinic.patientId}`).then(setPatient).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinic.patientId])

  function open(doc) {
    setDocument(doc)
    setDocType(doc.docType)
    const extracted = doc.extracted || {}
    setFields((extracted.fields || []).map((f) => ({ ...f, decision: f.decision || null })))
    setMatch(extracted.chosenMatch || (extracted.matches && extracted.matches[0] && extracted.matches[0].score >= 0.5 ? extracted.matches[0].name : null))
    setError(null)
  }

  async function upload(file) {
    if (!file) return
    setBusy('upload')
    setError(null)
    const form = new FormData()
    form.append('file', file)
    if (patient) form.append('patientId', patient.id)
    form.append('docType', docType)
    try {
      const doc = await api.upload('/documents', form)
      open(doc)
      toast.success('Document uploaded. Now read it with OCR or OSR.')
    } catch (err) {
      setError(err)
    } finally {
      setBusy('')
    }
  }

  async function read(mode) {
    setBusy(mode)
    setError(null)
    try {
      const doc = await api.post(`/documents/${document.id}/process`, { mode })
      open(doc)
      pending.reload()
    } catch (err) {
      setError(err)
    } finally {
      setBusy('')
    }
  }

  const decide = (i, decision) => setFields(fields.map((f, j) => (j === i ? { ...f, decision } : f)))
  const edit = (i, value) => setFields(fields.map((f, j) => (j === i ? { ...f, value } : f)))
  const acceptAll = () => setFields(fields.map((f) => ({ ...f, decision: f.value ? 'accepted' : 'rejected' })))

  async function saveReview() {
    setBusy('save')
    try {
      const result = await api.post(`/documents/${document.id}/review`, { fields, chosenMatch: match, addToMedications: document.docType === 'Medicine box' })
      open(result.document)
      toast.success(result.medicationAdded ? 'Review saved. Medicine added to the patient record (assistant-entered, source: scan).' : 'Review saved')
      pending.reload()
    } catch (err) {
      toast.error(err)
    } finally {
      setBusy('')
    }
  }

  const extracted = (document && document.extracted) || {}
  const matches = extracted.matches || []
  const decided = fields.filter((f) => f.decision).length

  return (
    <div className="col">
      <div className="row between center wrap">
        <div>
          <h1>Document scan review</h1>
          <p className="muted">
            {document ? `${document.docType}${patient ? ` for ${patient.fullName}` : ''}. Uploaded by ${document.uploadedBy}, ${formatDateTime(document.createdAt)}` : 'Upload a picture of the document, then let the system read it.'}
          </p>
        </div>
        <Segmented options={QUICK_TYPES} value={QUICK_TYPES.includes(docType) ? docType : ''} onChange={setDocType} />
      </div>

      <Card>
        <div className="row center wrap" style={{ gap: 12 }}>
          <div style={{ flex: '1 1 300px' }}>
            <label className="label">Patient</label>
            {patient
              ? <div className="list-item"><b className="grow">{patient.fullName}</b><span className="small">{patient.fileNo}</span><button className="btn small outline" onClick={() => { setPatient(null); setDocument(null) }}>Change</button></div>
              : <PatientPicker onPick={(p) => { setPatient(p); clinic.selectPatient(p.id) }} />}
          </div>
          <div style={{ width: 220 }}>
            <label className="label">Document type</label>
            <Combo field="documentType" value={docType} onChange={setDocType} />
          </div>
          <div style={{ alignSelf: 'flex-end' }}>
            <label className={'btn' + (busy ? ' disabled' : '')} style={{ cursor: 'pointer' }}>
              {busy === 'upload' ? <Loader2 size={14} className="spin" /> : <Upload size={14} />} Upload scan
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden disabled={Boolean(busy)} onChange={(e) => { upload(e.target.files[0]); e.target.value = '' }} />
            </label>
          </div>
        </div>
        {!patient && <p className="small mt">Choosing the patient first links the document to their record. Medicines can only be added to the record when a patient is chosen.</p>}
      </Card>

      <ErrorBox error={error} />

      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="col" style={{ flex: 1, minWidth: 0 }}>
          <Card>
            {document ? (
              <>
                {document.mimeType.startsWith('image/')
                  ? <ProtectedImage document={document} style={{ width: '100%', maxHeight: 520, objectFit: 'contain', background: '#f6f9fd' }} />
                  : <button className="list-item" onClick={() => openProtectedFile(document.url)}><FileText size={20} /> Open PDF: {document.originalName}</button>}
                <div className="row wrap mt" style={{ gap: 8 }}>
                  <button className="btn" disabled={Boolean(busy)} onClick={() => read('ocr')}>
                    {busy === 'ocr' ? <Loader2 size={14} className="spin" /> : <ScanText size={14} />} Read printed text (OCR)
                  </button>
                  <button className="btn outline" disabled={Boolean(busy)} onClick={() => read('osr')}>
                    {busy === 'osr' ? <Loader2 size={14} className="spin" /> : <PenLine size={14} />} Read handwriting (OSR)
                  </button>
                </div>
                {(busy === 'ocr' || busy === 'osr') && <p className="small mt">Reading… The first OCR run downloads the English and Arabic language data and can take about 30 seconds.</p>}
                {document.ocrEngine && (
                  <div className="small mt">Read by {document.ocrEngine}. Overall confidence {Math.round(document.ocrConfidence)}%.</div>
                )}
                {extracted.warning && <div className="state error mt">{extracted.warning}</div>}
                {document.ocrText && (
                  <div className="mt">
                    <button className="btn small outline" onClick={() => setShowText(!showText)}>{showText ? 'Hide' : 'Show'} the text that was read</button>
                    {showText && <div className="code mt" dir="auto">{document.ocrText}</div>}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="placeholder" style={{ height: 300 }} />
                <p className="small mt">The scanned picture appears here after upload.</p>
              </>
            )}
          </Card>

          <Card>
            <h3>Waiting for review</h3>
            {pending.loading && !pending.data && <Loading />}
            <ErrorBox error={pending.error} />
            {pending.data && pending.data.length === 0 && <p className="small mt">No documents waiting.</p>}
            <div className="col mt" style={{ gap: 6 }}>
              {(pending.data || []).slice(0, 10).map((d) => (
                <button key={d.id} className={'list-item' + (document && document.id === d.id ? ' selected' : '')} onClick={() => open(d)}>
                  <ProtectedImage document={d} style={{ width: 36, height: 36 }} />
                  <div className="grow"><b style={{ fontSize: 12.5 }}>{d.docType}</b><div className="small">{formatDateTime(d.createdAt)}</div></div>
                  <Tag color="soft-amber">{d.reviewStatus}</Tag>
                </button>
              ))}
            </div>
          </Card>
        </div>

        <div className="col" style={{ width: 540 }}>
          <div className="row between center">
            <h2>Extracted fields</h2>
            <Tag color="ai"><Sparkles size={11} /> Suggestion, needs your check</Tag>
          </div>

          {!document || !document.ocrEngine ? (
            <Empty text="Upload a document and press OCR or OSR to see the fields here." />
          ) : fields.length === 0 ? (
            <Empty text="No structured fields were found. Check the text that was read." />
          ) : (
            fields.map((field, i) => {
              const low = field.confidence < 80
              return (
                <Card key={field.name + i} style={{ padding: 10, borderColor: low ? '#f59e0b' : undefined }}>
                  <div className="row center">
                    <span className="small" style={{ width: 64 }}>{field.name}</span>
                    <input className="field grow" dir="auto" value={field.value} onChange={(e) => edit(i, e.target.value)} />
                    <div style={{ width: 90 }}>
                      <div className="small">{field.confidence}% sure</div>
                      <div className="bar"><div style={{ width: field.confidence + '%', background: low ? '#f59e0b' : '#2f74d6' }} /></div>
                    </div>
                    <button className={'btn small ' + (field.decision === 'accepted' ? '' : 'outline')} title="Accept" onClick={() => decide(i, 'accepted')}><Check size={13} /></button>
                    <button className={'btn small ' + (field.decision === 'rejected' ? 'danger' : 'outline')} title="Reject" onClick={() => decide(i, 'rejected')}><X size={13} /></button>
                  </div>
                </Card>
              )
            })
          )}

          {matches.length > 0 && (
            <Card>
              <h3>Drug catalog match</h3>
              <div className="col mt" style={{ gap: 6 }}>
                {matches.map((m) => (
                  <button key={m.name} className={'list-item' + (m.name === match ? ' selected' : '')} onClick={() => setMatch(m.name === match ? null : m.name)}>
                    <div className="grow"><b style={{ fontSize: 12.5 }}>{m.name}</b><div className="small">{m.detail}</div></div>
                    <b>{m.score.toFixed(2)}</b>
                  </button>
                ))}
              </div>
            </Card>
          )}

          {fields.length > 0 && (
            <div className="row center">
              <span className="small grow">
                {document.docType === 'Medicine box'
                  ? 'Saved as "assistant-entered, source: scan" with the original picture. The doctor confirms it in the patient record.'
                  : `${decided} of ${fields.length} fields checked.`}
              </span>
              <button className="btn outline" onClick={acceptAll}>Accept all</button>
              <button className="btn" disabled={busy === 'save' || decided === 0} onClick={saveReview}>{busy === 'save' ? 'Saving…' : 'Save review'}</button>
            </div>
          )}
          {document && document.reviewStatus === 'Reviewed' && <div className="state ok">This document has been reviewed.</div>}
        </div>
      </div>
    </div>
  )
}
