// =========================================================
// EntNews.jsx  (doctor)
// "What is happening in ENT": conferences and the latest guideline and
// research news. Lecture 4 (EMR functional component 4, "Access to
// knowledge resources"): clinicians should reach knowledge sources
// from inside the record system.
//
// Every item cites its source. Sources are official society,
// WHO, NIH or journal-society pages only (.org / .gov / .int / .md),
// no commercial .com sites. Content reviewed on 24 Nov 2026; dates are
// compared with today's date so items move from "Upcoming" to "Past".
// =========================================================
import { useState } from 'react'
import { CalendarDays, MapPin, ExternalLink, Newspaper, BookOpen, FlaskConical, Globe2 } from 'lucide-react'
import { Card, Tag, Segmented } from '../../components/ui.jsx'

export const REVIEWED_ON = '2026-11-24'

// start / end: ISO dates. kind: congress | awareness | meeting
export const CONFERENCES = [
  {
    title: 'COSM 2027: Combined Otolaryngology Spring Meetings', start: '2027-04-07', end: '2027-04-11',
    place: 'Seattle Convention Center, Seattle, USA', kind: 'congress',
    text: 'Joint spring meetings of the US otolaryngology subspecialty societies (otology, rhinology, laryngology, head & neck, paediatric ENT). AOS/ANS sessions run 9–11 April.',
    source: 'https://cosm.md/', sourceName: 'cosm.md (official site)',
  },
  {
    title: 'ERS-ISIAN-IRS 2027 (31st European Rhinologic Society congress)', start: '2027-06-20', end: '2027-06-23',
    place: 'FIBES Conference Centre, Seville, Spain', kind: 'congress',
    text: 'Joint congress of the European Rhinologic Society, ISIAN and the International Rhinologic Society.',
    source: 'https://ceorlhns.org/news/members-news/249-ers-isian-irs-2027-seville-spain-20-23-june-2027', sourceName: 'Confederation of European ORL-HNS (ceorlhns.org)',
  },
  {
    title: 'AAO-HNSF 2027 Annual Meeting & OTO EXPO', start: '2027-09-18', end: '2027-09-21',
    place: 'New Orleans, USA', kind: 'congress',
    text: 'Next annual meeting of the American Academy of Otolaryngology–Head and Neck Surgery Foundation.',
    source: 'https://www.entnet.org/education/annual-meeting-webcasts/', sourceName: 'entnet.org (AAO-HNS)',
  },
  {
    title: 'World Hearing Day 2027', start: '2027-03-03', end: '2027-03-03',
    place: 'Worldwide (WHO campaign)', kind: 'awareness',
    text: 'WHO has announced the 2027 theme "Hearing loss doesn\'t wait". Good moment for clinic hearing-screening events.',
    source: 'https://www.who.int/campaigns/world-hearing-day', sourceName: 'who.int',
  },
  {
    title: 'WHO World Hearing Forum: members and stakeholders meeting', start: '2026-11-17', end: '2026-11-18',
    place: 'WHO (hybrid)', kind: 'meeting',
    text: 'Annual meeting of the WHO World Hearing Forum on ear and hearing care advocacy.',
    source: 'https://www.who.int/news-room/events/detail/2026/11/17/default-calendar/world-hearing-forum-members-and-stakeholders-meeting', sourceName: 'who.int',
  },
  {
    title: 'AAO-HNSF 2026 Annual Meeting & OTO EXPO', start: '2026-10-17', end: '2026-10-20',
    place: 'Los Angeles Convention Center, Los Angeles, USA', kind: 'congress',
    text: 'Largest yearly otolaryngology meeting; recorded sessions are offered as Annual Meeting webcasts.',
    source: 'https://www.entnet.org/events/annual-meeting/', sourceName: 'entnet.org (AAO-HNS)',
  },
  {
    title: 'ERS Rhino Refresher 2026 (virtual course)', start: '2026-10-03', end: '2026-10-03',
    place: 'Online', kind: 'meeting',
    text: 'One-day virtual rhinology update course by the European Rhinologic Society.',
    source: 'https://www.europeanrhinologicsociety.org/event/ers-rhino-refresher-2026/', sourceName: 'europeanrhinologicsociety.org',
  },
  {
    title: 'IFOS 2026: 23rd World Congress of ORL-HNS', start: '2026-09-09', end: '2026-09-13',
    place: 'Istanbul Congress Center, Istanbul, Türkiye', kind: 'congress',
    text: 'The International Federation of ORL Societies world congress, held every four years.',
    source: 'https://www.ifosistanbul2026.org/en/meeting-information', sourceName: 'ifosistanbul2026.org (official site)',
  },
]

