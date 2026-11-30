// =========================================================
// KidsArt.jsx
// Original cartoon characters for Kids mode, drawn as inline SVG so
// they stay sharp and need no image files:
//   <EarBuddy />    "Echo" the ear
//   <NoseBuddy />   "Sniff" the nose
//   <ThroatBuddy /> "Gulp" the throat (a smiling mouth)
//   <Star />, <Cloud />, <Face level={0..5} />  (pain face scale)
// =========================================================

const Eyes = ({ cx = 50, y = 46, gap = 12, look = 0 }) => (
  <g>
    <ellipse cx={cx - gap} cy={y} rx="6.5" ry="8" fill="#fff" />
    <ellipse cx={cx + gap} cy={y} rx="6.5" ry="8" fill="#fff" />
    <circle cx={cx - gap + look} cy={y + 1.5} r="3.8" fill="#2b2250" />
    <circle cx={cx + gap + look} cy={y + 1.5} r="3.8" fill="#2b2250" />
    <circle cx={cx - gap + look + 1.4} cy={y} r="1.3" fill="#fff" />
    <circle cx={cx + gap + look + 1.4} cy={y} r="1.3" fill="#fff" />
  </g>
)
const Cheeks = ({ cx = 50, y = 58, gap = 20 }) => (
  <g fill="#ff8fb1" opacity="0.55">
    <ellipse cx={cx - gap} cy={y} rx="5.5" ry="3.5" />
    <ellipse cx={cx + gap} cy={y} rx="5.5" ry="3.5" />
  </g>
)

export function EarBuddy({ className = 'mascot', title = 'Echo the ear' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" role="img" aria-label={title}>
      <ellipse cx="50" cy="94" rx="26" ry="4" fill="#6d5dfc" opacity="0.12" />
      {/* A chubby ear: outer rim, inner fold at the top, friendly face on the bowl */}
      <path d="M52 6C76 6 90 24 88 45c-1 15-10 22-15 31-5 11-14 18-26 17-13-1-20-11-19-22-8-6-14-17-14-29C14 22 30 6 52 6z" fill="#ffc29e" stroke="#f08a5d" strokeWidth="3" strokeLinejoin="round" />
      <path d="M40 26c6-10 26-10 32 4 4 10-2 17-8 20" fill="none" stroke="#f08a5d" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M46 31c4-4 13-3 15 3" fill="none" stroke="#f3a07a" strokeWidth="3" strokeLinecap="round" />
      <Eyes cx="48" y="52" gap="11" />
      <path d="M41 65q7 7 14 0" fill="none" stroke="#2b2250" strokeWidth="2.6" strokeLinecap="round" />
      <Cheeks cx="48" y="62" gap="19" />
      <g stroke="#ffc94d" strokeWidth="3" strokeLinecap="round"><path d="M9 40l-6-3" /><path d="M8 52H1" /><path d="M9 64l-6 3" /></g>
    </svg>
  )
}

export function NoseBuddy({ className = 'mascot', title = 'Sniff the nose' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" role="img" aria-label={title}>
      <ellipse cx="50" cy="94" rx="26" ry="4" fill="#6d5dfc" opacity="0.12" />
      <circle cx="50" cy="52" r="38" fill="#7ee0c3" />
      <circle cx="50" cy="52" r="38" fill="none" stroke="#4cc7a3" strokeWidth="3" />
      <Eyes cx="50" y="36" gap="13" look="1" />
      <path d="M50 42c-6 10-10 18-10 23 0 5 4 8 10 8s10-3 10-8c0-5-4-13-10-23z" fill="#ffb68a" stroke="#f08a5d" strokeWidth="2.5" strokeLinejoin="round" />
      <ellipse cx="45.5" cy="67" rx="2.4" ry="1.8" fill="#c76443" />
      <ellipse cx="54.5" cy="67" rx="2.4" ry="1.8" fill="#c76443" />
      <path d="M40 80q10 6 20 0" fill="none" stroke="#2b2250" strokeWidth="2.6" strokeLinecap="round" />
      <Cheeks cx="50" y="62" gap="25" />
      <g fill="#fff" opacity="0.9"><circle cx="82" cy="20" r="4" /><circle cx="90" cy="12" r="2.5" /></g>
    </svg>
  )
}

export function ThroatBuddy({ className = 'mascot', title = 'Gulp the throat' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" role="img" aria-label={title}>
      <ellipse cx="50" cy="94" rx="26" ry="4" fill="#6d5dfc" opacity="0.12" />
      <rect x="12" y="14" width="76" height="76" rx="30" fill="#ffd166" />
      <rect x="12" y="14" width="76" height="76" rx="30" fill="none" stroke="#f4b740" strokeWidth="3" />
      <Eyes cx="50" y="38" gap="14" />
      <path d="M30 56q20 26 40 0z" fill="#c2185b" stroke="#2b2250" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M36 58h28" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="50" cy="69" rx="7" ry="4" fill="#ff8fb1" />
      <Cheeks cx="50" y="52" gap="27" />
    </svg>
  )
}

export function Star({ filled = true, className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2 6.1 20.4l1.3-6.5L2.5 9.3l6.6-.8z" fill={filled ? '#ffc94d' : '#efeaff'} stroke={filled ? '#f4a62a' : '#ddd5ff'} strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  )
}

export function Cloud({ className = 'kids-cloud', style }) {
  return (
    <svg className={className} style={style} width="90" height="44" viewBox="0 0 90 44" aria-hidden="true">
      <path d="M20 40c-9 0-16-6-16-14s7-14 15-14c2-7 9-12 17-12 9 0 16 6 18 14 2-1 4-1 6-1 9 0 16 6 16 14s-7 13-16 13z" fill="#fff" />
    </svg>
  )
}

// Pain face scale: level 0 (no hurt) to 5 (hurts worst). Original drawing.
const FACE_COLORS = ['#7ee0c3', '#a7e08a', '#ffd166', '#ffb36b', '#ff8a7a', '#ff6b8b']
export function Face({ level }) {
  const mouth = [
    'M14 27q10 9 20 0',      // big smile
    'M15 28q9 5 18 0',       // smile
    'M15 29h18',             // flat
    'M15 31q9 -4 18 0',      // slight frown
    'M15 32q9 -7 18 0',      // frown
    'M14 33q10 -10 20 0',    // big frown
  ][level]
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill={FACE_COLORS[level]} stroke="#2b2250" strokeWidth="1.8" />
      <circle cx="17" cy="19" r="2.6" fill="#2b2250" />
      <circle cx="31" cy="19" r="2.6" fill="#2b2250" />
      {level >= 4 && <path d="M12 14l6 2M36 14l-6 2" stroke="#2b2250" strokeWidth="1.8" strokeLinecap="round" />}
      {level === 5 && <path d="M15 24q-1 4 1 6" stroke="#4fc3f7" strokeWidth="2.4" strokeLinecap="round" fill="none" />}
      <path d={mouth} fill="none" stroke="#2b2250" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

// A burst of confetti (shown after a check-in)
export function Confetti() {
  const colors = ['#ffc94d', '#6d5dfc', '#ff8fb1', '#7ee0c3', '#4fc3f7']
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 40 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 10) * 0.06}s`, transform: `rotate(${i * 23}deg)` }} />
      ))}
    </div>
  )
}
