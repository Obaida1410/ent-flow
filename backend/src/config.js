// =========================================================
// config.js
// Every setting the backend uses lives here, read once from the
// environment (.env). No other file reads process.env directly.
// =========================================================
const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '..', '.env') })

const ROOT = path.join(__dirname, '..')

function number(name, fallback) {
  const value = Number(process.env[name])
  return Number.isFinite(value) && process.env[name] !== '' ? value : fallback
}

const isProduction = process.env.NODE_ENV === 'production'

// A missing JWT secret is only tolerated in development. In production the
// server refuses to start, so tokens can never be signed with a known value.
const jwtSecret = process.env.JWT_SECRET || (isProduction ? '' : 'dev-only-secret-change-me-' + ROOT)
if (!jwtSecret) {
  throw new Error('JWT_SECRET must be set in production')
}

const config = {
  isProduction,
  port: number('PORT', 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  trustProxy: /^\d+$/.test(process.env.TRUST_PROXY || '') ? Number(process.env.TRUST_PROXY) : (process.env.TRUST_PROXY || 'loopback'),

  paths: {
    root: ROOT,
    data: process.env.DATA_DIR || path.join(ROOT, 'data'),
    uploads: process.env.UPLOAD_DIR || path.join(ROOT, 'uploads'),
    database: process.env.DATABASE_FILE || path.join(process.env.DATA_DIR || path.join(ROOT, 'data'), 'ent-flow.db'),
    tessdata: path.join(process.env.DATA_DIR || path.join(ROOT, 'data'), 'tessdata'),
    frontendBuild: path.join(ROOT, '..', 'frontend', 'dist'),
  },

  auth: {
    jwtSecret,
    accessTokenMinutes: number('ACCESS_TOKEN_MINUTES', 15),
    refreshTokenDays: number('REFRESH_TOKEN_DAYS', 7),
    bcryptRounds: number('BCRYPT_ROUNDS', 12),
    // Account lockout after repeated wrong passwords (per account)
    maxFailedAttempts: number('MAX_FAILED_ATTEMPTS', 5),
    lockMinutes: number('LOCK_MINUTES', 15),
    // Rate limit on the login endpoint (per IP address)
    loginWindowMinutes: number('LOGIN_WINDOW_MINUTES', 15),
    loginMaxPerWindow: number('LOGIN_MAX_PER_WINDOW', 20),
    refreshCookieName: 'entflow_refresh',
    minPasswordLength: 8,
  },

  uploads: {
    maxFileMb: number('MAX_UPLOAD_MB', 15),
  },

  // Google AI (Gemini API) is used for summaries, decision support,
  // handwriting reading (OSR), autocomplete and the help chatbot.
  // Main model: fast Gemini Flash-Lite; if it is busy, Gemma 4 is tried.
  ai: {
    apiKey: process.env.GEMINI_API_KEY || '',
    enabled: Boolean(process.env.GEMINI_API_KEY),
    baseUrl: (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, ''),
    model: process.env.AI_MODEL || 'gemini-3.5-flash-lite',
    fallbackModel: process.env.AI_FALLBACK_MODEL || 'gemma-4-26b-a4b-it',
    maxTokens: number('AI_MAX_TOKENS', 4000),
    timeoutMs: number('AI_TIMEOUT_MS', 30000),
    retries: number('AI_RETRIES', 1),
  },

  ocr: {
    languages: process.env.OCR_LANGUAGES || 'eng+ara',
    // Language data is downloaded once from this CDN, then cached in data/tessdata
    langPath: process.env.OCR_LANG_PATH || 'https://tessdata.projectnaptha.com/4.0.0',
  },

  drugs: {
    openFdaBaseUrl: 'https://api.fda.gov/drug/drugsfda.json',
    openFdaApiKey: process.env.OPENFDA_API_KEY || '',
    drugBankApiKey: process.env.DRUGBANK_API_KEY || '',
    drugBankBaseUrl: process.env.DRUGBANK_BASE_URL || 'https://api.drugbank.com/v1',
    timeoutMs: number('DRUG_API_TIMEOUT_MS', 6000),
  },

  clinic: {
    name: process.env.CLINIC_NAME || 'ENT Flow Clinic',
    address: process.env.CLINIC_ADDRESS || 'Cairo, Egypt',
    phone: process.env.CLINIC_PHONE || '',
    timezone: process.env.CLINIC_TIMEZONE || 'Africa/Cairo',
  },
}

module.exports = config
