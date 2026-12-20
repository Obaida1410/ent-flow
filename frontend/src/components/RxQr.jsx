// =========================================================
// RxQr.jsx   (v2.6)
// The QR code printed on a prescription. Any pharmacy scans it to open
// a read-only copy (/rx/<token>) and mark it as dispensed. The short
// code under it can be typed instead (partner pharmacist screen).
//   <RxQr prescription={rx} />            QR + dispensed status
//   <FhirButton prescriptionId="RX-000001" />  download as FHIR R4
// =========================================================
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Download, CheckCircle2 } from 'lucide-react'
import { api } from '../services/api.js'

export const rxLink = (token) => `${window.location.origin}/rx/${token}`
export const shortCode = (token) => (token ? token.slice(0, 8).toUpperCase().replace(/(.{4})/, '$1-') : '')

export default function RxQr({ prescription, size = 112, labels = {} }) {
  const [src, setSrc] = useState('')
  const token = prescription && prescription.verifyToken
  useEffect(() => {
    if (!token) return
    QRCode.toDataURL(rxLink(token), { margin: 1, width: size * 2, errorCorrectionLevel: 'M' }).then(setSrc).catch(() => setSrc(''))
  }, [token, size])
  if (!token) return null
  return (
    <div className="rx-qr">
      {src && <img src={src} width={size} height={size} alt="Prescription QR code" />}
      <div className="small">
        <b>{labels.scan || 'Pharmacy: scan to check and dispense'}</b>
        <div>{labels.code || 'Code'} {shortCode(token)}</div>
        {prescription.dispensedAt
          ? <div className="rx-dispensed"><CheckCircle2 size={13} /> {labels.dispensed || 'Dispensed'}: {prescription.dispensedPharmacy}, {new Date(prescription.dispensedAt).toLocaleDateString('en-GB')}</div>
          : prescription.sentTo ? <div>{labels.sent || 'Sent to'} {prescription.sentTo}</div> : null}
      </div>
    </div>
  )
}

// Download the prescription as a FHIR R4 Bundle (MedicationRequest resources)
export function FhirButton({ prescriptionId, className = 'btn outline' }) {
  async function download() {
    const bundle = await api.get(`/prescriptions/${prescriptionId}/fhir`)
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/fhir+json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `prescription-${prescriptionId}-fhir.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  return <button className={className} onClick={download}><Download size={14} /> FHIR R4</button>
}
