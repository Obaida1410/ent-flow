// =========================================================
// useLoad.js
// Loads data from the backend for a page:
//   const { data, loading, error, reload, setData } = useLoad(() => api.get('/queue'), [])
// "deps" works like useEffect: when a value in it changes, the data reloads.
// v2.7: { live } (default true): reloads quietly when another user or tab
// changes data (services/live.js). Use { live: false } where the data
// fills an edit form, so live updates never overwrite unsaved typing.
// =========================================================
import { useCallback, useEffect, useRef, useState } from 'react'
import { onLiveChange, isTyping } from '../services/live.js'

export default function useLoad(loader, deps = [], { live = true } = {}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const latest = useRef(0)

  const reload = useCallback(() => {
    const call = ++latest.current
    setLoading(true)
    setError(null)
    return Promise.resolve()
      .then(loader)
      .then((result) => { if (call === latest.current) setData(result) })
      .catch((err) => { if (call === latest.current) setError(err) })
      .finally(() => { if (call === latest.current) setLoading(false) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  // v2.7 fix: when the inputs change (e.g. another patient is opened), drop
  // the old result first. Before, the previous patient's record (with its
  // medications) stayed on screen until the new one arrived, which on the
  // slower live server looked like a new patient had old medications.
  // A manual reload() still keeps the current data while it refreshes.
  useEffect(() => { setData(null); reload() }, [reload])

  // Quiet reload (keeps the data on screen) after changes made elsewhere
  useEffect(() => {
    if (!live) return undefined
    let pending = null
    const run = () => {
      if (isTyping()) { clearTimeout(pending); pending = setTimeout(run, 2000); return }
      reload()
    }
    const off = onLiveChange(run, Array.isArray(live) ? live : null)
    return () => { off(); clearTimeout(pending) }
  }, [reload, live]) // eslint-disable-line react-hooks/exhaustive-deps

  return { data, loading, error, reload, setData }
}
