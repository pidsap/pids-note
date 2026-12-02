import { AlbumUpload } from '../components/AlbumUpload'
import {ContentEditor} from '../components/ContentEditor'
import { AlbumDetail } from '../components/AlbumDetail'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { PageHeader } from '../components/UI'

export default function GalleryPage() {
  const { state, session } = useAppStore()
  const canManage = session?.role === 'super_admin'
  const albums = state.albums.filter(album => !album.status || album.status === 'published')
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const selected = albums.find(album => album.id === params.get('album'))
  const closeAlbum = () => location.state?.fromAlbumList ? navigate(-1) : setParams({}, {replace:true})
  return (
    <div className="page gallery-page">
      <PageHeader eyebrow="MEMORIES" title="사진 앨범" actions={<>{canManage && <ContentEditor kind="album" />}{albums.length > 0 && <AlbumUpload albums={albums} />}</>} />
      {!albums.length && <p className="card gallery-empty">{canManage ? '먼저 앨범을 만드세요. 만든 앨범에 사진을 올릴 수 있습니다.' : '아직 등록된 앨범이 없습니다.'}</p>}
      {albums.length > 0 && <section className="album-register" aria-label="앨범 목록">
        <div className="album-register-head"><span>번호</span><span>앨범 제목</span><span>사진 수</span></div>
        <ul>{albums.map(album => {
          const number = album.numberLabel ?? album.id.replace(/^a(?=\d+$)/,'')
          return (
          <li key={album.id}><button className="album-register-row" aria-haspopup="dialog"
            onClick={() => setParams({album: album.id}, {state:{fromAlbumList:true}})}>
            <span className="album-number">{number}</span>
            <strong className="album-title">{album.title}</strong>
            <span className="album-count">{album.count}장</span>
          </button></li>
          )
        })}</ul>
      </section>}
      {selected && <AlbumDetail key={selected.id} album={selected} onClose={closeAlbum} />}

    </div>
  )
}
