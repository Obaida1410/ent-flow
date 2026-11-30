// =========================================================
// hearingSimulator.js
// "Hear what I hear": synthesises test and everyday sounds with the
// Web Audio API (no audio files needed).
//
// Version A is played as is (normal hearing). Version B goes through a
// bank of filters, one per audiogram frequency, each turned down by the
// patient's threshold at that frequency (a simple attenuation model).
// This lowers loudness only: real sensorineural loss also reduces
// clarity (frequency resolution, recruitment), which this cannot show.
// The master volume is capped.
//
// play() returns { stop, analyser } so the page can draw a live
// spectrum / waveform, and calls onStep(index) whenever a tone at
// FREQUENCIES[index] starts, so the audiogram can highlight it.
// =========================================================

export const FREQUENCIES = [250, 500, 1000, 2000, 4000, 8000]
export const SOUNDS = [
  { id: 'sweep', label: 'Pure tones', hint: 'One tone per audiogram frequency', emoji: '〰️' },
  { id: 'warble', label: 'Warble tones', hint: 'Frequency-modulated tones (used in sound-field testing)', emoji: '🎵' },
  { id: 'speech', label: 'Speech-like vowels', hint: 'Vowels "a-i-u-s-sh" with speech formants', emoji: '🗣️' },
  { id: 'birds', label: 'Birdsong', hint: 'High-pitched chirps (3–6 kHz)', emoji: '🐦' },
  { id: 'doorbell', label: 'Doorbell', hint: 'Two-tone chime (mid frequencies)', emoji: '🔔' },
  { id: 'noise', label: 'Speech-band noise', hint: 'Noise shaped across 250–8000 Hz', emoji: '🌫️' },
]
const MASTER_GAIN = 0.2          // never louder than this (cap ≤ 0.25)
const TONE_SECONDS = 0.6

// Threshold in dB HL -> gain factor. 0 dB or better = no change.
export const gainFor = (db) => Math.pow(10, -Math.max(0, db) / 20)

function noiseBuffer(context, seconds) {
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  return buffer
}

// A filter bank: one band per audiogram frequency, each with its own gain.
// Returns the input node; everything connected to it comes out "heard".
function hearingFilter(context, levels, output) {
  const input = context.createGain()
  FREQUENCIES.forEach((frequency, i) => {
    const band = context.createBiquadFilter()
    // The lowest and highest bands are shelves so nothing is lost at the edges
    band.type = i === 0 ? 'lowpass' : i === FREQUENCIES.length - 1 ? 'highpass' : 'bandpass'
    band.frequency.value = i === 0 ? 354 : i === FREQUENCIES.length - 1 ? 5657 : frequency
    band.Q.value = i === 0 || i === FREQUENCIES.length - 1 ? 0.7 : 1.41   // about one octave wide
    const gain = context.createGain()
    gain.gain.value = levels[i] * (i === 0 || i === FREQUENCIES.length - 1 ? 1 : 1.25)
    input.connect(band).connect(gain).connect(output)
  })
  return input
}

function envelope(context, at, length, peak = 1, attack = 0.03, release = 0.08) {
  const g = context.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(peak, at + attack)
  g.gain.setValueAtTime(peak, Math.max(at + attack, at + length - release))
  g.gain.linearRampToValueAtTime(0, at + length)
  return g
}

function tone(context, dest, { frequency, at, length, type = 'sine', peak = 1, warble = false }) {
  const osc = context.createOscillator()
  osc.type = type
  osc.frequency.value = frequency
  if (warble) {
    const wobble = context.createOscillator()
    const depth = context.createGain()
    wobble.frequency.value = 8
    depth.gain.value = frequency * 0.05   // ±5 % at about 8 Hz
    wobble.connect(depth).connect(osc.frequency)
    wobble.start(at)
    wobble.stop(at + length)
  }
  const env = envelope(context, at, length, peak)
  osc.connect(env).connect(dest)
  osc.start(at)
  osc.stop(at + length + 0.02)
}

// Vowel = buzzy source (sawtooth at the voice pitch) through formant filters
const VOWELS = [
  { name: 'a', formants: [800, 1200, 2500] },
  { name: 'i', formants: [280, 2250, 2900] },
  { name: 'u', formants: [320, 870, 2250] },
]
function vowel(context, dest, at, length, formants, pitch = 140) {
  const src = context.createOscillator()
  src.type = 'sawtooth'
  src.frequency.setValueAtTime(pitch * 1.06, at)
  src.frequency.linearRampToValueAtTime(pitch, at + length)
  const env = envelope(context, at, length, 0.9, 0.05, 0.12)
  formants.forEach((f, i) => {
    const bp = context.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = f
    bp.Q.value = 8
    const g = context.createGain()
    g.gain.value = [1.6, 1.0, 0.6][i]
    src.connect(bp).connect(g).connect(env)
  })
  env.connect(dest)
  src.start(at)
  src.stop(at + length + 0.02)
}
// Fricative = noise through a high band ("s" ~ 6 kHz, "sh" ~ 3 kHz)
function fricative(context, dest, at, length, centre) {
  const src = context.createBufferSource()
  src.buffer = noiseBuffer(context, length + 0.05)
  const bp = context.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = centre
  bp.Q.value = 2
  const env = envelope(context, at, length, 0.7, 0.04, 0.1)
  src.connect(bp).connect(env).connect(dest)
  src.start(at)
  src.stop(at + length + 0.05)
}

