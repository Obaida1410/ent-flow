// =========================================================
// useLoad.js
// Loads data from the backend for a page:
//   const { data, loading, error, reload, setData } = useLoad(() => api.get('/queue'), [])
// "deps" works like useEffect: when a value in it changes, the data reloads.
// =========================================================
import { useCallback, useEffect, useRef, useState } from 'react'

export default function useLoad(loader, deps = []) {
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

  useEffect(() => { reload() }, [reload])

  return { data, loading, error, reload, setData }
}
