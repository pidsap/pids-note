import { useState, type MouseEvent, type ReactNode } from 'react'
import { Download } from 'lucide-react'

export function AlbumPhoto({id, index, albumTitle, authorName, expanded, onExpand, navigation}: {
  id: string; index: number; albumTitle: string; authorName: string; expanded: boolean
  navigation: ReactNode; onExpand: () => void
}) {
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const source = '/api/photo/' + id
  const download = async (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    if (downloading) return
    setDownloading(true)
    setError('')
    try {
      const response = await fetch(source + '?download=1', { cache: 'no-store' })
      if (!response.ok || response.headers.get('content-type') !== 'image/webp') {
        const result = await response.json().catch(() => ({}))
        throw new Error(result.error || '사진을 내려받지 못했습니다. 다시 시도해 주세요.')
      }
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = '원우수첩-사진-' + id + '.webp'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (reason) {
      setError(reason instanceof Error && !(reason instanceof TypeError) ? reason.message : '연결 상태를 확인하고 다시 눌러 주세요.')
    } finally { setDownloading(false) }
  }
  return <figure>
    <button className="gallery-preview-button" aria-pressed={expanded}
      aria-label={expanded ? '작게 보기' : '사진 크게 보기'} onClick={onExpand}>
      <img src={source} alt={albumTitle + ' 사진 ' + (index + 1)} />
    </button>
    <figcaption>
      <p className="photo-credit">올린 사람 <strong>{authorName}</strong></p>
      {navigation}
      <div className="album-photo-actions">
      <a className="primary-button" href={source + '?download=1'} download onClick={download}
        aria-label={(index + 1) + '번째 사진 다운로드'} aria-busy={downloading}>
        <Download aria-hidden="true" />{downloading ? '받는 중…' : '사진 다운로드'}
      </a>
      {error && <p role="alert">{error}</p>}
      </div>
    </figcaption>
  </figure>
}
