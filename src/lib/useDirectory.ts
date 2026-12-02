import { useCallback, useEffect, useRef, useState } from 'react'
import type { Member } from '../types'
import { api } from './api'

export function useDirectory(
  enabled: boolean,
  query: string,
  page: number,
  revision: unknown,
  id?: string,
  management = false,
  status = '',
  cohort = '',
) {
  const params = new URLSearchParams({ q: query, page: String(page) })
  if (cohort) params.set('cohort', cohort)
  if (id) params.set('id', id)
  if (management) params.set('management', '1')
  if (status) params.set('status', status)
  const path = 'members?' + params
  const [result, setResult] = useState<{path: string; rows: Member[]} | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const fetchCurrent = useRef<() => void>(() => {})
  const refresh = useCallback(() => fetchCurrent.current(), [])
  useEffect(() => {
    if (!enabled) return
    let active = true
    let pending = false
    setError('')
    const load = async () => {
      if (pending) return
      pending = true
      setRefreshing(true)
      try {
        const rows = await api<Member[]>(path)
        if (active) { setResult({path, rows}); setError('') }
      } catch {
        if (active) setError('명부를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
      } finally {
        pending = false
        if (active) setRefreshing(false)
      }
    }
    fetchCurrent.current = load
    const timer = window.setTimeout(load, query ? 200 : 0)
    const visible = () => { if (document.visibilityState === 'visible') void load() }
    const polling = !id ? window.setInterval(visible, 30000) : undefined
    const restored = (event: PageTransitionEvent) => { if (event.persisted) visible() }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('pageshow', restored)
    window.addEventListener('focus', visible)
    return () => {
      active = false
      fetchCurrent.current = () => {}
      window.clearTimeout(timer)
      window.clearInterval(polling)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('pageshow', restored)
      window.removeEventListener('focus', visible)
    }
  }, [enabled, path, query, revision, id])
  const current = enabled && result?.path === path ? result : null
  return { rows: current?.rows ?? [], error, loading: enabled && !current && !error, refreshing, refresh }
}
