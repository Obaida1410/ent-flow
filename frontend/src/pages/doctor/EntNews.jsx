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
import { useEffect, useState } from 'react'
import { CalendarDays, MapPin, ExternalLink, Newspaper, BookOpen, FlaskConical, Globe2, Radio, SlidersHorizontal, RefreshCw, Check } from 'lucide-react'
import { api } from '../../services/api.js'
import { useToast } from '../../components/feedback.jsx'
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
  const toast = useToast()
  const [view, setView] = useState('Live research')
  const [when, setWhen] = useState('Upcoming')
  const [topics, setTopics] = useState([])        // all topics [{key, label}]
  const [chosen, setChosen] = useState(null)      // this doctor's topics
  const [picking, setPicking] = useState(false)
  const [live, setLive] = useState(null)
  const [liveError, setLiveError] = useState('')
  const today = todayIso()

  useEffect(() => { api.get('/news/topics').then((r) => { setTopics(r.topics); setChosen(r.chosen) }).catch(() => setChosen([])) }, [])
  function loadLive() {
    setLive(null); setLiveError('')
    api.get('/news/live').then(setLive).catch((err) => setLiveError(err.message || 'Live news is not available'))
  }
  useEffect(() => { if (chosen) loadLive() }, [chosen]) // eslint-disable-line react-hooks/exhaustive-deps

  async function saveTopics(list) {
    try { const r = await api.put('/news/topics', { topics: list }); setChosen(r.topics); setPicking(false); toast.success('Topics saved') } catch (err) { toast.error(err) }
  }

  const mine = chosen && chosen.length ? chosen : null
  const conferences = CONFERENCES
    .filter((c) => (when === 'Upcoming' ? c.end >= today : when === 'Past' ? c.end < today : true))
    .filter((c) => !mine || !c.topics || c.topics.some((t) => mine.includes(t)))
    .sort((a, b) => (when === 'Past' ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)))
  const news = [...NEWS].sort((a, b) => b.date.localeCompare(a.date))
  const labelOf = (k) => (topics.find((t) => t.key === k) || {}).label || k

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row between center wrap">
        <div>
          <h1 className="row center" style={{ gap: 10 }}><Newspaper size={24} color="var(--blue)" /> ENT news &amp; conferences</h1>
          <p className="muted">Live research from PubMed, conferences and guideline news, filtered by your topics.</p>
        </div>
        <Segmented options={['Live research', 'Conferences', 'Guidelines & news']} value={view} onChange={setView} />
      </div>

      <Card className="topic-bar">
        <div className="row between center wrap" style={{ gap: 10 }}>
          <div className="row center wrap" style={{ gap: 6 }}>
            <SlidersHorizontal size={15} color="var(--blue)" /><b style={{ fontSize: 13 }}>My topics:</b>
            {chosen === null ? <span className="small">…</span> : chosen.length ? chosen.map((k) => <span key={k} className="topic-chip on">{labelOf(k)}</span>) : <span className="small">All topics</span>}
          </div>
          <button className="btn small outline" onClick={() => setPicking(!picking)}>{picking ? 'Close' : 'Choose topics'}</button>
        </div>
        {picking && <TopicPicker topics={topics} chosen={chosen || []} onSave={saveTopics} />}
      </Card>

      {view === 'Live research' && (
        <>
          <div className="live-source">
            <Radio size={14} /> <b>Live API:</b> {live ? live.source.name : 'PubMed (NCBI E-utilities)'}
            <span className="small">· new ENT papers from the last 60 days in 12 ENT journals · cached 1 hour{live && live.fetchedAt ? ` · fetched ${new Date(live.fetchedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</span>
            <a className="small" href="https://www.ncbi.nlm.nih.gov/books/NBK25501/" target="_blank" rel="noreferrer noopener">API docs</a>
            <button className="icon-plain" title="Refresh" onClick={loadLive}><RefreshCw size={13} /></button>
          </div>
          {liveError && <div className="state empty">Live news is not available right now ({liveError}). The conference and guideline lists still work.</div>}
          {!live && !liveError && <div className="state empty">Loading the latest papers…</div>}
          {live && live.failedTopics.length > 0 && <p className="small">PubMed did not answer for: {live.failedTopics.map(labelOf).join(', ')}.</p>}
          {live && <div className="news-grid">{live.items.map((a) => <Paper key={a.pmid} a={a} label={labelOf(a.topic)} />)}</div>}
          {live && !live.items.length && !liveError && <div className="state empty">No new papers for these topics in the last 60 days.</div>}
        </>
      )}

      {view === 'Conferences' && (
        <>
          <div className="filter-pills"><Segmented options={['Upcoming', 'Past', 'All']} value={when} onChange={setWhen} /></div>
          <div className="news-grid">{conferences.map((c) => <Conference key={c.title} c={c} />)}</div>
          {conferences.length === 0 && <div className="state empty">No conferences in this list for your topics.</div>}
          <p className="small">Conferences: there is no public API for ENT congress dates, so this list is curated from the organisers' official pages (reviewed {fmt(REVIEWED_ON, { day: 'numeric', month: 'long', year: 'numeric' })}). "Upcoming" / "Past" is worked out from today's date.</p>
        </>
      )}
      {view === 'Guidelines & news' && (
        <>
          <div className="news-grid">{news.map((n) => <NewsItem key={n.title} n={n} />)}</div>
          <p className="small">Sources: AAO-HNS, WHO and NIH official pages (no commercial sites). Reviewed {fmt(REVIEWED_ON, { day: 'numeric', month: 'long', year: 'numeric' })}.</p>
        </>
      )}

      <p className="small">Dates and details come from the linked official pages; confirm on the organiser's site before travelling or registering.</p>
    </div>
  )
}

function TopicPicker({ topics, chosen, onSave }) {
  const [list, setList] = useState(chosen)
  const toggle = (k) => setList((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]))
  return (
    <div className="mt">
      <div className="row wrap" style={{ gap: 6 }}>
        {topics.map((t) => (
          <button key={t.key} className={'topic-chip' + (list.includes(t.key) ? ' on' : '')} onClick={() => toggle(t.key)}>
            {list.includes(t.key) && <Check size={12} />} {t.label}
          </button>
        ))}
      </div>
      <div className="row mt" style={{ gap: 8 }}>
        <button className="btn small" onClick={() => onSave(list)}>Save my topics</button>
        <span className="small">Saved to your account. No topic chosen = all topics.</span>
      </div>
    </div>
  )
}

function Paper({ a, label }) {
  return (
    <Card>
      <div className="news-card">
        <div className="row between center">
          <Tag color="soft-blue"><FlaskConical size={11} /> {label}</Tag>
          <span className="small">{a.date ? fmt(a.date, { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</span>
        </div>
        <b style={{ fontSize: 13.5, lineHeight: 1.4 }}>{a.title}</b>
        <div className="small">{a.authors}</div>
        <div className="small"><i>{a.journal}</i></div>
        <a className="news-source" href={a.url} target="_blank" rel="noreferrer noopener"><ExternalLink size={12} /> PubMed {a.pmid}</a>
      </div>
    </Card>
  )
}
