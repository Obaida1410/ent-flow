// =========================================================
// DrugImage.jsx  (v2.7)
// The picture next to a medicine name:
//   - the pharmacy's own photo of the box, when it uploaded one;
//   - otherwise a drawing of the dosage form (tablet, capsule, syrup,
//     nasal spray, drops...), tinted by drug class.
//   <DrugImage info={item.info} size={56} />
//   <DrugLine item={item} />   picture + name + strength/form + dose line
// =========================================================
const TINT = {
  penicillin: '#2563eb', cephalosporin: '#0891b2', macrolide: '#7c3aed', fluoroquinolone: '#be185d', lincosamide: '#9333ea',
  nsaid: '#ea580c', analgesic: '#f59e0b', opioid: '#b91c1c', antihistamine: '#16a34a', 'nasal steroid': '#0d9488',
  'systemic steroid': '#ca8a04', vestibular: '#4f46e5', 'leukotriene antagonist': '#059669',
}
const tint = (info) => (info && TINT[info.class]) || '#3b82f6'

function FormArt({ form, color }) {
  const light = color + '22'
  switch (form) {
    case 'capsule':
      return (<g transform="rotate(-35 32 32)"><rect x="12" y="24" width="40" height="16" rx="8" fill="#fff" stroke={color} strokeWidth="2" /><path d="M32 24h12a8 8 0 0 1 0 16H32z" fill={color} /></g>)
    case 'tablet': case 'chewable':
      return (<g><ellipse cx="32" cy="36" rx="18" ry="7" fill={light} /><circle cx="32" cy="31" r="16" fill="#fff" stroke={color} strokeWidth="2" /><line x1="20" y1="31" x2="44" y2="31" stroke={color} strokeWidth="2" strokeLinecap="round" />{form === 'chewable' && <circle cx="32" cy="31" r="10" fill="none" stroke={color} strokeDasharray="2 3" />}</g>)
    case 'suspension':
      return (<g><rect x="25" y="8" width="14" height="8" rx="2" fill={color} /><path d="M22 18h20v34a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4z" fill="#fff" stroke={color} strokeWidth="2" /><path d="M23 34h18v18a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3z" fill={light} /><rect x="26" y="38" width="12" height="9" rx="1.5" fill={color} opacity=".85" /></g>)
    case 'spray':
      return (<g><path d="M29 6h6l2 12H27z" fill={color} /><rect x="24" y="18" width="16" height="6" rx="2" fill={color} opacity=".7" /><rect x="21" y="24" width="22" height="32" rx="6" fill="#fff" stroke={color} strokeWidth="2" /><rect x="25" y="34" width="14" height="12" rx="2" fill={light} /><circle cx="22" cy="8" r="1.5" fill={color} /><circle cx="18" cy="12" r="1.5" fill={color} /><circle cx="24" cy="4" r="1.2" fill={color} /></g>)
    case 'drops':
      return (<g><path d="M30 6h4l3 10H27z" fill={color} /><rect x="24" y="16" width="16" height="7" rx="2" fill={color} opacity=".7" /><rect x="22" y="23" width="20" height="30" rx="5" fill="#fff" stroke={color} strokeWidth="2" /><path d="M32 33c3 4 4 6 4 8a4 4 0 0 1-8 0c0-2 1-4 4-8z" fill={color} /></g>)
    case 'cream':
      return (<g><path d="M10 26h34l8 6-8 6H10z" fill="#fff" stroke={color} strokeWidth="2" /><rect x="44" y="28" width="10" height="8" rx="1" fill={color} /><rect x="16" y="29" width="18" height="6" rx="1" fill={light} /></g>)
    case 'mouthwash':
      return (<g><rect x="24" y="8" width="16" height="7" rx="2" fill={color} /><path d="M20 18h24l-2 34a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4z" fill="#fff" stroke={color} strokeWidth="2" /><path d="M22 36h20l-1 16a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3z" fill={light} /></g>)
    case 'lozenge':
      return (<g><rect x="16" y="16" width="32" height="32" rx="10" fill="#fff" stroke={color} strokeWidth="2" transform="rotate(45 32 32)" /><circle cx="32" cy="32" r="6" fill={light} /></g>)
    case 'inhaler':
      return (<g><rect x="24" y="8" width="16" height="30" rx="4" fill="#fff" stroke={color} strokeWidth="2" /><path d="M20 38h24v8a4 4 0 0 1-4 4H30v6h-8V42a4 4 0 0 1-2-4z" fill={color} /></g>)
    case 'injection':
      return (<g transform="rotate(-40 32 32)"><rect x="14" y="27" width="28" height="10" rx="2" fill="#fff" stroke={color} strokeWidth="2" /><rect x="16" y="29" width="14" height="6" fill={light} /><rect x="42" y="30" width="6" height="4" fill={color} /><line x1="48" y1="32" x2="58" y2="32" stroke={color} strokeWidth="1.5" /><rect x="8" y="25" width="6" height="14" rx="1" fill={color} /></g>)
    case 'sachet':
      return (<g><path d="M16 12h32v40H16z" fill="#fff" stroke={color} strokeWidth="2" /><path d="M16 12l4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4" fill="none" stroke={color} /><rect x="22" y="28" width="20" height="12" rx="2" fill={light} /></g>)
    default:
      return (<g><rect x="16" y="14" width="32" height="38" rx="6" fill="#fff" stroke={color} strokeWidth="2" /><rect x="29" y="22" width="6" height="18" rx="1" fill={color} /><rect x="23" y="28" width="18" height="6" rx="1" fill={color} /></g>)
  }
}

export default function DrugImage({ info, size = 52 }) {
  const color = tint(info)
  if (info && info.photoUrl) {
    return <img className="drug-img photo" src={info.photoUrl} width={size} height={size} alt={info.name} loading="lazy" />
  }
  return (
    <svg className="drug-img" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={(info && info.formLabel) || 'Medicine'} style={{ background: color + '12', borderColor: color + '33' }}>
      <FormArt form={(info && info.form) || 'other'} color={color} />
    </svg>
  )
}

export function doseLine(item) {
  return [item.dose, item.route, item.frequency, item.duration && `for ${item.duration}`].filter(Boolean).join(' · ')
}

export function DrugLine({ item, size = 52, children }) {
  const info = item.info || {}
  return (
    <div className="drug-line">
      <DrugImage info={info} size={size} />
      <div className="grow" style={{ minWidth: 0 }}>
        <b className="drug-name">{item.drug}</b>
        <div className="drug-meta">
          {info.strength && <span className="drug-chip">{info.strength}</span>}
          {info.formLabel && <span className="drug-chip">{info.formLabel}</span>}
          {info.generic && <span className="small">{info.generic}</span>}
        </div>
        {doseLine(item) && <div className="drug-dose">{doseLine(item)}</div>}
        {item.instructions && <div className="small">{item.instructions}</div>}
      </div>
      {children}
    </div>
  )
}
