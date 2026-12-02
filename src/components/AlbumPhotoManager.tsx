import { useEffect, useState } from 'react'
import { Check, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import { useAppStore } from '../store/context'
import { Modal } from './UI'

export type AlbumPhotoEntry = { id: string; canDelete: boolean; authorName: string }

export function AlbumPhotoManager({ albumId }: { albumId: string }) {
  const { deleteAlbumPhotos } = useAppStore()
  const [photos, setPhotos] = useState<AlbumPhotoEntry[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [failed, setFailed] = useState(false)
  const [message, setMessage] = useState('')
  const eligible = photos.filter(photo => photo.canDelete)
  const allSelected = selected.length > 0 && selected.length === eligible.length

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setLoadFailed(false)
    api<AlbumPhotoEntry[]>('album?id=' + encodeURIComponent(albumId), undefined, controller.signal)
      .then(rows => { if (!controller.signal.aborted) setPhotos(rows) })
      .catch(() => { if (!controller.signal.aborted) setLoadFailed(true) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [albumId, attempt])

  async function remove() {
    if (deleting) return
    setDeleting(true)
    setFailed(false)
    try {
      if (!await deleteAlbumPhotos(albumId, selected)) {
        setFailed(true)
        return
      }
      setPhotos(rows => rows.filter(row => !selected.includes(row.id)))
      setMessage('사진 ' + selected.length + '장을 삭제했습니다.')
      setSelected([])
      setConfirming(false)
    } finally { setDeleting(false) }
  }

  if (loading) return <p role="status">사진을 불러오는 중입니다.</p>
  if (loadFailed) return <div><p role="alert">사진을 불러오지 못했습니다.</p>
    <button type="button" className="subtle-button" onClick={() => setAttempt(attempt + 1)}>다시 불러오기</button></div>

  return <section className="photo-manager" aria-label="사진 선택">
    {message && <p role="status">{message}</p>}
    {photos.length === 0 ? <p>아직 사진이 없습니다.</p> : <>
      <div className="photo-selection-bar">
        <strong aria-live="polite">{selected.length}장 선택</strong>
        <button type="button" className="text-button" disabled={!eligible.length} onClick={() => {
          setSelected(allSelected ? [] : eligible.map(photo => photo.id))
          setMessage('')
        }}>{allSelected ? '선택 해제' : '전체 선택'}</button>
      </div>
      <div className="photo-selection-grid">{photos.map((photo, i) => {
        const checked = selected.includes(photo.id)
        return <button key={photo.id} type="button" aria-label={(i + 1) + '번째 사진 선택'}
          aria-pressed={checked} disabled={!photo.canDelete} onClick={() => {
            setMessage('')
            setSelected(previous => previous.includes(photo.id) ? previous.filter(id => id !== photo.id) : [...previous, photo.id])
          }}>
          <img loading="lazy" src={'/api/photo/' + photo.id + '?size=preview'} alt="" />
          {photo.canDelete && <span className="photo-check">{checked && <Check aria-hidden="true" />}</span>}
        </button>
      })}</div>
      <footer><button type="button" className="danger-button" disabled={!selected.length} onClick={() => {
        setFailed(false)
        setConfirming(true)
      }}><Trash2 aria-hidden="true" />{selected.length ? selected.length + '장 삭제' : '선택한 사진 삭제'}</button></footer>
    </>}
    {confirming && <Modal title="선택한 사진 삭제" onClose={() => { if (!deleting) setConfirming(false) }}>
      <div className="withdraw-confirm">
        <p>선택한 사진 <strong>{selected.length}장</strong>을 삭제할까요? 삭제 후에는 복구할 수 없습니다.</p>
        {failed && <p role="alert">사진을 삭제하지 못했습니다. 다시 시도해 주세요.</p>}
        <div><button type="button" className="subtle-button" disabled={deleting} onClick={() => setConfirming(false)}>취소</button>
          <button type="button" className="danger-button" disabled={deleting} onClick={remove}>{deleting ? '삭제 중…' : '삭제하기'}</button></div>
      </div>
    </Modal>}
  </section>
}
