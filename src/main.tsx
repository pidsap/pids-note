import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AppStoreProvider } from './store/AppStore'
import { demoMode } from './lib/api'
import './styles.css'
import {listenForInstall} from './lib/install'

class ScreenErrorBoundary extends React.Component<React.PropsWithChildren> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <main className="page">
      <h1>화면을 열지 못했습니다</h1>
      <p>인터넷 연결을 확인한 뒤 이 화면을 다시 열어 주세요.</p>
      <button className="primary-button" onClick={() => window.location.reload()}>화면 다시 열기</button>
    </main>
  }
}

listenForInstall()

if (!demoMode) {
  window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload() })
}

if ('serviceWorker' in navigator && (window.isSecureContext || ['localhost', '127.0.0.1'].includes(location.hostname))) {
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => { /* Retry during push setup. */ })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ScreenErrorBoundary>
      <BrowserRouter>
        <AppStoreProvider>
          <App />
        </AppStoreProvider>
      </BrowserRouter>
    </ScreenErrorBoundary>
  </React.StrictMode>,
)
