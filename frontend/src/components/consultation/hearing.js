// Hearing helpers shared by the clinical pages.
// Pure-tone average (PTA) = mean threshold at 500, 1000, 2000 and 4000 Hz.
// Grades follow the WHO World report on hearing (2021).

export const FREQUENCY_LABELS = ['250', '500', '1k', '2k', '4k', '8k']

export function pureToneAverage(thresholds = []) {
  const used = thresholds.slice(1, 5).filter((v) => Number.isFinite(v))
  if (used.length < 4) return null
  return Math.round(used.reduce((a, b) => a + b, 0) / used.length)
}

export function whoGrade(db) {
  if (db === null || db === undefined) return 'Not tested'
  if (db < 20) return 'Normal'
  if (db < 35) return 'Mild'
  if (db < 50) return 'Moderate'
  if (db < 65) return 'Moderately severe'
  if (db < 80) return 'Severe'
  if (db < 95) return 'Profound'
  return 'Complete'
}
