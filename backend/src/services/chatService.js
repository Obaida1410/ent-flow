// =========================================================
// chatService.js
// The "System help" chatbot. It explains how to use ENT Flow for the
// signed-in role. It never gives medical advice and never reads patient
// records.
//
// Speed: most questions are answered INSTANTLY from the help articles
// below (key phrase + word matching, no network call). The AI model is
// only asked when no article clearly matches, with a short timeout, no
// retries and the faster model first; its answers are cached. If the AI
// is slow or busy, the best help articles are returned instead.
// =========================================================
const ai = require('./aiService')
const config = require('../config')
const { ROLE_LABELS } = require('../auth/permissions')
const v = require('../utils/validate')

// One entry per task. "roles" limits which users see the answer.
const HELP = [
  { keys: ['login', 'sign in', 'password', 'forgot', 'دخول', 'كلمة السر', 'تسجيل الدخول', 'نسيت', 'باسورد'], roles: '*', text: 'Sign in with your username, email or phone and your password. After 5 wrong passwords the account is locked for 15 minutes. If you forgot your password, ask the clinic administrator to reset it; you will choose a new one at the next sign-in. Change your password from the menu under your name.' },
  { keys: ['register', 'new patient', 'create profile', 'child', 'parent', 'تسجيل', 'حساب', 'طفل'], roles: ['patient', 'receptionist', 'doctor'], text: 'New patients choose "Patient" on the sign-in page and press "Create new profile". Tick "This profile is for a child" to add the parent or guardian details; the account then belongs to the parent. Reception can also add patients from Patients → Add patient.' },
  { keys: ['book', 'appointment', 'reschedule', 'cancel', 'queue', 'check in', 'موعد', 'حجز', 'مواعيد', 'ميعاد', 'إلغاء'], roles: ['receptionist', 'doctor'], text: 'Reception books visits from Live queue → New booking (or Schedule → Add appointment). Pick the patient, date, time, reason and flag; double bookings for the doctor are refused. Use "Check in" when the patient arrives. To move or cancel, open the appointment and change the time or status.' },
  { keys: ['history', 'sheet', 'medical history', 'examination', 'form'], roles: ['doctor', 'nurse'], text: 'Open Consultation → "Medical sheet". It follows the clinic paper sheet: personal data, past and family history (saved once per patient), then complaint, ear, vestibular, nose, oropharynx, larynx, investigations, treatment, diagnosis, operation and later visits (saved per visit). Every field is a dropdown with search; type anything that is not in the list and it is remembered.' },
  { keys: ['record', 'dictate', 'voice', 'transcri', 'microphone', 'asr'], roles: ['doctor'], text: 'In Consultation → "Conversation & note", choose Arabic or English and press Record. The browser turns speech into text while you talk (Chrome or Edge, allow the microphone). Press Stop, then "Save as transcript"; it is saved as a draft. Review and edit it, then press "Copy to note". The mic button on each note field is for quick dictation.' },
  { keys: ['ocr', 'scan', 'document', 'handwrit', 'osr', 'medicine box'], roles: ['nurse', 'doctor', 'receptionist'], text: 'Go to Document scan, pick the patient and document type, upload a photo, then press "Read printed text (OCR)" or "Read handwriting (OSR)". Check each extracted field with ✓ or ✕; nothing is saved to the record until you accept. Accepted medicine boxes can be added to the patient medication list.' },
  { keys: ['prescri', 'drug', 'medicine', 'dose', 'روشت', 'وصف', 'دواء', 'وصفة', 'روشتة', 'جرعة'], roles: ['doctor'], text: 'Prescriptions → search the medicine (clinic catalog, previous use and openFDA). Pick dose, route, frequency and duration from the dropdowns or type your own. Safety checks (allergies, duplicates, child weight, codeine under 12) update live; red checks block saving. Print opens a clean printable page.' },
  { keys: ['summary', 'summar', 'ملخص'], roles: ['doctor'], text: 'After the visit, open the "Summary" tab and press "Generate summary". It is a draft: edit it if needed and press Approve. The patient history summary is on the Patient record page.' },
  { keys: ['treatment plan', 'first line', 'second line', 'third line'], roles: ['doctor'], text: 'In Consultation → "Treatment plan" (P of SOAP), work through the stepper 1 → 2 → 3: first line, second line if the first fails, third line if the second fails. "Guideline order" prepares all three lines from a published guideline in one click; then edit and press Save plan.' },
  { keys: ['suggest', 'decision', 'ai'], roles: ['doctor'], text: 'Consultation → "Decision support" → "Run checks". Red flags, allergy alerts and guideline templates come from fixed rules; diagnosis candidates come from the AI if it is configured. Each suggestion must be accepted or rejected by you and the decision is logged.' },
  { keys: ['follow', 'red', 'check-in', 'checkin', 'متابعة', 'المتابعة', 'يومي', 'حرارة', 'نزيف'], roles: ['doctor', 'nurse', 'patient'], text: 'Patients in a follow-up program answer a daily check-in. Fresh bleeding, inability to drink or a temperature of 38.5 °C or more make the result Red and notify the doctor. Doctors review and acknowledge them from Follow-up alerts.' },
  { keys: ['surgery', 'operation', 'fasting', 'before your surgery', 'عملية', 'صيام', 'جراحة', 'العملية', 'أكل قبل'], roles: ['doctor', 'nurse', 'patient'], text: 'Doctors create a "Before your surgery" checklist for a patient from the Before surgery page. The patient sees it in the app in English or Arabic and ticks each item. Fasting times follow the 2023 ASA guideline.' },
  { keys: ['user', 'role', 'account', 'deactivat', 'reset'], roles: ['admin'], text: 'User management: search and filter users, create accounts, change roles, activate or deactivate, and reset passwords (a one-time temporary password is shown once). You cannot change your own role or deactivate yourself.' },
  { keys: ['audit', 'log', 'export'], roles: ['admin'], text: 'Audit logs: filter by user, role, action, entity and dates; open an event to see its details; export the filtered list as CSV. Audit records cannot be edited or deleted.' },
  { keys: ['language', 'arabic', 'عربي', 'لغة', 'اللغة', 'انجليزي'], roles: ['patient'], text: 'Use the English / العربية switch at the top of the patient app.' },
  { keys: ['alert', 'pop', 'popup', 'notification', 'bell', 'تنبيه', 'تنبيهات', 'إشعار'], roles: ['doctor', 'nurse', 'receptionist', 'admin'], text: 'Clinical alerts do not pop up over the page. They are collected under the "Alerts" button in the top bar (the number shows how many). Press it when you want to see them; each alert can be opened or dismissed. The bell holds general notifications.' },
  { keys: ['news', 'conference', 'congress', 'meeting', 'event', 'guideline update', 'أخبار', 'مؤتمر', 'مؤتمرات'], roles: ['doctor'], text: 'Open "ENT news & events" in the sidebar. "Conferences" lists upcoming and past ENT meetings (AAO-HNSF, COSM, IFOS, ERS, WHO); "Latest news" lists new guidelines and research. Every item links to its official source.' },
  { keys: ['audiogram', 'hearing', 'simulat', 'sound', 'hear what', 'سمع', 'السمع', 'سماعة', 'رسم السمع'], roles: ['doctor', 'nurse'], text: 'Hearing tools → pick the patient. The audiogram shows the WHO 2021 grade bands. In the Sound simulator choose a sound and an ear, then press A (normal hearing) or B (with this hearing). The live graph shows the sound spectrum against the patient thresholds, and the audiogram highlights the frequency being played.' },
  { keys: ['kids', 'child mode', 'cartoon', 'أطفال', 'الأطفال', 'وضع الأطفال', 'كرتون'], roles: ['patient'], text: 'Child profiles open in Kids mode with friendly characters, a face scale for pain and stars for each check-in. A parent can switch it off with the "Kids mode" button at the top.' },
  { keys: ['soap', 'steps', 'tabs', 'consultation'], roles: ['doctor'], text: 'The consultation follows SOAP: S = Medical sheet and Conversation & note, O = Examination, A = Decision support, P = Treatment plan (lines 1 → 2 → 3), then Summary to sign off.' },
]

