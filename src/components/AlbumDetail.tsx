import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Images } from 'lucide-react'
import type { Album } from '../types'
import { api } from '../lib/api'
import { useAppStore } from '../store/context'
import { ContentEditor } from './ContentEditor'
import { AlbumPhoto } from './AlbumPhoto'
import { AlbumPhotoManager, type AlbumPhotoEntry } from './AlbumPhotoManager'
import { Modal, useDialog } from './UI'


export function AlbumDetail({ album, onClose }: { album: Album; onClose: () => void }) {
  const { mode } = useAppStore()
  const dialog = useDialog(true)
  const stage = useRef<HTMLDivElement>(null)
  const [photos, setPhotos] = useState<AlbumPhotoEntry[]>([])
  const [loading, setLoading] = useState(mode === 'server')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [selected, setSelected] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [managing, setManaging] = useState(false)
  const index = Math.min(selected, Math.max(photos.length - 1, 0))
  const photo = photos[index]
  useEffect(() => {
    if (mode !== 'server') return
    let active = true
    setLoading(true)
    setError('')
    api<AlbumPhotoEntry[]>('album?id=' + encodeURIComponent(album.id))
      .then(rows => { if (active) setPhotos(rows) })
      .catch(() => { if (active) setError('사진을 불러오지 못했습니다.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [album.id, album.count, mode, retry])
  function selectPhoto(next: number) {
    setSelected(next)
    setExpanded(false)
    setError('')
    stage.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  const count = mode === 'local' || loading ? album.count : photos.length
  return <dialog ref={dialog} className="album-view" aria-labelledby="open-album-title"
    onCancel={e => { e.preventDefault(); onClose() }}>
    <div className="detail-toolbar">
      <button className="back-button" onClick={onClose}><ArrowLeft />앨범 목록</button>
      <ContentEditor kind="album" existing={album} />
    </div>
    <header className="album-intro">
      <h2 id="open-album-title" tabIndex={-1} autoFocus>{album.title}</h2>
      <p><span>공개 대상 {album.cohort === '전체' ? '전체 기수' : album.cohort}</span>
        {album.author && <span>앨범 작성자 {album.author}</span>}</p>
    </header>
    <div ref={stage} className="album-stage">
      {mode === 'local' && album.cover && <img className="album-demo-photo" src={album.cover} alt={album.title} />}
      {photo && <AlbumPhoto key={photo.id} id={photo.id} index={index} albumTitle={album.title} authorName={photo.authorName}
        expanded={expanded} onExpand={() => setExpanded(!expanded)}
        navigation={photos.length > 1 && <div className="photo-pager">
          <button type="button" className="subtle-button" disabled={index === 0} onClick={() => selectPhoto(index - 1)}><ChevronLeft />이전</button>
          <span role="status">사진 {index + 1} / {count}</span>
          <button type="button" className="subtle-button" disabled={index === photos.length - 1} onClick={() => selectPhoto(index + 1)}>다음<ChevronRight /></button>
        </div>} />}
      {mode === 'server' && !photo && !error && <p role="status">{loading ? '사진을 불러오는 중입니다.' : '아직 사진이 없습니다.'}</p>}
      {error && <div role="alert"><p>{error}</p>{!photo && <button className="subtle-button" onClick={() => setRetry(retry + 1)}>다시 불러오기</button>}</div>}
    </div>
    {photos.length > 1 && <section className="album-contact-sheet" aria-label="사진 선택">
      <h3>전체 사진 <span>{count}장</span></h3>
      <div>{photos.map((item, i) => <button key={item.id} aria-label={(i + 1) + '번째 사진 보기'}
        aria-pressed={i === index} onClick={() => selectPhoto(i)}>
        <img src={'/api/photo/' + item.id + '?size=preview'} loading="lazy" alt="" />
      </button>)}</div>
    </section>}
    {album.description && <section className="album-description"><h3>앨범 소개</h3><p>{album.description}</p></section>}
    {photos.some(item => item.canDelete) && <footer className="album-management">
      <button className="subtle-button" onClick={() => setManaging(true)}><Images aria-hidden="true" />사진 관리</button>
    </footer>}
    {managing && <Modal title="사진 관리" onClose={() => setManaging(false)}><AlbumPhotoManager albumId={album.id} /></Modal>}
  </dialog>
}
