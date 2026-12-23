// =========================================================
// SectionNav.jsx
// The sticky list of sections on the left of a long form (medical sheet,
// conversation & structured note). Items that share a group are shown
// under one heading, e.g. "Examination" -> Ear, Nose, Oropharynx...
//
//   <SectionNav title="Sheet sections" items={[{ id: 'sheet-ear', label: 'Ear', group: 'Examination' }]} />
// Each item's id is the id of the element to scroll to.
// =========================================================
import { useEffect, useState } from 'react'

export default function SectionNav({ title, items }) {
  const [active, setActive] = useState(items[0] && items[0].id)

  // Highlight the section that is in view
  useEffect(() => {
    const elements = items.map((i) => document.getElementById(i.id)).filter(Boolean)
    if (!elements.length || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (visible[0]) setActive(visible[0].target.id)
    }, { rootMargin: '-80px 0px -60% 0px' })
    elements.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [items.map((i) => i.id).join('|')]) // eslint-disable-line react-hooks/exhaustive-deps

  function go(id) {
    const el = document.getElementById(id)
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); setActive(id) }
  }

  const blocks = []
  for (const item of items) {
    const last = blocks[blocks.length - 1]
    if (item.group && last && last.group === item.group) last.items.push(item)
    else blocks.push({ group: item.group || null, items: [item] })
  }

  return (
    <nav className="sheet-nav section-nav" aria-label={title}>
      <span className="small" style={{ padding: '0 10px 6px' }}>{title}</span>
      {blocks.map((block, k) => block.group ? (
        <div key={block.group + k} className="nav-group">
          <div className="nav-group-title">{block.group}</div>
          {block.items.map((item) => (
            <button key={item.id} className={'nav-sub' + (active === item.id ? ' on' : '')} onClick={() => go(item.id)}>{item.label}</button>
          ))}
        </div>
      ) : block.items.map((item) => (
        <button key={item.id} className={active === item.id ? 'on' : ''} onClick={() => go(item.id)}>{item.label}</button>
      )))}
    </nav>
  )
}