// Other words people use for the same thing (lower case)
const SYNONYMS = { appointment: ['booking', 'slot'], prescri: ['rx', 'medication'], record: ['recording', 'speech'], user: ['staff', 'employee'], ocr: ['photo', 'upload'], summary: ['report'], alert: ['warning'] }

function relevantHelp(role) {
  return HELP.filter((h) => h.roles === '*' || h.roles.includes(role))
}

// Scores each article: a whole key phrase counts 3, a synonym 2, a partial word 1
function scoreArticles(role, question) {
  const q = ' ' + question.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ') + ' '
  const words = q.split(/\s+/).filter((w) => w.length > 2)
  return relevantHelp(role).map((h) => {
    let score = 0
    for (const key of h.keys) {
      if (q.includes(key)) score += 3
      else if (key.split(' ').some((part) => part.length > 3 && words.some((w) => w.startsWith(part) || (w.length > 3 && part.startsWith(w))))) score += 1
      for (const alt of SYNONYMS[key] || []) if (q.includes(alt)) score += 2
    }
    return { h, score }
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score)
}

function keywordAnswer(role, question) {
  const scored = scoreArticles(role, question)
  if (!scored.length) {
    return `I can help with using ENT Flow. Try asking about: ${relevantHelp(role).map((h) => h.keys[0]).join(', ')}.`
  }
  return scored.slice(0, 2).map((x) => x.h.text).join('\n\n')
}

// Small in-memory cache of AI answers: role + question -> answer
const cache = new Map()
const CACHE_MAX = 200
const MEDICAL_ONLY = 'I can only help with using the system. For medical questions please contact the clinic or your doctor.'

function positive(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

async function ask(user, body) {
  const question = v.text(body, 'question', { required: true, max: 1000 })
  const history = v.list(body, 'history', { max: 10 })
    .filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.text === 'string')
    .map((m) => ({ role: m.role, text: m.text.slice(0, 1500) }))
  const medical = /\b(should i take|dose for|diagnos|is it serious|treat my|what medicine)\b/i.test(question)
  if (medical) return { answer: MEDICAL_ONLY, source: 'Help articles · instant' }

  // 1. Instant answer when a help article clearly matches (no network call)
  const scored = scoreArticles(user.role, question)
  if (scored.length && (scored[0].score >= 3 || !ai.isEnabled())) {
    const top = scored[1] && scored[1].score >= scored[0].score ? 2 : 1
    return { answer: scored.slice(0, top).map((x) => x.h.text).join('\n\n'), source: 'Help articles · instant' }
  }
  if (!ai.isEnabled()) return { answer: keywordAnswer(user.role, question), source: 'Help articles (AI not configured)' }

  // 2. Cached AI answer
  const cacheKey = user.role + '|' + question.trim().toLowerCase()
  if (cache.has(cacheKey)) {
    const hit = cache.get(cacheKey)
    return { answer: hit.answer, source: hit.source + ' · cached' }
  }

  // 3. Ask the AI quickly: faster model first, short timeout, no retries, short answer
  const system = `You are the in-app help assistant of ENT Flow, a clinic system for an ear, nose and throat clinic.
The user is signed in as: ${ROLE_LABELS[user.role]}.
Answer only questions about how to use ENT Flow, using the help articles below. Answer in at most 4 short steps.
Never give medical advice, diagnoses or doses; for medical questions tell the user to contact the clinic or their doctor.
If the articles do not cover the question, say so and suggest contacting the clinic administrator.
Reply in the language the user writes in (English or Arabic).

<help_articles>
${relevantHelp(user.role).map((h) => '- ' + h.text).join('\n')}
</help_articles>`
  const transcript = history.slice(-4).map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n')
  try {
    const result = await ai.complete({
      system,
      content: (transcript ? `Earlier conversation:\n${transcript}\n\n` : '') + `Question: ${question}`,
      maxTokens: 350,
      models: [config.ai.fallbackModel, config.ai.model],
      timeoutMs: positive(process.env.HELP_AI_TIMEOUT_MS, 8000),
      retries: 0,
    })
    const answer = { answer: result.text, source: `AI: ${result.model}` }
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value)
    cache.set(cacheKey, answer)
    return answer
  } catch {
    // The model is slow, busy or unreachable: answer from the help articles instead
    return { answer: keywordAnswer(user.role, question), source: 'Help articles (AI busy, answered without AI)' }
  }
}

module.exports = { ask, keywordAnswer, scoreArticles, HELP }
