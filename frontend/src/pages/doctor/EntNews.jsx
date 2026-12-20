// =========================================================
// EntNews.jsx  (doctor)
// "What is happening in ENT": conferences and the latest guideline and
// research news. Lecture 4 (EMR functional component 4, "Access to
// knowledge resources"): clinicians should reach knowledge sources
// from inside the record system.
//
// Every item cites its source. Sources are official society,
// WHO, NIH or journal-society pages only (.org / .gov / .int / .md),
// no commercial .com sites. The review date is stored in the JSON file; dates are
// compared with today's date so items move from "Upcoming" to "Past".
// =========================================================
import { useState } from 'react'
import { CalendarDays, MapPin, ExternalLink, Newspaper, BookOpen, FlaskConical, Globe2 } from 'lucide-react'
import { Card, Tag, Segmented } from '../../components/ui.jsx'
import entNews from '../../content/ent-news.json'

// The conferences and news live in src/content/ent-news.json, so they can be
// updated without changing this code (#24). Each item keeps its source link.
//   conferences: start / end are ISO dates; kind: congress | awareness | meeting
//   news: type is guideline | public-health | research
export const REVIEWED_ON = entNews.reviewedOn
export const CONFERENCES = entNews.conferences
export const NEWS = entNews.news

const TYPE_INFO = {
  guideline: { label: 'Guideline', icon: BookOpen, color: 'soft-blue' },
  'public-health': { label: 'Public health', icon: Globe2, color: 'soft-green' },
  research: { label: 'Research', icon: FlaskConical, color: 'soft-amber' },
}

const fmt = (iso, opts) => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', opts)
const todayIso = () => new Date().toISOString().slice(0, 10)

function Conference({ c }) {
  const past = c.end < todayIso()
  return (
    <Card>
      <div className="news-card">
        <div className="row" style={{ gap: 12 }}>
          <div className={'date-badge' + (past ? ' past' : '')}>{fmt(c.start, { day: 'numeric' })}<span>{fmt(c.start, { month: 'short' })}</span></div>
          <div className="grow">
            <b>{c.title}</b>
            <div className="small row center" style={{ gap: 5, marginTop: 3 }}><CalendarDays size={12} /> {fmt(c.start, { day: 'numeric', month: 'short', year: 'numeric' })}{c.end !== c.start ? ` – ${fmt(c.end, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}</div>
            <div className="small row center" style={{ gap: 5 }}><MapPin size={12} /> {c.place}</div>
          </div>
          <Tag color={past ? '' : 'soft-green'}>{past ? 'Past' : 'Upcoming'}</Tag>
        </div>
        <p style={{ fontSize: 12.5, lineHeight: 1.5 }}>{c.text}</p>
        <a className="news-source" href={c.source} target="_blank" rel="noreferrer noopener"><ExternalLink size={12} /> {c.sourceName}</a>
      </div>
    </Card>
  )
}

function NewsItem({ n }) {
  const info = TYPE_INFO[n.type]
  const Icon = info.icon
  return (
    <Card>
      <div className="news-card">
        <div className="row between center">
          <Tag color={info.color}><Icon size={11} /> {info.label}</Tag>
          <span className="small">{n.dateLabel || fmt(n.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
        <b>{n.title}</b>
        <p style={{ fontSize: 12.5, lineHeight: 1.5 }}>{n.text}</p>
        {n.inSystem && <div className="card inner small" style={{ padding: '8px 10px' }}><b style={{ color: 'var(--ink)' }}>In ENT Flow:</b> {n.inSystem}</div>}
        <a className="news-source" href={n.source} target="_blank" rel="noreferrer noopener"><ExternalLink size={12} /> {n.sourceName}</a>
      </div>
    </Card>
  )
}

export default function EntNews() {
  const [view, setView] = useState('Conferences')
  const [when, setWhen] = useState('Upcoming')
  const today = todayIso()
  const conferences = CONFERENCES
    .filter((c) => (when === 'Upcoming' ? c.end >= today : when === 'Past' ? c.end < today : true))
    .sort((a, b) => (when === 'Past' ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)))
  const news = [...NEWS].sort((a, b) => b.date.localeCompare(a.date))

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row between center wrap">
        <div>
          <h1 className="row center" style={{ gap: 10 }}><Newspaper size={24} color="var(--blue)" /> ENT news &amp; conferences</h1>
          <p className="muted">What is happening in otolaryngology. Sources: AAO-HNS, WHO, NIH and the congress organisers (no commercial sites). Reviewed {fmt(REVIEWED_ON, { day: 'numeric', month: 'long', year: 'numeric' })}.</p>
        </div>
        <Segmented options={['Conferences', 'Latest news']} value={view} onChange={setView} />
      </div>

      {view === 'Conferences' && (
        <>
          <div className="filter-pills"><Segmented options={['Upcoming', 'Past', 'All']} value={when} onChange={setWhen} /></div>
          <div className="news-grid">{conferences.map((c) => <Conference key={c.title} c={c} />)}</div>
          {conferences.length === 0 && <div className="state empty">No conferences in this list.</div>}
        </>
      )}
      {view === 'Latest news' && <div className="news-grid">{news.map((n) => <NewsItem key={n.title} n={n} />)}</div>}

      <p className="small">Dates and details come from the linked official pages; confirm on the organiser's site before travelling or registering.</p>
    </div>
  )
}
