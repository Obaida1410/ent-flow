// =========================================================
// live.js  (v2.7: "update the info everywhere")
// Asks the server every few seconds which areas changed
// (GET /api/sync?since=<version>). When another user or another tab
// changed something, every open screen that loads data with useLoad
// reloads quietly. Only area names come back, never patient data.
// =========================================================
import { api, clientId } from './api.js'

const EVERY_MS = 4000
const EVENT = 'entflow:changed'
let version = null
let epoch = null
let timer = null
let busy = false

async function tick() {
  if (busy || document.visibilityState !== 'visible') return
  busy = true
  try {
    const r = await api.get('/sync', { since: version === null ? 0 : version })
    const first = version === null
    const restarted = epoch !== null && r.epoch !== epoch
    const others = (r.changes || []).filter((c) => c.client !== clientId)
    version = r.version
    epoch = r.epoch
    if (!first && (restarted || r.reset || others.length)) {
      window.dispatchEvent(new CustomEvent(EVENT, { detail: { topics: [...new Set(others.map((c) => c.topic))], all: restarted || r.reset } }))
    }
  } catch { /* offline for a moment: try again next tick */ } finally { busy = false }
}

export function startLive() {
  if (timer) return
  version = null
  tick()
  timer = setInterval(tick, EVERY_MS)
  document.addEventListener('visibilitychange', tick)
}

export function stopLive() {
  clearInterval(timer)
  timer = null
  document.removeEventListener('visibilitychange', tick)
}

// Reload when something changed. topics: null = any area.
export function onLiveChange(handler, topics = null) {
  const listener = (e) => {
    if (!topics || e.detail.all || e.detail.topics.some((t) => topics.includes(t))) handler(e.detail)
  }
  window.addEventListener(EVENT, listener)
  return () => window.removeEventListener(EVENT, listener)
}

// Do not reload under someone who is typing; try again when they stop
export const isTyping = () => {
  const el = document.activeElement
  return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable))
}
