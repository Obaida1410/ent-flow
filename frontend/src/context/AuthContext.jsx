// =========================================================
// AuthContext.jsx
// Knows who is signed in. On page load it asks the backend for a new
// access token using the refresh cookie, so a reload keeps the user
// signed in until the session expires or they log out.
// =========================================================
import { createContext, useContext, useEffect, useState } from 'react'
import { authApi, refreshSession, setAccessToken, setSessionEndedHandler } from '../services/api.js'

const AuthContext = createContext(null)

export function useAuth() {
  return useContext(AuthContext)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    setSessionEndedHandler(() => {
      setUser(null)
      setNotice('Your session has ended. Please sign in again.')
    })
    refreshSession()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setChecking(false))
  }, [])

  async function login(username, password) {
    const data = await authApi.login(username, password)
    setNotice('')
    setUser(data.user)
    return data.user
  }

  async function logout() {
    await authApi.logout().catch(() => {})
    setAccessToken(null)
    setUser(null)
  }

  async function reload() {
    const data = await authApi.me()
    setUser(data.user)
  }

  return (
    <AuthContext.Provider value={{ user, checking, notice, login, logout, reload }}>
      {children}
    </AuthContext.Provider>
  )
}
