import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AppStoreProvider } from './store/AppStore'
import { demoMode } from './lib/api'
import './styles.css'
import {listenForInstall} from './lib/install'

listenForInstall()

if (!demoMode) {
  window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload() })
}

if ('serviceWorker' in navigator && (window.isSecureContext || ['localhost', '127.0.0.1'].includes(location.hostname))) {
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => { /* Retry during push setup. */ })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppStoreProvider>
        <App />
      </AppStoreProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
