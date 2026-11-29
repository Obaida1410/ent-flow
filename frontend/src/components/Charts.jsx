// =========================================================
// Charts.jsx
// Very small charts drawn by hand, so there is no chart library
// to learn. Each one only needs a list of numbers.
// =========================================================

// Bar chart made from plain <div>s.
// Each bar's height is a percentage of the largest value.
export function BarChart({ values, labels, height = 140, highlightLast = false }) {
  const largest = Math.max(...values)

  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height }}>
      {values.map((value, index) => {
        const isLast = index === values.length - 1
        // When highlightLast is on, earlier bars are drawn lighter
        const color = highlightLast && !isLast ? '#d7e6ff' : '#2f74d6'
        return (
          <div key={index} style={{ flex: 1, textAlign: 'center' }}>
            <div
              style={{
                height: (value / largest) * (height - 20),
                background: color,
                borderRadius: 6,
              }}
            />
            <div className="small" style={{ marginTop: 4 }}>{labels[index]}</div>
          </div>
        )
      })}
    </div>
  )
}

// Ring chart using a CSS "conic-gradient": the circle is painted
// in slices whose sizes match the parts.
// parts example: [{ value: 2, color: 'red' }, { value: 5, color: 'orange' }]
// "hole" is the color of the middle, so the ring also works on colored cards
export function DonutChart({ parts, size = 110, centerText, hole = '#fff' }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)

  // Build the slice list, for example "red 0% 5%, orange 5% 18%, ..."
  let start = 0
  const slices = parts.map((part) => {
    const end = start + (part.value / total) * 100
    const slice = `${part.color} ${start}% ${end}%`
    start = end
    return slice
  })

  return (
    <div
      style={{
        width: size, height: size, borderRadius: '50%',
        background: `conic-gradient(${slices.join(', ')})`,
        display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none',
      }}
    >
      {/* A white circle on top turns the pie into a ring */}
      <div
        style={{
          width: size - 32, height: size - 32, borderRadius: '50%', background: hole,
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 20,
        }}
      >
        {centerText}
      </div>
    </div>
  )
}

// Audiogram: hearing level per frequency for both ears (ASHA symbols:
// right ear = red circles "O", left ear = blue crosses "X").
// The y axis runs -10 to 120 dB HL, worse hearing lower on the chart.
// Shaded bands = WHO World report on hearing (2021) grades, the same
// grades used everywhere else in ENT Flow (hearing.js -> whoGrade).
// Optional:
//   activeIndex  highlights the frequency being played by the simulator
//   compact      smaller labels for small cards
export const WHO_BANDS = [
  { from: -10, to: 20, label: 'Normal', fill: '#f0fdf4' },
  { from: 20, to: 35, label: 'Mild', fill: '#fefce8' },
  { from: 35, to: 50, label: 'Moderate', fill: '#fff7ed' },
  { from: 50, to: 65, label: 'Mod. severe', fill: '#ffedd5' },
  { from: 65, to: 80, label: 'Severe', fill: '#fee2e2' },
  { from: 80, to: 95, label: 'Profound', fill: '#fecaca' },
  { from: 95, to: 120, label: 'Complete', fill: '#fca5a5' },
]

export function Audiogram({ data, width = 620, height = 320, activeIndex = null, compact = false }) {
  const left = compact ? 30 : 44
  const right = compact ? 8 : 78       // room for the WHO band labels
  const top = 22
  const bottom = 26
  const chartWidth = width - left - right
  const chartHeight = height - top - bottom
  const MIN = -10
  const MAX = 120
  const n = data.frequencies.length

  // Octave-spaced frequencies are evenly spaced on a log axis; leave half a step at each side
  const x = (index) => left + ((index + 0.5) * chartWidth) / n
  const y = (db) => top + ((Math.min(MAX, Math.max(MIN, db)) - MIN) / (MAX - MIN)) * chartHeight
  const valid = (v) => Number.isFinite(v)
  const toPoints = (values) => values.map((db, i) => (valid(db) ? `${x(i)},${y(db)}` : null)).filter(Boolean).join(' ')
  const fs = compact ? 8.5 : 10

  return (
    <svg className="audiogram-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Audiogram: right ear red circles, left ear blue crosses">
      {/* WHO 2021 grade bands */}
      {WHO_BANDS.map((b) => (
        <g key={b.label}>
          <rect x={left} y={y(b.from)} width={chartWidth} height={y(b.to) - y(b.from)} fill={b.fill} />
          {!compact && <text className="band-label" x={left + chartWidth + 6} y={(y(b.from) + y(b.to)) / 2 + 3}>{b.label}</text>}
        </g>
      ))}

      {/* Grid: every 10 dB, labels every 20 dB */}
      {Array.from({ length: (MAX - MIN) / 10 + 1 }, (_, k) => MIN + k * 10).map((db) => (
        <g key={db}>
          <line x1={left} x2={left + chartWidth} y1={y(db)} y2={y(db)} stroke={db === 0 ? '#94a3b8' : '#e2e8f0'} strokeWidth={db === 0 ? 1 : 0.8} />
          {(db % 20 === 0 || db === MIN) && <text x={left - 6} y={y(db) + 3.5} fontSize={fs} textAnchor="end" fill="#64748b">{db}</text>}
        </g>
      ))}
      {data.frequencies.map((f, i) => (
        <g key={f}>
          <line x1={x(i)} x2={x(i)} y1={top} y2={top + chartHeight} stroke="#e2e8f0" strokeWidth="0.8" />
          <text x={x(i)} y={top - 8} fontSize={fs} textAnchor="middle" fill="#64748b" fontWeight={i === activeIndex ? 700 : 400}>{f}</text>
        </g>
      ))}
      {!compact && <text x={left - 34} y={top + chartHeight / 2} fontSize="9.5" fill="#94a3b8" transform={`rotate(-90 ${left - 34} ${top + chartHeight / 2})`} textAnchor="middle">Hearing level (dB HL)</text>}
      {!compact && <text x={left + chartWidth / 2} y={height - 6} fontSize="9.5" fill="#94a3b8" textAnchor="middle">Frequency (Hz)</text>}

      {/* Simulator playhead */}
      {activeIndex !== null && (
        <rect className="playhead" x={x(activeIndex) - chartWidth / n / 2} y={top} width={chartWidth / n} height={chartHeight} fill="#2563eb" opacity="0.1" rx="6" />
      )}

      {/* Right ear: red line with circles */}
      <polyline points={toPoints(data.right)} fill="none" stroke="#dc2626" strokeWidth="2" strokeLinejoin="round" />
      {data.right.map((db, i) => valid(db) && (
        <circle key={i} cx={x(i)} cy={y(db)} r={i === activeIndex ? 7 : 5} fill="#fff" stroke="#dc2626" strokeWidth="2" />
      ))}

      {/* Left ear: blue dashed line with crosses */}
      <polyline points={toPoints(data.left)} fill="none" stroke="#2563eb" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" />
      {data.left.map((db, i) => valid(db) && (
        <path key={i} d={`M${x(i) - 5} ${y(db) - 5} l10 10 M${x(i) + 5} ${y(db) - 5} l-10 10`} stroke="#2563eb" strokeWidth={i === activeIndex ? 3 : 2} />
      ))}
    </svg>
  )
}
