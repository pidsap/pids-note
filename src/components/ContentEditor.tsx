import { useState, type FormEvent } from 'react'
import { useAppStore } from '../store/context'
import type { Album, ClassSession } from '../types'
import { AlbumPhotoManager } from './AlbumPhotoManager'
import { AudienceSelect } from './AudienceSelect'
import { Paperclip, Pencil, Plus } from 'lucide-react'
import { Modal } from './UI'

type EditorProps = ({kind: 'album'; existing?: Album} | {kind: 'class'; existing?: ClassSession}) & {onSaved?: () => void; rowAction?: boolean}

export function ContentEditor({ kind, existing, onSaved, rowAction = false }: EditorProps) {
  const { session, mode, saveAlbum, saveClass, error, clearError } = useAppStore()
  const course = kind === 'class' ? existing : undefined
  const [editingPhotos, setEditingPhotos] = useState(false)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [file, setFile] = useState<File>()
  const [fileError, setFileError] = useState('')
  if (session?.role !== 'super_admin') return null
  const album = kind === 'album'
  const title = album ? (existing ? '앨범 수정' : '앨범 만들기') : (existing ? '수업 수정' : '수업 등록')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving || fileError) return
    const form = new FormData(e.currentTarget)
    const value = (key: string) => String(form.get(key) || '').trim()
    const base = { title: value('title'), description: value('description'), cohort: value('target') === '전체 원우' ? '전체' : value('target') }
    setSaving(true)
    try {
      const ok = album
        ? await saveAlbum({ ...base, status: 'published' }, existing?.id)
        : await saveClass({
            ...base,
            date: value('date'),
            startsAt: value('start'),
            endsAt: value('end'),
            place: value('place'),
            instructor: value('instructor'),
            status: value('status') as ClassSession['status'],
          }, course?.id, file)
      if (ok) { setOpen(false); onSaved?.() }
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <button className={rowAction ? 'row-action-button' : kind === 'class' && !existing ? 'primary-button' : 'subtle-button'} onClick={() => {
        setEditingPhotos(false)
        setFile(undefined)
        setFileError('')
        clearError()
        setOpen(true)
      }}>
        {existing ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />}{rowAction ? '수정' : title}
      </button>
      {open && (
        <Modal
          title={title}
          onClose={() => {
            if (!saving) setOpen(false)
          }}
        >
          {album && existing && mode === 'server' && <div className="segmented-control album-editor-switch" aria-label="앨범 수정 항목">
            <button type="button" aria-pressed={!editingPhotos} className={!editingPhotos ? 'active' : ''} onClick={() => setEditingPhotos(false)}>앨범 정보</button>
            <button type="button" disabled={saving} aria-pressed={editingPhotos} className={editingPhotos ? 'active' : ''} onClick={() => setEditingPhotos(true)}>사진 관리</button>
          </div>}
          {editingPhotos && existing && <AlbumPhotoManager albumId={existing.id} />}
          <div hidden={editingPhotos}><form className="form-grid" onSubmit={submit}>
            <label>
              제목
              <input required defaultValue={existing?.title} name="title" maxLength={160} />
            </label>
            {!album && <label>
              날짜
              <input type="date" required defaultValue={course?.date} name="date" />
            </label>}
            <AudienceSelect initial={existing?.cohort} />
            {!album && (
              <>
                <label>수업 상태
                  <select name="status" defaultValue={course?.status ?? 'scheduled'}>
                    <option value="scheduled">수업 예정</option><option value="changed">일정 변경</option><option value="cancelled">수업 취소</option>
                  </select>
                </label>
                <label>
                  시작
                  <input type="time" name="start" defaultValue={course?.startsAt} required />
                </label>
                <label>
                  종료
                  <input type="time" name="end" defaultValue={course?.endsAt} required />
                </label>
                <label>
                  장소
                  <input name="place" defaultValue={course?.place} required maxLength={200} />
                </label>
                <label>
                  강사
                  <input name="instructor" defaultValue={course?.instructor} maxLength={100} />
                </label>
              </>
            )}
            <label className="span-2">
              설명
              <textarea defaultValue={existing?.description} name="description" maxLength={4000} />
            </label>
            {!album && mode === 'server' && <div className="class-material-field span-2">
              <strong>수업 자료 <small>(선택)</small></strong>
              <p>형식에 관계없이 파일 1개를 최대 10MB까지 올릴 수 있습니다.</p>
              {course?.material && <p>현재 자료 · {course.material.name}</p>}
              <label className="subtle-button file-picker"><Paperclip aria-hidden="true" />
                {file || course?.material ? '다른 파일 선택' : '파일 선택'}
                <input type="file" disabled={saving}
                  aria-label="수업 자료 선택" onChange={e => {
                    const selected = e.currentTarget.files?.[0]
                    if (!selected) return
                    const reason = selected.size > 10000000 ? '10MB 이하의 파일을 선택해 주세요.'
                      : !selected.size ? '내용이 있는 파일을 선택해 주세요.'
                      : selected.name.length > 150 ? '파일 이름을 150자 이내로 줄여 주세요.' : ''
                    setFileError(reason)
                    setFile(reason ? undefined : selected)
                    e.currentTarget.value = ''
                  }} />
              </label>
              {file && <p role="status">선택한 자료 · {file.name}</p>}
              {fileError && <p role="alert">{fileError}</p>}
              {(file || fileError) && <button type="button" className="text-button" disabled={saving}
                onClick={() => { setFile(undefined); setFileError('') }}>파일 선택 취소</button>}
            </div>}
            {error && <p role="alert">{error}</p>}
            <div className="form-actions span-2">
              <button type="button" className="subtle-button" disabled={saving} onClick={() => setOpen(false)}>취소</button>
              <button className="primary-button" disabled={saving || Boolean(fileError)}>{saving ? '저장 중…' : '저장'}</button>
            </div>
          </form></div>
        </Modal>
      )}
    </>
  )
}