/**
 * Plays one sound. thresholds: list of 6 dB HL values, or null for normal hearing.
 * ear: 'Right' | 'Left' | 'Both' (stereo panning).
 * Returns { stop, analyser }.
 */
export function play({ sound, thresholds, ear, onEnd, onStep }) {
  const AudioContext = window.AudioContext || window.webkitAudioContext
  if (!AudioContext) throw new Error('This browser cannot play audio (Web Audio API missing)')
  const context = new AudioContext()
  const master = context.createGain()
  master.gain.value = MASTER_GAIN
  const analyser = context.createAnalyser()
  analyser.fftSize = 2048
  analyser.smoothingTimeConstant = 0.75
  const panner = context.createStereoPanner ? context.createStereoPanner() : null
  if (panner) panner.pan.value = ear === 'Right' ? 1 : ear === 'Left' ? -1 : 0
  master.connect(analyser)
  if (panner) analyser.connect(panner).connect(context.destination)
  else analyser.connect(context.destination)

  const levels = FREQUENCIES.map((_, i) => (thresholds ? gainFor(thresholds[i]) : 1))
  // Everything passes the hearing filter when thresholds are given
  const dest = thresholds ? hearingFilter(context, levels, master) : master
  const start = context.currentTime + 0.06
  const timers = []
  const step = (index, at) => { if (onStep) timers.push(setTimeout(() => onStep(index), Math.max(0, (at - context.currentTime) * 1000))) }
  let duration = 4
  const id = typeof sound === 'string' ? sound : sound.id

  if (id === 'sweep' || id === 'warble') {
    duration = FREQUENCIES.length * TONE_SECONDS
    FREQUENCIES.forEach((frequency, i) => {
      const at = start + i * TONE_SECONDS
      // Pure tones skip the filter bank: each tone gets its own threshold exactly
      tone(context, master, { frequency, at, length: TONE_SECONDS - 0.04, warble: id === 'warble', peak: levels[i] })
      step(i, at)
    })
  } else if (id === 'speech') {
    let t = start
    VOWELS.forEach((v) => { vowel(context, dest, t, 0.55, v.formants); step(1, t); t += 0.65 })
    fricative(context, dest, t, 0.45, 6000); step(5, t); t += 0.55
    fricative(context, dest, t, 0.45, 3000); step(3, t); t += 0.55
    duration = t - start
  } else if (id === 'birds') {
    duration = 3.2
    for (let k = 0; k < 9; k++) {
      const at = start + k * 0.34 + (k % 3) * 0.05
      const osc = context.createOscillator()
      const base = 3200 + (k % 4) * 700
      osc.frequency.setValueAtTime(base, at)
      osc.frequency.exponentialRampToValueAtTime(base * 1.5, at + 0.08)
      osc.frequency.exponentialRampToValueAtTime(base * 0.9, at + 0.16)
      const env = envelope(context, at, 0.18, 0.8, 0.01, 0.05)
      osc.connect(env).connect(dest)
      osc.start(at)
      osc.stop(at + 0.2)
      step(base > 5000 ? 5 : 4, at)
    }
  } else if (id === 'doorbell') {
    duration = 3
    ;[[659, 0], [523, 0.75]].forEach(([f, offset]) => {
      const at = start + offset
      // A bell = fundamental + inharmonic partials with a long decay
      ;[[1, 1], [2.76, 0.4], [5.4, 0.2]].forEach(([mult, peak]) => {
        const osc = context.createOscillator()
        osc.frequency.value = f * mult
        const g = context.createGain()
        g.gain.setValueAtTime(0, at)
        g.gain.linearRampToValueAtTime(peak, at + 0.01)
        g.gain.exponentialRampToValueAtTime(0.001, at + 1.8)
        osc.connect(g).connect(dest)
        osc.start(at)
        osc.stop(at + 1.9)
      })
      step(f > 600 ? 2 : 1, at)
    })
  } else {
    duration = 4
    const src = context.createBufferSource()
    src.buffer = noiseBuffer(context, duration)
    // Pink-ish tilt like the long-term speech spectrum
    const tilt = context.createBiquadFilter()
    tilt.type = 'lowshelf'
    tilt.frequency.value = 500
    tilt.gain.value = 6
    const env = envelope(context, start, duration, 0.7, 0.2, 0.3)
    src.connect(tilt).connect(env).connect(dest)
    src.start(start)
    src.stop(start + duration)
    FREQUENCIES.forEach((_, i) => step(i, start + (i * duration) / FREQUENCIES.length))
  }

  let closed = false
  const close = () => { if (!closed) { closed = true; timers.forEach(clearTimeout); context.close().catch(() => {}) } }
  const timer = setTimeout(() => { close(); onEnd && onEnd() }, (duration + 0.3) * 1000)
  return {
    analyser,
    sampleRate: context.sampleRate,
    stop: () => { clearTimeout(timer); close() },
  }
}
