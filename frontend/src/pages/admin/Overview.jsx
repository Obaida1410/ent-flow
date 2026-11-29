// =========================================================
// Overview.jsx  (wireframe W11)
// Clinic administrator: visits and revenue this month, the revenue
// trend, stock alerts and accounts by role. All numbers come from
// GET /api/admin/overview.
// =========================================================
import { Card, Tag, statusColor } from '../../components/ui.jsx'
import { BarChart } from '../../components/Charts.jsx'
import { Loading, ErrorBox, Empty } from '../../components/feedback.jsx'
import { api } from '../../services/api.js'
import useLoad from '../../hooks/useLoad.js'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const ROLE_NAMES = { doctor: 'Doctors', receptionist: 'Receptionists', nurse: 'Nurses / audiologists', patient: 'Patients / parents', admin: 'Administrators' }

// "+8 %" or "-3 %"; nothing when there is no previous month to compare with
function Change({ pct }) {
  if (pct === null || pct === undefined) return null
  return <Tag color={pct >= 0 ? 'soft-green' : 'soft-amber'}>{pct >= 0 ? '+' : ''}{pct} %</Tag>
}

const monthLabel = (key) => MONTHS[Number(key.slice(5, 7)) - 1] || key
const monthTitle = (key) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`

export default function Overview() {
  const { data, loading, error, reload } = useLoad(() => api.get('/admin/overview'), [])

  if (loading && !data) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const revenue = data.revenueByMonth || []
  // Revenue is shown in thousands, rounded to one decimal
  const thousands = revenue.map((m) => Math.round(m.value / 100) / 10)
  const currency = data.revenue.currency || 'EGP'
  const revenueK = Math.round((data.revenue.value || 0) / 100) / 10

  return (
    <div className="col">
      <h1>Clinic overview</h1>
      <p className="muted">{monthTitle(data.month)}, month to date. {data.patients} active patient records.</p>

      <div className="grid-2">
        <Card tone="amber">
          <div className="small">Visits this month</div>
          <div className="big-number">{data.visits.value} <Change pct={data.visits.changePct} /></div>
        </Card>
        <Card tone="sky">
          <div className="small">Revenue</div>
          <div className="big-number">{currency} {revenueK}k <Change pct={data.revenue.changePct} /></div>
        </Card>
      </div>

      <div className="row" style={{ alignItems: 'flex-start' }}>
        <Card style={{ flex: 1 }}>
          <h3>Revenue, {currency} thousands</h3>
          <div className="mt">
            {revenue.length === 0 || thousands.every((v) => v === 0)
              ? <Empty text="No invoices yet" />
              : <BarChart values={thousands} labels={revenue.map((m) => monthLabel(m.month))} height={360} highlightLast />}
          </div>
        </Card>

        <div className="col" style={{ width: 380 }}>
          <Card>
            <h3 style={{ marginBottom: 10 }}>Stock alerts</h3>
            {data.stockAlerts.length === 0 && <Empty text="All stock is above its minimum" />}
            <div className="col" style={{ gap: 8 }}>
              {data.stockAlerts.map((s) => (
                <div key={s.item} className="list-item">
                  <div className="grow"><b style={{ fontSize: 13 }}>{s.item}</b><div className="small">{s.detail}</div></div>
                  <Tag color={statusColor(s.level)}>{s.level}</Tag>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h3 style={{ marginBottom: 10 }}>Accounts by role</h3>
            {data.users.length === 0 && <Empty text="No accounts yet" />}
            <div className="col" style={{ gap: 6 }}>
              {data.users.map((u) => (
                <div key={u.role} className="row between center" style={{ fontSize: 13, padding: '4px 0' }}>
                  <span>{ROLE_NAMES[u.role] || u.role}</span>
                  <span><b>{u.n}</b> <span className="small">({u.active} active)</span></span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
