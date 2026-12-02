import { useLocation } from 'react-router-dom'

export function useReturnPath() {
  const { state } = useLocation()
  return appPath(state?.returnTo)
}

export function appPath(path: unknown, fallback = '/app') {
  if (typeof path !== 'string') return fallback
  try {
    const url = new URL(path, window.location.origin)
    if (url.origin === window.location.origin && /^\/(app|admin)(\/|$)/.test(url.pathname)) {
      return url.pathname + url.search + url.hash
    }
  } catch { /* Use the dashboard for invalid history entries. */ }
  return fallback
}
