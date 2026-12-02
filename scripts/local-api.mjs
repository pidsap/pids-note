import community from '../api/community.mjs'
import photoUpload from '../api/photo-upload.mjs'

export default function handler(req, res) {
  const { pathname } = new URL(req.url, 'http://127.0.0.1')
  return pathname === '/api/upload' ? photoUpload(req, res) : community(req, res)
}
