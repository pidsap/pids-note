import http from 'node:http'
import { createServer } from 'vite'
import handler from './local-api.mjs'
const origin = new URL(process.env.APP_ORIGIN || 'http://127.0.0.1:4174')
if (!['127.0.0.1', 'localhost'].includes(origin.hostname)) throw new Error('로컬 주소를 사용하세요.')
process.env.APP_ORIGIN = origin.origin
const server = http.createServer()
const vite = await createServer({
  configFile: 'vite.config.ts',
  server: { middlewareMode: true, ws: { server } },
  appType: 'spa',
})
server.on('request', (req, res) => {
  if (req.headers.host !== origin.host) {
    res.writeHead(403).end()
    return
  }
  if (req.url.startsWith('/api/') || /^\/admin(?:[/?]|$)/.test(req.url)) void handler(req, res)
  else vite.middlewares(req, res)
})
server.listen(Number(origin.port), '127.0.0.1', () => console.log('로컬 서버', origin.origin))
