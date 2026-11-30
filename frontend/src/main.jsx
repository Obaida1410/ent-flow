// =========================================================
// main.jsx
// The starting point. Wraps <App /> in the providers every page uses:
// the signed-in user, the selected patient, and toast messages.
// =========================================================
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { ClinicProvider } from './context/ClinicContext.jsx'
import { ToastProvider } from './components/feedback.jsx'
import './styles.css'
import './styles-app.css'
import './styles-modern.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <ClinicProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </ClinicProvider>
    </AuthProvider>
  </React.StrictMode>,
)