// type: guideline | public-health | research
export const NEWS = [
  {
    date: '2026-10-12', type: 'guideline', title: 'AAO-HNSF Clinical Practice Guideline: Tinnitus (Update)',
    text: 'Published as a supplement to Otolaryngology–Head and Neck Surgery. Recommends distinguishing bothersome from non-bothersome tinnitus and recommends against routine use of medicines, dietary supplements or repetitive transcranial magnetic stimulation for tinnitus.',
    inSystem: 'Relevant to the diagnosis "Tinnitus (H93.1)" in the medical sheet.',
    source: 'https://www.entnet.org/quality-practice/quality-products/clinical-practice-guidelines/cpg-tinnitus-update/', sourceName: 'entnet.org',
  },
  {
    date: '2025-01-01', dateLabel: '2025', type: 'guideline', title: 'AAO-HNSF Clinical Practice Guideline: Adult Sinusitis (Update)',
    text: 'Revises the 2015 guideline; covers diagnosis, antibiotic use, watchful waiting and biologics. A separate 2025 guideline covers surgical management of chronic rhinosinusitis.',
    inSystem: 'ENT Flow\'s rhinosinusitis treatment template still cites the 2015 guideline (aao-sinusitis-2015). Review the template against the 2025 update.',
    source: 'https://bulletin.entnet.org/article/new-cpg-adult-sinusitis-update/', sourceName: 'bulletin.entnet.org',
  },
  {
    date: '2026-11-01', dateLabel: 'In development', type: 'guideline', title: 'AAO-HNSF guidelines in development',
    text: 'Snoring; surgical antibiotic prophylaxis in otolaryngology; adult tracheostomy; vocal fold paralysis; evaluation of neck mass in children; vestibular migraine.',
    source: 'https://www.entnet.org/quality-practice/quality-products/clinical-practice-guidelines/', sourceName: 'entnet.org',
  },
  {
    date: '2026-03-03', type: 'public-health', title: 'World Hearing Day 2026: hearing care for all children',
    text: 'WHO theme "From communities to classrooms: hearing care for all children": prevent avoidable childhood hearing loss and identify ear and hearing problems early.',
    inSystem: 'Matches the child profiles and kids mode in the patient app.',
    source: 'https://www.who.int/news/item/03-03-2026-who-highlights-the-importance-of-addressing-childhood-hearing-loss', sourceName: 'who.int',
  },
  {
    date: '2026-10-23', type: 'research', title: 'NIDCD asks for ideas for its 2028–2032 strategic plan',
    text: 'Request for information on new and emerging research areas in hearing, balance and communication; responses due 11 December 2026.',
    source: 'https://grants.nih.gov/grants/guide/notice-files/NOT-DC-26-008.html', sourceName: 'grants.nih.gov',
  },
  {
    date: '2026-02-01', type: 'research', title: 'NIDCD invests in large-scale hearing and balance data (EarBase)',
    text: 'EarBase links temporal-bone donor resources with high-resolution imaging and clinical metadata for basic and translational research.',
    source: 'https://www.nidcd.nih.gov/about/nidcd-director-message/driving-large-scale-hearing-and-balance-research-through-data-science-investments-and-update', sourceName: 'nidcd.nih.gov',
  },
  {
    date: '2026-07-01', type: 'research', title: 'HEARS Maryland trial: community hearing care for older adults',
    text: 'Johns Hopkins trial (NIDCD collaborator) testing an affordable peer-mentor hearing-care programme for older adults.',
    source: 'https://clinicaltrials.gov/study/NCT07699146', sourceName: 'clinicaltrials.gov',
  },
]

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
