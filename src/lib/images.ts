async function toWebp(bitmap: ImageBitmap | HTMLImageElement, maxSide: number, quality: number) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('이미지 처리 기능을 사용할 수 없습니다.')
  context.drawImage(bitmap, 0, 0, width, height)
  const encode = (type: string) => new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(value => value ? resolve(value) : reject(new Error('사진을 변환하지 못했습니다.')), type, quality))
  const blob = await encode('image/webp')
  return blob.type === 'image/webp' ? blob : encode('image/jpeg')
}

export async function optimizePhoto(file: File, purpose: 'profile' | 'album'): Promise<Blob> {
  if (file.size > 20 * 1024 * 1024) throw new Error('20MB를 초과합니다.')
  const header = new Uint8Array(await file.slice(0, 64).arrayBuffer())
  const tag = (offset: number) => String.fromCharCode(...header.slice(offset, offset + 4))
  const jpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff
  const png = tag(0) === '\x89PNG' && tag(4) === '\r\n\x1a\n'
  const webp = tag(0) === 'RIFF' && tag(8) === 'WEBP'
  const isHeic = tag(4) === 'ftyp' && ['heic','heix','hevc','hevx','mif1','msf1'].includes(tag(8))
  if (!jpeg && !png && !webp && !isHeic) throw new Error('지원하는 사진 형식을 선택해 주세요.')
  let bitmap: ImageBitmap | HTMLImageElement
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    const url = URL.createObjectURL(file)
    try {
      const picture = new Image()
      picture.src = url
      await picture.decode()
      bitmap = picture
    } catch {
      if (!isHeic) throw new Error('사진을 열지 못했습니다. 다른 사진을 선택해 주세요.')
      const { heicTo } = await import('heic-to/csp')
      bitmap = await heicTo({ blob: file, type: 'bitmap' })
    } finally { URL.revokeObjectURL(url) }
  }
  try {
    if (purpose === 'profile') return await toWebp(bitmap, 320, .65)
    let original = await toWebp(bitmap, 1440, .72)
    if (original.size > 300000) original = await toWebp(bitmap, 1080, .60)
    if (original.size > 300000) original = await toWebp(bitmap, 800, .55)
    return original
  } finally {
    if ('close' in bitmap) bitmap.close()
  }
}
