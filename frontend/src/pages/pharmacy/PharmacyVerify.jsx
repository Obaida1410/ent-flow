// =========================================================
// PharmacyVerify.jsx   (v2.6)
// The page the prescription QR code opens: /rx/<token>. No sign-in.
// Data from GET /api/public/rx/:token; dispensing with POST .../dispense.
// =========================================================
import { useEffect, useState } from 'react'
import { Loading } from '../../components/feedback.jsx'
import RxView from './RxView.jsx'

async function call(method, url, body) {
  const response = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`)
  return data
}

export default function PharmacyVerify({ token }) {
  const [rx, setRx] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => { call('GET', `/api/public/rx/${token}`).then(setRx).catch((err) => setError(err.message)) }, [token])

  async function dispense(body) {
    setRx(await call('POST', `/api/public/rx/${token}/dispense`, body))
  }

  function fhir() {
    window.location.href = `/api/public/rx/${token}/fhir`
  }

  return (
    <div className="public-page">
      <div className="public-inner col" style={{ gap: 14 }}>
        <div>
          <h1>Prescription check</h1>
          <p className="muted">For pharmacies. Opened from the QR code on an ENT Flow prescription.</p>
        </div>
        {error && <div className="state error">{error === 'Prescription not found' ? 'This code is not valid. Check that the whole QR code was scanned.' : error}</div>}
        {!rx && !error && <Loading />}
        {rx && <RxView rx={rx} onDispense={dispense} onFhir={fhir} />}
      </div>
    </div>
  )
}
