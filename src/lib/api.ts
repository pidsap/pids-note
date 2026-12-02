export const demoMode =
  import.meta.env.DEV && (import.meta.env.VITE_DATA_MODE === 'local' || import.meta.env.MODE === 'test')

export async function api<T = Record<string, never>>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/' + path, {
    credentials: 'same-origin',
    signal,
    cache: 'no-store',
    method: body === undefined ? 'GET' : 'POST',
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (!response.ok) {
    const message = await response.json().catch(() => ({}))
    throw new Error(message.error || '연결 상태를 확인해 주세요.')
  }
  return response.json()
}
