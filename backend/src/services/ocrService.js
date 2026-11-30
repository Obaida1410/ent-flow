// =========================================================
// ocrService.js
// Reads text from scanned documents.
//
// OCR (printed text)      Tesseract.js 5, running locally in the backend.
//                         English + Arabic. Language data is downloaded
//                         once and cached in data/tessdata.
// OSR (handwriting)       Gemma 4 vision (handwriting is beyond what
//                         Tesseract reads reliably). Without an AI key the
//                         backend falls back to Tesseract and says so.
//
// The result is a suggestion: extracted fields are shown with a
// confidence and a person accepts or rejects each one.
// =========================================================
const fs = require('fs')
const config = require('../config')
const ai = require('./aiService')
const { DRUGS } = require('../reference/catalog')
const { badRequest } = require('../utils/errors')

let workerPromise = null

function getWorker() {
  if (!workerPromise) {
    const { createWorker } = require('tesseract.js')
    fs.mkdirSync(config.paths.tessdata, { recursive: true })
    workerPromise = createWorker(config.ocr.languages, 1, { langPath: config.ocr.langPath, cachePath: config.paths.tessdata })
      .catch((error) => { workerPromise = null; throw error })
  }
  return workerPromise
}

async function tesseract(filePath) {
  const worker = await getWorker()
  const { data } = await worker.recognize(filePath)
  return { text: (data.text || '').trim(), confidence: Math.round(data.confidence || 0), engine: `Tesseract.js 5 (${config.ocr.languages})` }
}

const OSR_SYSTEM = `You transcribe scanned medical documents and handwriting for an ENT clinic.
Copy the text exactly as written, keeping line breaks. Write [illegible] for words you cannot read; never guess drug names or doses.
After the text, nothing else.`

// Gemma 4 reads the image (or PDF) and returns the transcription
async function aiRead(filePath, mimeType) {
  const data = fs.readFileSync(filePath).toString('base64')
  const block = mimeType === 'application/pdf'
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
    : { type: 'image', source: { type: 'base64', media_type: mimeType, data } }
  const result = await ai.complete({ system: OSR_SYSTEM, content: [block, { type: 'text', text: 'Transcribe this document.' }], maxTokens: 4000 })
  const illegible = (result.text.match(/\[illegible\]/g) || []).length
  const words = result.text.split(/\s+/).length || 1
  return { text: result.text, confidence: Math.max(30, Math.round(100 - (illegible / words) * 400)), engine: `Gemma 4 vision (${result.model})` }
}

/** mode: 'ocr' (printed) or 'osr' (handwriting) */
async function read(filePath, mimeType, mode) {
  const isImage = /^image\/(png|jpe?g|webp|gif)$/.test(mimeType)
  if (mimeType === 'application/pdf' && !ai.isEnabled()) throw badRequest('PDF reading needs the AI service; upload a photo (JPG/PNG) of the page instead.')
  if (!isImage && mimeType !== 'application/pdf') throw badRequest('Only images (JPG, PNG, WEBP) and PDF can be read')
  if ((mode === 'osr' || mimeType === 'application/pdf') && ai.isEnabled()) return { ...(await aiRead(filePath, mimeType)), warning: null }
  const result = await tesseract(filePath)
  return { ...result, warning: mode === 'osr' ? 'Handwriting read with printed-text OCR because the AI service is not configured. Check every field carefully.' : null }
}

// ---------- Field extraction ----------
const STRENGTH = /(\d+(?:[.,]\d+)?\s?(?:mg|mcg|µg|g|ml|%|iu)(?:\s?\/\s?\d*\s?(?:ml|g))?)/i
const EXPIRY = /(?:exp(?:iry)?\.?|use before|ينتهي)\s*[:.]?\s*(\d{1,2}[/.-]\d{2,4})/i
const FORMS = ['film-coated tablet', 'tablet', 'capsule', 'syrup', 'suspension', 'nasal spray', 'ear drops', 'eye drops', 'drops', 'spray', 'cream', 'ointment', 'sachet', 'mouthwash', 'ampoule']

// Similarity of two strings by shared word pieces (0..1)
function similarity(a, b) {
  const grams = (s) => {
    const clean = s.toLowerCase().replace(/[^a-z0-9]/g, '')
    const set = new Set()
    for (let i = 0; i < clean.length - 1; i++) set.add(clean.slice(i, i + 2))
    return set
  }
  const x = grams(a)
  const y = grams(b)
  if (!x.size || !y.size) return 0
  let shared = 0
  for (const g of x) if (y.has(g)) shared++
  return (2 * shared) / (x.size + y.size)
}

function catalogMatches(text) {
  const lower = text.toLowerCase()
  return DRUGS.map((d) => {
    const generic = d.generic.split(' ')[0]
    const contains = lower.includes(generic)
    const score = Math.max(contains ? 0.9 : 0, ...lower.split(/\n/).map((line) => similarity(line, d.name)))
    return { name: d.name, detail: `${d.generic}, ${d.route}`, score: Math.round(score * 100) / 100 }
  }).sort((a, b) => b.score - a.score).slice(0, 3)
}

// Picks structured fields from the text, by document type
function extractFields(docType, text, baseConfidence) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const field = (name, value, confidence) => ({ name, value: value || '', confidence: value ? confidence : 0 })
  if (docType === 'Medicine box' || docType === 'Prescription') {
    const matches = catalogMatches(text)
    const best = matches[0] && matches[0].score >= 0.5 ? matches[0] : null
    const strength = (text.match(STRENGTH) || [])[1]
    const form = FORMS.find((f) => text.toLowerCase().includes(f))
    const expiry = (text.match(EXPIRY) || [])[1]
    return {
      fields: [
        field('Brand', lines.find((l) => /[a-z]{3,}/i.test(l)) || '', Math.round(baseConfidence * 0.9)),
        field('Generic', best ? best.detail.split(',')[0] : '', best ? Math.round(best.score * 100) : 0),
        field('Strength', strength, Math.round(baseConfidence * 0.95)),
        field('Form', form, Math.round(baseConfidence * 0.95)),
        field('Expiry', expiry, Math.round(baseConfidence * 0.8)),
      ],
      matches,
    }
  }
  // Other documents: "Label: value" lines become fields
  const pairs = lines.map((l) => l.match(/^([^:]{2,40}):\s*(.+)$/)).filter(Boolean).slice(0, 15)
  return { fields: pairs.map((m) => field(m[1].trim(), m[2].trim(), baseConfidence)), matches: [] }
}

module.exports = { read, extractFields, similarity, catalogMatches }
