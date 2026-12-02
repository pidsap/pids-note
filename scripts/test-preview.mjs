// The integration harness owns the port, database and temporary build directory.
import { build, preview } from 'vite'
import handler from './local-api.mjs'

const origin = new URL(process.env.APP_ORIGIN)
if (origin.hostname !== '127.0.0.1') throw new Error('Local QA only')
const outDir = process.argv[2]
await build({ configFile: 'vite.config.ts', build: { outDir } })
await preview({
  configFile: 'vite.config.ts',
  build: { outDir },
  preview: { host: origin.hostname, port: Number(origin.port), strictPort: true },
  plugins: [
    {
      name: 'qa-local-api',
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.headers.host !== origin.host) return res.writeHead(403).end()
          if (req.url.startsWith('/api/') || /^\/admin(?:[/?]|$)/.test(req.url)) void handler(req, res)
          else next()
        })
      },
    },
  ],
})
