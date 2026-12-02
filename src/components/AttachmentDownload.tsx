import { Download } from 'lucide-react'
import { useState } from 'react'
import { useAppStore } from '../store/context'

export function AttachmentDownload({ fileId, filename }: { fileId?: string; filename: string }) {
  const { downloadFile } = useAppStore()
  const [busy, setBusy] = useState(false)
  async function download() {
    if (!fileId || busy) return
    setBusy(true)
    try { await downloadFile(fileId, filename) } finally { setBusy(false) }
  }
  return <button className="subtle-button" disabled={!fileId || busy} aria-busy={busy} onClick={download}>
    <Download />{busy ? '받는 중…' : '다운로드'}
  </button>
}
