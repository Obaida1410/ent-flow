// Shows an uploaded picture. Files need the access token, so the image
// is fetched through the API and shown from a temporary blob address.
import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import { fileObjectUrl } from '../../services/api.js'

export default function ProtectedImage({ document, style, className }) {
  const [src, setSrc] = useState(null)
  const [failed, setFailed] = useState(false)
  const isImage = document && document.mimeType && document.mimeType.startsWith('image/')

  useEffect(() => {
    if (!isImage) return undefined
    let url = null
    let cancelled = false
    fileObjectUrl(document.url)
      .then((u) => { url = u; if (!cancelled) setSrc(u) })
      .catch(() => setFailed(true))
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url) }
  }, [document && document.id, isImage])

  if (!isImage || failed) {
    return (
      <div className={'placeholder ' + (className || '')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', ...style }}>
        <FileText size={22} color="#64748b" />
      </div>
    )
  }
  if (!src) return <div className={'placeholder ' + (className || '')} style={style} />
  return <img src={src} alt={document.label || document.originalName} className={className} style={{ objectFit: 'cover', borderRadius: 10, display: 'block', ...style }} />
}
