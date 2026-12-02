import { useState, type FormEvent } from 'react'
import { ImagePlus } from 'lucide-react'
import { maxAlbumSelection } from '../lib/albumUpload'
import type { Album } from '../types'
import { useAppStore } from '../store/context'
import { Modal } from './UI'

export function AlbumUpload({ albums }: { albums: Album[] }) {
  const { uploadPhotos } = useAppStore()
  const [uploadOpen, setUploadOpen] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0, name: '' })
  const [uploadResult, setUploadResult] = useState('')

  const closeUpload = () => {
    if (uploading) return
    setFiles([])
    setUploadResult('')
    setUploadOpen(false)
  }

  const submitUpload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (uploading || files.length === 0) return
    const form = new FormData(event.currentTarget)
    const album = albums.find(item => item.id === form.get('albumId'))
    if (!album) return
    setUploading(true); setUploadResult(''); setProgress({done:0,total:files.length,name:files[0].name})
    try {
      const result = await uploadPhotos(album.id, files, (done, total, name) => setProgress({ done, total, name }))
      setUploadResult(result.failed.length ? `${result.uploaded}장 완료 · ${result.failed.length}장 실패: ${result.failed.map(({file,reason}) => file.name + ' (' + reason + ')').join(' / ')}` : `${result.uploaded}장 업로드를 완료했습니다.`)
      setFiles(result.failed.map(item => item.file))
    } catch { setUploadResult('업로드 결과를 확인하려면 앨범을 다시 열어 주세요.') }
    finally { setUploading(false) }
  }
  return <>
    <button className="primary-button" onClick={() => setUploadOpen(true)}><ImagePlus />사진 올리기</button>
    {uploadOpen && <Modal title="사진 올리기" onClose={closeUpload}><form onSubmit={submitUpload}><label className="upload-album">앨범 선택<select name="albumId" disabled={uploading} defaultValue={albums[0]?.id}>{albums.map((album) => <option key={album.id} value={album.id}>{album.title}</option>)}</select></label><div className="upload-zone"><ImagePlus /><strong>사진 선택</strong><p>사진당 20MB까지 선택 · 한 번에 {maxAlbumSelection}장 · 1인 40장 · 앨범당 80장</p><label className="subtle-button file-picker">파일 선택<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" multiple disabled={uploading} onChange={(event) => { const selectedFiles = [...(event.target.files ?? [])].slice(0, maxAlbumSelection); setFiles(selectedFiles); setUploadResult((event.target.files?.length ?? 0) > maxAlbumSelection ? '선택한 사진 중 앞의 ' + maxAlbumSelection + '장을 올립니다.' : '') }} /></label>{files.length > 0 && <div className="selected-files"><strong>{files.length}장 선택</strong>{files.slice(0, 3).map((file) => <span key={`${file.name}-${file.size}`}>{file.name}</span>)}{files.length > 3 && <small>외 {files.length - 3}장</small>}</div>}</div>{uploading && <div className="upload-progress"><div><span>업로드 중</span><strong>{progress.done}/{progress.total}</strong></div><div><i style={{ width: `${progress.total ? progress.done / progress.total * 100 : 0}%` }} /></div><small>{progress.name}</small></div>}{uploadResult && <p className="upload-result" role="status">{uploadResult}</p>}<button className="primary-button full-button" disabled={files.length === 0 || uploading}>{uploading ? '처리 중…' : '올리기'}</button></form></Modal>}
  </>
}
